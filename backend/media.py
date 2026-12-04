# Where people's photos and videos live: Cloudflare R2 (Cloudinary closed our account in Dec 2026
# after its scanner flagged boxing training as violence).
# Goal: uploads keep working, and no outside scanner can take the app's media down overnight.
# Psychology: a profile photo or post that vanishes says "this app isn't safe to invest in"; people
#   only put effort into what they trust will stay (investment).
# Design: the phone asks our server for a one-time upload link (15 minutes, exact type and size
#   signed in), sends the file straight to R2, and we only ever accept links under our own media
#   address. Old Cloudinary links are still accepted so existing posts keep their data.
import os
import re
import uuid
from typing import Optional

LEGACY_PREFIX = "https://res.cloudinary.com/"
FOLDER = re.compile(r"^victory_[a-z]{2,20}$")
TYPES = {
    "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
    "image/heic": "heic", "image/heif": "heif",
    "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm",
}
MAX_BYTES = {"image": 15 * 1024 * 1024, "video": 300 * 1024 * 1024}

_client = None


def public_base() -> str:
    return os.environ.get("R2_PUBLIC_URL", "").rstrip("/")


def r2_on() -> bool:
    return all(os.environ.get(k) for k in ("R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET")) \
        and bool(public_base())


def is_our_media(url: Optional[str]) -> bool:
    if not url:
        return False
    base = public_base()
    return url.startswith(LEGACY_PREFIX) or bool(base and url.startswith(base + "/"))


def is_r2_url(url: Optional[str]) -> bool:
    base = public_base()
    return bool(url and base and url.startswith(base + "/"))


def _r2():
    global _client
    if _client is None:
        import boto3
        from botocore.config import Config
        _client = boto3.client(
            "s3", endpoint_url=f"https://{os.environ['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com",
            aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"], aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
            region_name="auto", config=Config(signature_version="s3v4"))
    return _client


class UploadRefused(ValueError):
    pass


def sign_upload(user_id: str, kind: str, folder: str, content_type: str, size: int) -> dict:
    content_type = (content_type or "").split(";")[0].strip().lower()
    if kind not in MAX_BYTES or not content_type.startswith(f"{kind}/") or content_type not in TYPES:
        raise UploadRefused("That file type can't be uploaded")
    if not FOLDER.match(folder or ""):
        raise UploadRefused("Unknown upload folder")
    if not 0 < size <= MAX_BYTES[kind]:
        raise UploadRefused("That file is too big")
    key = f"{folder}/{user_id}/{uuid.uuid4().hex}.{TYPES[content_type]}"
    url = _r2().generate_presigned_url(
        "put_object", ExpiresIn=900,
        Params={"Bucket": os.environ["R2_BUCKET"], "Key": key, "ContentType": content_type, "ContentLength": size})
    return {"upload_url": url, "public_url": f"{public_base()}/{key}", "key": key, "content_type": content_type}


def mime_for(url: str) -> str:
    ext = (url or "").rsplit(".", 1)[-1].lower()
    return {"webm": "video/webm", "mov": "video/quicktime"}.get(ext, "video/mp4")
