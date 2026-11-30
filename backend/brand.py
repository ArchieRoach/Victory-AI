"""Brand studio: the Promoter designs a fighter's logo and fight posters, and pins them to their profile.

Goal: permission to show off and identity expression. A fighter with a logo and a poster looks like
  a real fighter, shares it, and pulls fans to their profile (more followers, more merch sales).
Psychology: the IKEA effect (people value and share what they helped make), plus self-presentation:
  a pinned logo says "this is who I am" before anyone reads a word.
Design: the app draws logos and posters from a designer kit (symbols, frames, type, palettes) rather
  than an AI image model. AI images came out with garbled letters and watermarks; the kit is sharp,
  print-ready for merch, instant and free. Only the choices are stored (a small spec), and every
  screen draws the same art from it. Under-18s can't put a venue on a poster (where they'll be).
"""
import re
from typing import Optional, Tuple

SYMBOLS = ("glove", "bolt", "crown", "flame", "star", "horns", "gem", "trophy", "mountain", "target")
FRAMES = ("circle", "shield", "hex", "diamond", "none")
LAYOUTS = ("badge", "stacked", "monogram")
FONTS = ("modern", "tech", "classic")
PALETTES = ("victory", "teal", "blaze", "gold", "crimson", "ice", "mono", "vintage")
TEMPLATES = ("main_event", "neon", "classic")

LOGO_TEXT = {"name": 24, "tagline": 28}
POSTER_TEXT = {"headline": 24, "opponent": 24, "event": 28, "date_text": 28, "venue": 40, "tagline": 48}
PHOTO_PREFIX = "https://res.cloudinary.com/"

_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


def _text(value, limit: int) -> str:
    return _CONTROL.sub("", str(value or "")).strip()[:limit]


def _pick(value, allowed, default):
    return value if value in allowed else default


def clean_logo(spec: dict) -> Tuple[Optional[dict], Optional[str]]:
    spec = spec or {}
    out = {k: _text(spec.get(k), n) for k, n in LOGO_TEXT.items()}
    if not out["name"]:
        return None, "Give your brand a name"
    out.update(
        symbol=_pick(spec.get("symbol"), SYMBOLS, "glove"),
        frame=_pick(spec.get("frame"), FRAMES, "circle"),
        layout=_pick(spec.get("layout"), LAYOUTS, "badge"),
        font=_pick(spec.get("font"), FONTS, "modern"),
        palette=_pick(spec.get("palette"), PALETTES, "victory"),
    )
    return out, None


def clean_poster(spec: dict, minor: bool) -> Tuple[Optional[dict], Optional[str]]:
    spec = spec or {}
    out = {k: _text(spec.get(k), n) for k, n in POSTER_TEXT.items()}
    if not out["headline"]:
        return None, "Add your fight name"
    if minor:
        out["venue"] = ""
    photo = str(spec.get("photo_url") or "")
    if photo and not (photo.startswith(PHOTO_PREFIX) and len(photo) <= 400):
        return None, "Add your photo again"
    out.update(
        template=_pick(spec.get("template"), TEMPLATES, "main_event"),
        palette=_pick(spec.get("palette"), PALETTES, "victory"),
        photo_url=photo,
        show_logo=bool(spec.get("show_logo", True)),
        ticket_qr=bool(spec.get("ticket_qr", False)),
    )
    return out, None


def words_to_check(kind: str, spec: dict) -> str:
    keys = LOGO_TEXT if kind == "logo" else POSTER_TEXT
    return " | ".join(spec[k] for k in keys if spec.get(k))


def public_brand(brand: Optional[dict], minor: bool) -> dict:
    brand = brand or {}
    out = {}
    if brand.get("logo"):
        out["logo"] = brand["logo"]
    if brand.get("poster"):
        poster = dict(brand["poster"])
        if minor:
            poster["venue"] = ""
        out["poster"] = poster
    return out
