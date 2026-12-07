#!/usr/bin/env python3
"""Cloud signing for CI: makes the Apple Distribution certificate and App Store profiles with the
App Store Connect API, so nobody needs a Mac, Keychain or a terminal to ship.

Needs an App Store Connect API key with the Admin role (ASC_KEY_P8, ASC_KEY_ID, ASC_ISSUER_ID).
Each run makes a fresh certificate (private key never leaves the runner) and fresh profiles named
"VictoryAI CI ...". Apple allows only a few distribution certificates, so when the limit is hit the
oldest one is revoked; apps already uploaded or on the App Store are not affected by that.

Writes into $RUNNER_TEMP: dist.p12 (+ password) and one .mobileprovision per bundle ID, and appends
CI_APP_PROFILE / CI_WIDGET_PROFILE / CI_CERT_PASSWORD / CI_PROFILE_IDS to $GITHUB_ENV.
"""
import base64
import datetime
import json
import os
import secrets
import sys
import time
import urllib.error
import urllib.request

import jwt
from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12
from cryptography.x509.oid import NameOID

API = "https://api.appstoreconnect.apple.com/v1"
PROFILE_PREFIX = "VictoryAI CI"


def token():
    key = os.environ["ASC_KEY_P8"]
    now = int(time.time())
    return jwt.encode({"iss": os.environ["ASC_ISSUER_ID"], "iat": now, "exp": now + 1100, "aud": "appstoreconnect-v1"},
                      key, algorithm="ES256", headers={"kid": os.environ["ASC_KEY_ID"], "typ": "JWT"})


def call(method, path, body=None):
    req = urllib.request.Request(API + path if path.startswith("/") else path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": f"Bearer {token()}", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors="replace")
        raise RuntimeError(f"{method} {path} -> {e.code}: {detail}") from None


def explain(err):
    text = str(err)
    if "-> 401" in text:
        return "Apple refused the API key. Check ASC_KEY_ID, ASC_ISSUER_ID and that ASC_KEY_P8 is the whole .p8 file."
    if "-> 403" in text:
        return "The API key isn't allowed to do this. Make a key with the Admin role (App Store Connect → Users and Access → Integrations)."
    return text


def bundle_id(identifier, name):
    found = call("GET", f"/bundleIds?filter[identifier]={identifier}&limit=5")["data"]
    exact = [b for b in found if b["attributes"]["identifier"] == identifier]
    if exact:
        return exact[0]["id"]
    print(f"Registering App ID {identifier}")
    return call("POST", "/bundleIds", {"data": {"type": "bundleIds", "attributes": {
        "identifier": identifier, "name": name, "platform": "IOS"}}})["data"]["id"]


def ensure_capabilities(bid, wanted):
    have = {c["attributes"]["capabilityType"] for c in call("GET", f"/bundleIds/{bid}/bundleIdCapabilities")["data"]}
    for cap in wanted:
        if cap in have:
            continue
        attrs = {"capabilityType": cap}
        if cap == "APPLE_ID_AUTH":
            attrs["settings"] = [{"key": "APPLE_ID_AUTH_APP_CONSENT", "options": [{"key": "PRIMARY_APP_CONSENT"}]}]
        print(f"Turning on {cap}")
        call("POST", "/bundleIdCapabilities", {"data": {"type": "bundleIdCapabilities", "attributes": attrs,
                                                         "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}}}}})


def new_certificate():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    csr = (x509.CertificateSigningRequestBuilder()
           .subject_name(x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Victory AI CI"),
                                    x509.NameAttribute(NameOID.COUNTRY_NAME, "GB")]))
           .sign(key, hashes.SHA256()))
    csr_pem = csr.public_bytes(serialization.Encoding.PEM).decode()
    body = {"data": {"type": "certificates", "attributes": {"certificateType": "DISTRIBUTION", "csrContent": csr_pem}}}
    try:
        data = call("POST", "/certificates", body)["data"]
    except RuntimeError as err:
        if "-> 409" not in str(err):
            raise
        data = None
        # Apple takes a few seconds to forget a revoked certificate, so a POST straight after the
        # DELETE can still answer 409 (build 72). Revoke our own CI certificates first, oldest
        # first, and wait between tries.
        for attempt in range(3):
            olds = call("GET", "/certificates?filter[certificateType]=DISTRIBUTION&limit=50")["data"]
            olds.sort(key=lambda c: (not c["attributes"].get("name", "").startswith("Victory AI CI"),
                                     c["attributes"].get("expirationDate") or ""))
            if not olds:
                raise
            print(f"Distribution certificate limit reached: revoking the oldest one (try {attempt + 1})")
            call("DELETE", f"/certificates/{olds[0]['id']}")
            for wait in (5, 15, 30):
                time.sleep(wait)
                try:
                    data = call("POST", "/certificates", body)["data"]
                    break
                except RuntimeError as again:
                    if "-> 409" not in str(again):
                        raise
            if data:
                break
        if not data:
            raise RuntimeError("Apple still refuses a new distribution certificate. Revoke one by hand in "
                               "Apple Developer → Certificates, then run the build again.")
    cert = x509.load_der_x509_certificate(base64.b64decode(data["attributes"]["certificateContent"]))
    password = secrets.token_urlsafe(24)
    # The older 3DES/SHA1 format: macOS `security import` can't always read OpenSSL 3's AES default.
    legacy = (serialization.PrivateFormat.PKCS12.encryption_builder().kdf_rounds(50000)
              .key_cert_algorithm(pkcs12.PBES.PBESv1SHA1And3KeyTripleDESCBC).hmac_hash(hashes.SHA1())
              .build(password.encode()))
    p12 = pkcs12.serialize_key_and_certificates(b"victoryai", key, cert, None, legacy)
    return data["id"], p12, password


def old_ci_profiles():
    out, url = [], f"/profiles?filter[profileType]=IOS_APP_STORE&limit=200"
    while url:
        page = call("GET", url)
        out += [p for p in page["data"] if p["attributes"]["name"].startswith(PROFILE_PREFIX)]
        url = page.get("links", {}).get("next")
    return out


def profile(bid, cert_id, label):
    stamp = datetime.datetime.utcnow().strftime("%Y%m%d-%H%M%S")
    name = f"{PROFILE_PREFIX} {label} {stamp}"
    data = call("POST", "/profiles", {"data": {"type": "profiles", "attributes": {"name": name, "profileType": "IOS_APP_STORE"},
                                               "relationships": {"bundleId": {"data": {"type": "bundleIds", "id": bid}},
                                                                 "certificates": {"data": [{"type": "certificates", "id": cert_id}]}}}})["data"]
    return data["id"], name, base64.b64decode(data["attributes"]["profileContent"])


def main():
    app_id = os.environ["IOS_BUNDLE_ID"]
    widgets = os.environ.get("ENABLE_LIVE_ACTIVITIES") == "true"
    tmp = os.environ.get("RUNNER_TEMP", ".")
    try:
        for p in old_ci_profiles():
            call("DELETE", f"/profiles/{p['id']}")
        app_bid = bundle_id(app_id, "Victory AI")
        ensure_capabilities(app_bid, ["PUSH_NOTIFICATIONS", "APPLE_ID_AUTH"] + (["APP_GROUPS"] if widgets else []))
        cert_id, p12, password = new_certificate()
        ids, env = [], {}
        pid, name, content = profile(app_bid, cert_id, "App")
        open(os.path.join(tmp, "app.mobileprovision"), "wb").write(content)
        ids.append(pid)
        env["CI_APP_PROFILE"] = name
        if widgets:
            w_bid = bundle_id(f"{app_id}.widgets", "Victory AI Widgets")
            ensure_capabilities(w_bid, ["APP_GROUPS"])
            pid, name, content = profile(w_bid, cert_id, "Widgets")
            open(os.path.join(tmp, "widgets.mobileprovision"), "wb").write(content)
            ids.append(pid)
            env["CI_WIDGET_PROFILE"] = name
    except RuntimeError as err:
        print(f"::error::{explain(err)}")
        sys.exit(1)
    open(os.path.join(tmp, "dist.p12"), "wb").write(p12)
    env["CI_CERT_PASSWORD"] = password
    env["CI_PROFILE_IDS"] = ",".join(ids)
    with open(os.environ.get("GITHUB_ENV", os.devnull), "a") as f:
        for k, v in env.items():
            if k == "CI_CERT_PASSWORD":
                print(f"::add-mask::{v}")
            f.write(f"{k}={v}\n")
    print("Signing ready:", ", ".join(f"{k}={v}" for k, v in env.items() if k != "CI_CERT_PASSWORD"))


if __name__ == "__main__":
    main()
