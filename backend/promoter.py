"""The Promoter: one of the fighter's three AI coaches (Fight Coach, S&C Coach, Promoter).

Goal: fighters build an audience and earn from it where their audience already is.
Psychology: creators go where the eyes are (TikTok, YouTube, Instagram); asking them to pick one
  platform loses them. Selling where people already scroll beats asking them to visit a new shop
  (least effort).
Design:
- Multistream: a fighter saves the stream key from each platform once. Going live in Victory AI
  sends the same stream to all of them (Livepeer multistream). Keys are encrypted at rest and never
  sent back, only their last 4 characters. 18+ only: TikTok LIVE is 18+, and a public stream on
  another platform can't keep the under-18 privacy defaults. Squad-only streams never go out.
- Merch feeds: a public catalogue file per pro that Instagram/Facebook Commerce Manager reads on a
  schedule (Meta's data-feed CSV), and a file for TikTok Shop's bulk upload. Checkout stays in the
  app, so Buyer Protection and the hold on funds still apply.
"""
import base64
import csv
import hashlib
import io
import os
import re
from typing import Dict, List, Optional

from cryptography.fernet import Fernet, InvalidToken

PLATFORMS = {
    "youtube": {"name": "YouTube", "default_url": "rtmp://a.rtmp.youtube.com/live2"},
    "tiktok": {"name": "TikTok", "default_url": ""},
    "instagram": {"name": "Instagram", "default_url": "rtmps://live-upload.instagram.com:443/rtmp/"},
}
URL_RE = re.compile(r"^rtmps?://[A-Za-z0-9.\-]+(:\d{2,5})?(/[\w\-./~%]*)?$")
KEY_RE = re.compile(r"^[\w\-?=&.:%+/]{4,300}$")


def _fernet() -> Fernet:
    secret = os.environ.get("STREAM_KEY_SECRET") or os.environ.get("JWT_SECRET") or "dev-only-secret"
    return Fernet(base64.urlsafe_b64encode(hashlib.sha256(f"stream-keys|{secret}".encode()).digest()))


def seal(key: str) -> str:
    return _fernet().encrypt(key.encode()).decode()


def unseal(token: str) -> Optional[str]:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except (InvalidToken, ValueError):
        return None


def destination_problem(platform: str, url: str, key: str, has_saved_key: bool) -> Optional[str]:
    if platform not in PLATFORMS:
        return "Pick YouTube, TikTok or Instagram"
    if not URL_RE.match(url or ""):
        return f"Paste the {PLATFORMS[platform]['name']} server URL (it starts with rtmp:// or rtmps://)"
    if key and not KEY_RE.match(key):
        return f"That doesn't look like a {PLATFORMS[platform]['name']} stream key"
    if not key and not has_saved_key:
        return f"Paste your {PLATFORMS[platform]['name']} stream key"
    return None


def public_destination(d: dict) -> dict:
    key = unseal(d.get("key_sealed") or "") or ""
    return {"platform": d["platform"], "name": PLATFORMS[d["platform"]]["name"], "url": d.get("url", ""),
            "key_hint": f"•••• {key[-4:]}" if key else "", "enabled": bool(d.get("enabled"))}


def multistream_targets(destinations: List[dict]) -> List[dict]:
    """Livepeer multistream targets for the destinations switched on (source quality, sound on)."""
    out = []
    for d in destinations:
        key = unseal(d.get("key_sealed") or "")
        if not d.get("enabled") or not key:
            continue
        url = d["url"] if d["url"].endswith("/") else f"{d['url']}/"
        out.append({"profile": "source", "videoOnly": False,
                    "spec": {"name": f"victory-{d['platform']}", "url": f"{url}{key}"}})
    return out


# ---- Merch feeds ----

META_COLUMNS = ["id", "title", "description", "availability", "condition", "price", "link", "image_link", "brand",
                "inventory", "shipping"]
TIKTOK_COLUMNS = ["Product Name", "Product Description", "Category", "Brand", "Price (GBP)", "Quantity",
                  "Seller SKU", "Main Image URL", "Size", "Product Link"]


def _rows_csv(columns: List[str], rows: List[Dict[str, str]]) -> str:
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=columns, extrasaction="ignore")
    w.writeheader()
    for r in rows:
        w.writerow(r)
    return buf.getvalue()


def meta_feed(items: List[dict], brand: str, shop_url: str) -> str:
    rows = [{
        "id": i["item_id"], "title": i["title"][:150], "description": (i.get("description") or i["title"])[:5000],
        "availability": "in stock" if i.get("stock", 0) > 0 else "out of stock", "condition": "new",
        "price": f"{i['price_gbp']:.2f} GBP", "link": f"{shop_url}?item={i['item_id']}", "image_link": i["image_url"],
        "brand": brand, "inventory": str(i.get("stock", 0)), "shipping": f"GB:::{i.get('shipping_gbp', 0):.2f} GBP",
    } for i in items]
    return _rows_csv(META_COLUMNS, rows)


def tiktok_feed(items: List[dict], brand: str, shop_url: str) -> str:
    rows = []
    for i in items:
        sizes = i.get("sizes") or [""]
        for size in sizes:
            rows.append({
                "Product Name": i["title"][:255], "Product Description": i.get("description") or i["title"],
                "Category": "Sports & Outdoor > Fan Shop", "Brand": brand, "Price (GBP)": f"{i['price_gbp']:.2f}",
                "Quantity": str(i.get("stock", 0)), "Seller SKU": f"{i['item_id']}{'-' + size if size else ''}",
                "Main Image URL": i["image_url"], "Size": size, "Product Link": f"{shop_url}?item={i['item_id']}",
            })
    return _rows_csv(TIKTOK_COLUMNS, rows)


def feed_token(user_id: str) -> str:
    secret = os.environ.get("JWT_SECRET") or "dev-only-secret"
    return hashlib.sha256(f"merch-feed|{user_id}|{secret}".encode()).hexdigest()[:24]
