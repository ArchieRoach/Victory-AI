"""Fight tickets: the Promoter puts a fighter's ticket link in front of their fans.

Goal: bums on seats. Fighters (especially amateurs and small-hall pros) often have to sell their own
  tickets; fans who follow them in the app are the warmest buyers they have.
Psychology: a concrete date and a one-tap button turn "I'll come and watch" into a purchase
  (implementation intentions, least effort). A real count of fans who tapped gives the fighter
  honest feedback that promoting works (visible progress).
Design: one "next fight" per fighter (opponent, event, date, optional venue, ticket link). The link
  must be the full https page (no short links that hide where they go), and the server opens it to
  check it's live before it's shown. Known ticket sites get a tick; anything else shows its web
  address so fans can see where they're going. Fans see it on the profile, on a public fight page
  and as a QR code on the poster. We never sell tickets or take a cut: the link goes straight to the
  seller. 18+ only, the same rule as venues on posters: a fight date, place and ticket page say where
  a fighter will be.
"""
import asyncio
import ipaddress
import re
import socket
from datetime import date, timedelta
from typing import Optional, Tuple
from urllib.parse import urljoin, urlsplit

SHORTENERS = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "buff.ly", "cutt.ly", "rebrand.ly",
    "shorturl.at", "tiny.cc", "lnkd.in", "rb.gy", "t.ly", "bl.ink", "s.id", "linktr.ee", "tiny.one",
}
TICKET_SITES = (
    "eventbrite", "ticketmaster", "seetickets", "skiddle", "dice.fm", "fixr.co", "ticketsource",
    "ticketweb", "axs.com", "universe.com", "gigantic.com", "ticketline.co.uk", "eventim", "tixr.com",
    "billetto", "wegottickets.com", "ticketsolve", "tickettailor.com", "eventcube", "trybooking.com",
    "fatsoma.com", "ents24.com",
)
OWN_HOSTS = ("victoryai.co.uk", "victory-ai-alpha.vercel.app", "railway.app")
TEXT = {"opponent": 40, "event": 60, "venue": 80}
MAX_DAYS_AHEAD = 400
_CONTROL = re.compile(r"[\x00-\x1f\x7f]")


def _text(value, limit: int) -> str:
    return _CONTROL.sub("", str(value or "")).strip()[:limit]


def host_of(url: str) -> str:
    try:
        return (urlsplit(url).hostname or "").lower().rstrip(".")
    except ValueError:
        return ""


def _bare(host: str) -> str:
    return host[4:] if host.startswith("www.") else host


def is_ticket_site(host: str) -> bool:
    host = _bare(host)
    return any(site in host for site in TICKET_SITES)


def link_problem(url: str) -> Optional[str]:
    url = (url or "").strip()
    if not url:
        return "Add your ticket link"
    if len(url) > 500 or any(c.isspace() for c in url):
        return "That doesn't look like a web link"
    try:
        parts = urlsplit(url)
    except ValueError:
        return "That doesn't look like a web link"
    if parts.scheme != "https":
        return "Use the full link starting with https://"
    host = (parts.hostname or "").lower().rstrip(".")
    if parts.username or parts.password or not host or "." not in host:
        return "That doesn't look like a web link"
    try:
        ipaddress.ip_address(host)
        return "Use the ticket page's web address, not a number"
    except ValueError:
        pass
    if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
        return "That doesn't look like a web link"
    if _bare(host) in SHORTENERS:
        return "Use the full ticket page link, not a short link, so fans can see where it goes"
    if any(_bare(host) == h or host.endswith("." + h) for h in OWN_HOSTS):
        return "Use the link from the ticket seller's site"
    return None


def clean_fight(data: dict, today: date) -> Tuple[Optional[dict], Optional[str]]:
    data = data or {}
    out = {k: _text(data.get(k), n) for k, n in TEXT.items()}
    if not out["opponent"] and not out["event"]:
        return None, "Add your opponent or the event name"
    try:
        when = date.fromisoformat(str(data.get("date") or "")[:10])
    except ValueError:
        return None, "Pick the fight date"
    if when < today:
        return None, "That date has already gone"
    if when > today + timedelta(days=MAX_DAYS_AHEAD):
        return None, "Pick a date in the next year"
    url = str(data.get("ticket_url") or "").strip()
    problem = link_problem(url)
    if problem:
        return None, problem
    host = host_of(url)
    out.update(date=when.isoformat(), ticket_url=url, ticket_host=_bare(host), ticket_site=is_ticket_site(host))
    return out, None


def is_upcoming(fight: Optional[dict], today: date) -> bool:
    try:
        return bool(fight) and date.fromisoformat(fight["date"]) >= today
    except (KeyError, ValueError, TypeError):
        return False


def public_fight(fight: dict) -> dict:
    keys = ("opponent", "event", "venue", "date", "ticket_url", "ticket_host", "ticket_site")
    return {k: fight.get(k) for k in keys}


def _public_ip(host: str) -> bool:
    try:
        infos = socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)
    except (socket.gaierror, UnicodeError):
        return False
    for info in infos:
        ip = ipaddress.ip_address(info[4][0])
        if not ip.is_global:
            return False
    return bool(infos)


# Sites like Ticketmaster often answer robots with 403/429 even when the page is fine for people.
REACHABLE = set(range(200, 400)) | {401, 403, 405, 429}


async def check_link(url: str, client, resolve=_public_ip, max_hops: int = 5) -> Optional[str]:
    """Open the link like a browser would, following redirects by hand so none lands on a
    private address. Returns a problem for the fighter, or None when the page opens."""
    for _ in range(max_hops + 1):
        problem = link_problem(url)
        if problem:
            return problem
        if not await asyncio.to_thread(resolve, host_of(url)):
            return "We couldn't find that website. Check the link"
        try:
            r = await client.get(url, follow_redirects=False, headers={"User-Agent": "Mozilla/5.0 (VictoryAI link check)"})
        except Exception:
            return "That link didn't open. Check it and try again"
        if r.status_code in (301, 302, 303, 307, 308) and r.headers.get("location"):
            url = urljoin(url, r.headers["location"])
            continue
        if r.status_code in REACHABLE:
            return None
        return "That link doesn't open a page. Check it and try again"
    return "That link redirects too many times"
