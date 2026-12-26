"""Player lines for the few schools NCAA.com lists without any.

Schools that recently joined Division II or III have scores on NCAA.com but no
player stats. Their own athletics sites publish the same box scores. Only those
schools are read, each finished game once, waiting as long between pages as the
sites ask crawlers to.
"""

from __future__ import annotations

import datetime as dt
import re
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlsplit

import requests
from lxml import html

from . import sources
from .ncaa import STATS, _num, connect, player_key

SIDEARM, PRESTO = 30, 10  # each platform's Crawl-delay, in seconds
LARGEST = 10_000_000  # bytes; the biggest real page is about one million
SITES = {
    "vanguard": ("https://vanguardlions.com", SIDEARM),
    "johnson-wales-charlotte": ("https://charlotte.jwuathletics.com", SIDEARM),
    "lyon": ("https://lyonscots.com", SIDEARM),
    "usc-beaufort": ("https://uscbathletics.com", SIDEARM),
    "westmont-college": ("https://athletics.westmont.edu", SIDEARM),
    "notre-dame-md": ("https://notredamegators.com", SIDEARM),
    "middle-georgia-st": ("https://mgaknights.com", SIDEARM),
    "merced": ("https://ucmercedbobcats.com", SIDEARM),
    "jamestown": ("https://jimmiepride.com", SIDEARM),
    "point-park": ("https://pointparksports.com", SIDEARM),
    "roosevelt-university": ("https://rooseveltlakers.com", SIDEARM),
    "jessup": ("https://jessupathletics.com", SIDEARM),
    "regent": ("https://regentroyals.com", SIDEARM),
    "penn-st-brandywine": ("https://psubrandywineathletics.com", PRESTO),
    "carlow": ("https://athletics.carlow.edu", PRESTO),
}
SCHEMA = "CREATE TABLE IF NOT EXISTS campus(contest INTEGER, team TEXT, tries INTEGER, ok INTEGER, at TEXT, PRIMARY KEY(contest, team)) WITHOUT ROWID"
# Column headings on either platform, for whole numbers and for made-attempted pairs.
ONE = {"MIN": "min", "PTS": "pts", "REB": "reb", "A": "ast", "AST": "ast", "STL": "stl", "BLK": "blk", "TO": "tov", "OREB": "orb"}
PAIR = {"FG": ("fgm", "fga"), "FGM-A": ("fgm", "fga"), "3PT": ("tpm", "tpa"), "3PM-A": ("tpm", "tpa"), "FT": ("ftm", "fta"), "FTM-A": ("ftm", "fta"), "ORB-DRB": ("orb", None)}
CLASSES = {"fr": "Freshman", "so": "Sophomore", "jr": "Junior", "sr": "Senior", "gr": "Graduate", "1s": "Freshman", "2n": "Sophomore", "3r": "Junior", "4t": "Senior", "5t": "Graduate"}


def _text(node) -> str:
    return " ".join(node.text_content().split())


def _name(s: str) -> str:
    s = " ".join(s.split())
    if "," in s:
        last, first = s.split(",", 1)
        s = f"{first.strip(' ,')} {last.strip()}"
    return s.title() if s.isupper() else s


def _rows(table):
    """(headings, rows of cells) with nested tables ignored."""
    rows = [[c for c in r if c.tag in ("td", "th")] for r in table.iter("tr")]
    rows = [r for r in rows if r]
    head = next((i for i, r in enumerate(rows) if {"PLAYER", "NAME", "FULL NAME"} & {_text(c).upper() for c in r}), None)
    return ([], []) if head is None else ([_text(c).upper() for c in rows[head]], rows[head + 1:])


def parse_box(page: str) -> list[list[dict]]:
    """Each side's players, in the order the page shows them."""
    sides = []
    for table in html.fromstring(page).iter("table"):
        head, rows = _rows(table)
        if not {"MIN", "PTS", "REB"} <= set(head):
            continue
        side, starting = [], True
        for cells in rows:
            if len(cells) != len(head):
                starting = starting and "RESERVE" not in _text(cells[0]).upper() and "BENCH" not in _text(cells[0]).upper()
                continue
            by = dict(zip(head, cells)); cell = by["PLAYER"]
            link = cell.xpath(".//*[contains(@class,'player')]")
            name = _name(re.sub(r"^[\d\s-]+", "", _text(link[0] if link else cell)))
            num = re.match(r"\d+", _text(by["##"] if "##" in by else cell))
            pos = re.search(r"-\s*([GFC])\b", _text(cell)[-6:].upper()) if "##" not in by else None
            line = dict.fromkeys(STATS, 0.0)
            for h, c in by.items():
                if h in ONE:
                    line[ONE[h]] = _num(_text(c))
                elif h in PAIR:
                    for key, v in zip(PAIR[h], _text(c).split("-")):
                        if key:
                            line[key] = _num(v)
            if not name or set(name.upper().split()) <= {"TEAM", "TM", "TOTALS", "TOTAL"} or not any(line.values()):
                continue
            side.append({"name": name, "num": re.sub(r"^0(?=[1-9])", "", num[0]) if num else "", "pos": pos[1] if pos else None, "starter": int("*" in _text(by["GS"]) if "GS" in by else starting), **line})
        if side:
            sides.append(side)
    return sides


def parse_roster(page: str) -> dict:
    """player key -> (position, class), from a table or from one card per player."""
    def pair(pos, cls):
        p = re.search(r"[GFCW]", pos.upper()); c = re.search(r"fr|so|jr|sr|gr|1s|2n|3r|4t|5t", cls.lower())
        return "F" if p and p[0] == "W" else p[0] if p else None, CLASSES[c[0]] if c else None

    out, doc = {}, html.fromstring(page)
    for card in doc.xpath("//*[@role='group' and contains(@aria-label, ' details')]"):
        facts = dict(_text(li).split(":", 1) for li in card.iter("li") if ":" in _text(li))
        if "Position" in facts:
            out[player_key(card.get("aria-label").removesuffix(" details"))] = pair(facts["Position"], facts.get("Class", ""))
    for table in doc.iter("table"):
        head, rows = _rows(table)
        head = [h.rstrip(".:") for h in head]
        name = [i for i, h in enumerate(head) if h in ("NAME", "FULL NAME", "PLAYER")]  # two when first and last are apart
        pos = next((i for i, h in enumerate(head) if h in ("POS", "POSITION")), None)
        cls = next((i for i, h in enumerate(head) if h in ("CL", "YR", "CLASS", "YEAR", "ACADEMIC YEAR", "ACADEMIC YR", "ELIG")), None)
        if not name or pos is None:
            continue
        for cells in rows:
            cells = cells[-len(head):]  # some rows open with an extra cell for phones
            if len(cells) != len(head):
                continue
            # Phones get the heading repeated inside each cell.
            value = lambda i: _text(cells[i]).split(":")[-1].strip() if i is not None else ""
            who = [next((_text(a) for a in cells[i].iter("a") if _text(a)), value(i)) for i in name]
            out[player_key(_name(" ".join(who)))] = pair(value(pos), value(cls))
    return out


def same_site(url: str, base: str) -> bool:
    """A page may only send us to its own site, never to another host or this network."""
    host = lambda u: (urlsplit(u).hostname or "").removeprefix("www.")
    return urlsplit(url).scheme == "https" and host(url) == host(base)


def read(s: requests.Session, url: str, base: str) -> str:
    for _ in range(5):
        if not same_site(url, base):
            raise ValueError(f"left the site: {url[:100]}")
        with s.get(url, timeout=60, stream=True, allow_redirects=False) as r:
            if r.is_redirect:
                url = urljoin(url, r.headers["Location"])
                continue
            r.raise_for_status()
            body = b""
            for part in r.iter_content(1 << 16):
                body += part
                if len(body) > LARGEST:
                    raise ValueError(f"page too large: {url[:100]}")
            return body.decode(r.encoding if "charset" in r.headers.get("Content-Type", "") and r.encoding else "utf-8", "replace")
    raise ValueError(f"too many redirects: {url[:100]}")


def parse_schedule(page: str, base: str) -> dict:
    """box score address -> date."""
    out = {}
    for a in html.fromstring(page).iter("a"):
        href = a.get("href") or ""
        if m := re.search(r"/boxscores/(\d{4})(\d\d)(\d\d)_\w+\.xml$", href):
            day = dt.date(*map(int, m.groups()))
        elif re.search(r"/boxscore/\d+$", href) and (m := re.search(r"on (\w+ \d+, \d{4})", a.get("aria-label") or "")):
            day = dt.datetime.strptime(m[1], "%B %d, %Y").date()
        else:
            continue
        if same_site(url := urljoin(base, href), base):
            out[url] = day
    return out


def pick(sides: list[list[dict]], ours: int, theirs: int):
    """Our side of the box, trusted only when both teams' points add up to the final score."""
    totals = [round(sum(p["pts"] for p in s)) for s in sides[:2]]  # some pages repeat the tables for each half
    if len(totals) == 2 and ours != theirs and sorted(totals) == sorted((ours, theirs)):
        return sides[totals.index(ours)]
    return None


def _school(slug: str, season: int, games: list) -> tuple[str, dict, dict, str | None]:
    base, delay = SITES[slug]
    s = requests.Session(); s.headers["User-Agent"] = "hoops-stats/1.0"
    year = f"{season - 1}-{season % 100:02d}"
    root = f"{base}/sports/mbkb/{year}/" if delay == PRESTO else f"{base}/sports/mens-basketball/"
    first = True

    def get(url):
        nonlocal first
        if not first:
            time.sleep(delay)
        first = False
        return read(s, url, base)

    found, roster = {}, {}
    try:
        links = parse_schedule(get(f"{root}schedule" + ("" if delay == PRESTO else f"/{year}")), base)
        try:
            roster = parse_roster(get(f"{root}roster" + ("" if delay == PRESTO else f"/{year}")))
        except (requests.RequestException, ValueError):
            pass  # stats without positions still count
        for contest, date, ours, theirs in games:
            day = dt.date.fromisoformat(date)
            near = sorted((abs((d - day).days), url) for url, d in links.items() if abs((d - day).days) <= 1)
            found[contest] = None
            for _, url in near:
                try:
                    if side := pick(parse_box(get(url)), ours, theirs):
                        found[contest] = side
                        break
                except (requests.RequestException, ValueError, KeyError):
                    continue
        return slug, found, roster, None
    except (requests.RequestException, ValueError) as e:
        return slug, found, roster, str(e)[:160]


def refresh(log=print) -> list[str]:
    db = connect()
    try:
        n = fill(db, sources.SEASON, log)
        return [f"campus_box ({n} games)"] if n else []
    finally:
        db.close()


def fill(db, season: int, log=print) -> int:
    """Fill in the missing side of each finished game. A game that does not match is retried twice."""
    db.execute(SCHEMA)
    now = dt.datetime.now(dt.timezone.utc)
    todo = {}
    for slug in SITES:
        games = db.execute("""SELECT c.id, c.date, CASE WHEN c.home=:s THEN c.hs ELSE c.as_ END, CASE WHEN c.home=:s THEN c.as_ ELSE c.hs END
            FROM contests c JOIN boxes b ON b.id=c.id LEFT JOIN campus x ON x.contest=c.id AND x.team=:s
            WHERE c.season=:y AND c.state='F' AND :s IN (c.home, c.away) AND NOT EXISTS (SELECT 1 FROM lines l WHERE l.contest=c.id AND l.team=:s)
            AND (x.contest IS NULL OR (x.tries<3 AND x.at<:t)) ORDER BY c.date""", {"s": slug, "y": season, "t": (now - dt.timedelta(hours=20)).isoformat()}).fetchall()
        if games:
            todo[slug] = games
    if not todo:
        return 0
    n = 0
    with ThreadPoolExecutor(len(todo)) as pool:  # one polite reader per school
        for slug, found, roster, problem in pool.map(lambda s: _school(s, season, todo[s]), todo):
            if any(found.values()):
                sources.mark()
            for contest, side in found.items():
                rows = {}
                for p in side or []:
                    pos, cls = roster.get(player_key(p["name"]), (None, None))
                    rows[p["name"]] = (contest, slug, p["name"], p["num"], pos or p["pos"], cls, p["starter"], *(p[k] for k in STATS))
                db.executemany(f"INSERT OR REPLACE INTO lines VALUES ({','.join('?' * (7 + len(STATS)))})", list(rows.values()))
                db.execute("INSERT INTO campus VALUES (?,?,1,?,?) ON CONFLICT(contest, team) DO UPDATE SET tries=tries+1, ok=excluded.ok, at=excluded.at", (contest, slug, int(bool(side)), now.isoformat()))
                n += bool(side)
            db.commit()
            missing = sum(not s for s in found.values())
            if problem or missing:
                log(f"  {slug}: {len(found) - missing}/{len(todo[slug])} games from its own site{'; ' + problem if problem else ''}")
    return n
