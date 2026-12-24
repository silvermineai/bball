"""Division II and III schedules, scores and box scores, straight from NCAA.com.

SportsDataverse only covers Division I, so the other two divisions come from the
data service behind NCAA.com's own scoreboard. Each finished game is downloaded
once and kept as one line per player. No play-by-play.

The feed has no player ids, so a player is a name on a team.
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sqlite3
import time
import unicodedata
import zlib
from concurrent.futures import ThreadPoolExecutor

import requests

from . import sources

API = "https://sdataprod.ncaa.com/"
CACHE = sources.ROOT / ".local/hoops/ncaa.sqlite3"
CALENDAR = ("NCAA_schedules_games_web", "c653d0ac163b47bed513cd94aab887828c4ec7f4f9f698ea2bdcc574064e8d80")
CONTESTS = ("GetContests_web", "4bcb5e6432fa9da365c0c19af01b1f9015cc7eb5c21e7af2dba308784a166df7")
BOX = ("NCAA_GetGamecenterBoxscoreBasketballById_web", "4a7fa26398db33de3ff51402a90eb5f25acef001cca28d239fe5361315d1419a")
DIVISIONS = (2, 3)
MONTHS = (10, 11, 12, 1, 2, 3, 4)
WORKERS = 5
STATS = {"min": "minutesPlayed", "pts": "points", "reb": "totalRebounds", "ast": "assists", "stl": "steals", "blk": "blockedShots", "tov": "turnovers",
         "fgm": "fieldGoalsMade", "fga": "fieldGoalsAttempted", "tpm": "threePointsMade", "tpa": "threePointsAttempted",
         "ftm": "freeThrowsMade", "fta": "freeThrowsAttempted", "orb": "offensiveRebounds"}
# Team and player ids share tables with ESPN's, so NCAA ones start far above them.
TEAM_BASE, GAME_BASE, PLAYER_BASE = 10**9, 2 * 10**9, 10**12

SCHEMA = f"""
CREATE TABLE IF NOT EXISTS contests(id INTEGER PRIMARY KEY, season INTEGER, div INTEGER, both INTEGER, date TEXT, epoch INTEGER, timed INTEGER, state TEXT,
  home TEXT, away TEXT, hs INTEGER, as_ INTEGER, hconf TEXT, aconf TEXT, tv TEXT);
CREATE INDEX IF NOT EXISTS contests_season ON contests(season, date);
CREATE TABLE IF NOT EXISTS teams(slug TEXT PRIMARY KEY, id INTEGER, name TEXT, full TEXT, abbr TEXT, mascot TEXT, color TEXT);
CREATE TABLE IF NOT EXISTS boxes(id INTEGER PRIMARY KEY, tries INTEGER, ok INTEGER, at TEXT);
CREATE TABLE IF NOT EXISTS lines(contest INTEGER, team TEXT, name TEXT, num TEXT, pos TEXT, cls TEXT, starter INTEGER, {", ".join(f"{k} REAL" for k in STATS)},
  PRIMARY KEY(contest, team, name)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS days(season INTEGER, div INTEGER, date TEXT, at TEXT, PRIMARY KEY(season, div, date)) WITHOUT ROWID;
"""


def connect() -> sqlite3.Connection:
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(CACHE, timeout=60)
    db.executescript(SCHEMA)
    return db


_session = requests.Session()
_session.headers.update({"User-Agent": "hoops-stats/1.0", "Accept": "application/json"})


def query(which, variables: dict) -> dict:
    meta, digest = which
    params = {"meta": meta, "extensions": json.dumps({"persistedQuery": {"version": 1, "sha256Hash": digest}}, separators=(",", ":")),
              "variables": json.dumps(variables, separators=(",", ":"))}
    for wait in (0.1, 3, 15):
        time.sleep(wait)
        try:
            r = _session.get(API, params=params, timeout=40)
            if r.status_code < 500 and r.status_code != 429:
                r.raise_for_status()
                body = r.json()
                if body.get("errors") and not body.get("data"):
                    raise ValueError(str(body["errors"])[:200])
                return body.get("data") or {}
        except (requests.ConnectionError, requests.Timeout):
            pass
    raise ConnectionError(f"NCAA.com did not answer {meta} {variables}")


def _iso(us: str) -> str:
    return dt.datetime.strptime(us, "%m/%d/%Y").date().isoformat()


def _contest(c: dict, season: int, div: int, date: str):
    t = {bool(x["isHome"]): x for x in c.get("teams") or []}
    if len(t) != 2 or not all(x.get("seoname") for x in t.values()):
        return None
    h, a = t[True], t[False]
    return (c["contestId"], season, div, 0, date, c.get("startTimeEpoch"), int(bool(c.get("hasStartTime")) and not c.get("tba")), c.get("gameState"), h["seoname"], a["seoname"],
            h.get("score"), a.get("score"), h.get("conferenceSeo"), a.get("conferenceSeo"), c.get("broadcasterName")), [
            (x["seoname"], x.get("nameShort"), x.get("name6Char")) for x in (h, a)]


def schedule(db, season: int, today: dt.date) -> int:
    """Every day once; then only days whose games could still change."""
    now = dt.datetime.now(dt.timezone.utc)
    seen = {(d, day): at for d, day, at in db.execute("SELECT div, date, at FROM days WHERE season=?", (season,))}
    finished = today > dt.date(season, 5, 1)
    jobs = []
    for div in DIVISIONS:
        if finished and any(d == div for d, _ in seen):
            continue
        for month in MONTHS:
            games = (query(CALENDAR, {"sportCode": "MBB", "seasonYear": season - 1, "division": div, "month": month}).get("schedules") or {}).get("games") or []
            for g in games:
                day = _iso(g["contestDate"]); at = seen.get((div, day))
                age = (now - dt.datetime.fromisoformat(at)).total_seconds() / 3600 if at else 1e9
                gap = (today - dt.date.fromisoformat(day)).days
                if age > (1 if 0 <= gap <= 3 else 20 if -7 <= gap <= 14 else 24 * 7):
                    jobs.append((div, g["contestDate"], day))
    def pull(job):
        div, us, day = job
        return job, query(CONTESTS, {"sportCode": "MBB", "division": div, "seasonYear": season - 1, "contestDate": us}).get("contests") or []
    n = 0
    with ThreadPoolExecutor(WORKERS) as pool:
        for (div, _, day), contests in pool.map(pull, jobs):
            rows = [r for c in contests if (r := _contest(c, season, div, day))]
            keep = [r[0][0] for r in rows]
            # A game dropped or moved off this day must not linger.
            db.execute(f"DELETE FROM contests WHERE season=? AND div=? AND date=? AND both=0 AND id NOT IN ({','.join('?' * len(keep))})", (season, div, day, *keep))
            for row, names in rows:
                old = db.execute("SELECT div, both FROM contests WHERE id=?", (row[0],)).fetchone()
                both = int(bool(old) and (old[1] or old[0] != div))  # listed under both divisions
                db.execute("INSERT OR REPLACE INTO contests VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (*row[:3], both, *row[4:]))
                db.executemany("INSERT INTO teams(slug, name, abbr) VALUES (?,?,?) ON CONFLICT(slug) DO UPDATE SET name=excluded.name, abbr=excluded.abbr", names)
            db.execute("INSERT OR REPLACE INTO days VALUES (?,?,?,?)", (season, div, day, now.isoformat()))
            n += len(rows)
        db.commit()
    return n


def _num(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        m = re.match(r"(\d+):(\d+)$", str(v or ""))
        return int(m[1]) + int(m[2]) / 60 if m else 0.0


def parse_box(box: dict):
    """(teams, player lines) for one game, or None when no player stats were filed."""
    teams = {int(t["teamId"]): t for t in box.get("teams") or [] if t.get("teamId")}
    lines = {}
    for side in box.get("teamBoxscore") or []:
        t = teams.get(int(side["teamId"]))
        for p in (side.get("playerStats") or []) if t else []:
            name = " ".join(f"{p.get('firstName') or ''} {p.get('lastName') or ''}".split())
            stats = [_num(p.get(f)) for f in STATS.values()]
            if not name or name.upper() in ("TEAM", "TM") or not any(stats):
                continue
            lines[(t["seoname"], name)] = (t["seoname"], name, str(p.get("number") if p.get("number") is not None else ""), p.get("position") or None,
                                           p.get("year") or None, int(bool(p.get("starter"))), *stats)
    info = [(int(t["teamId"]), t.get("nameFull"), t.get("teamName"), (t.get("color") or "").lstrip("#").lower() or None, t["seoname"]) for t in teams.values()]
    return (info, list(lines.values())) if lines else None


def boxes(db, season: int, log=print) -> int:
    """Box scores for finished games we do not have yet. A game with nothing filed is retried twice."""
    todo = [r[0] for r in db.execute("""SELECT c.id FROM contests c LEFT JOIN boxes b ON b.id=c.id WHERE c.season=? AND c.state='F' AND c.hs+c.as_>40
        AND (b.id IS NULL OR (b.ok=0 AND b.tries<3 AND b.at<?)) ORDER BY c.date DESC""", (season, (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=20)).isoformat()))]
    if not todo:
        return 0
    n = failed = 0
    def pull(i):
        try:
            return i, query(BOX, {"contestId": str(i), "staticTestEnv": None}).get("boxscore") or {}
        except (ConnectionError, ValueError, requests.HTTPError):
            return i, None
    with ThreadPoolExecutor(WORKERS) as pool:
        for k, (i, box) in enumerate(pool.map(pull, todo)):
            if box is None:
                failed += 1
                if failed > 25 and failed > n:
                    pool.shutdown(cancel_futures=True); raise ConnectionError("NCAA.com keeps refusing box scores; stopping")
                continue
            got = parse_box(box)
            if got:
                db.executemany("UPDATE teams SET id=?, full=?, mascot=?, color=? WHERE slug=?", got[0])
                db.executemany("DELETE FROM lines WHERE contest=? AND team=?", {(i, r[0]) for r in got[1]})
                db.executemany(f"INSERT INTO lines VALUES ({','.join('?' * (7 + len(STATS)))})", [(i, *r) for r in got[1]])
                n += 1
            db.execute("INSERT INTO boxes VALUES (?,1,?,?) ON CONFLICT(id) DO UPDATE SET tries=tries+1, ok=excluded.ok, at=excluded.at", (i, int(bool(got)), dt.datetime.now(dt.timezone.utc).isoformat()))
            db.commit()
            if k % 250 == 249:
                log(f"  box scores {k + 1}/{len(todo)}")
    db.commit()
    return n


def refresh(log=print) -> list[str]:
    """This season in full; the two before it as scores only, to seed and tune the ratings."""
    from . import campus
    db, today, changed = connect(), dt.date.today(), []
    try:
        for old in (sources.SEASON - 2, sources.SEASON - 1):
            if not db.execute("SELECT 1 FROM days WHERE season=? LIMIT 1", (old,)).fetchone():
                log(f"  D2 and D3 scores {old}"); schedule(db, old, today)
        before = db.execute("SELECT count(*), total(hs), total(as_), count(DISTINCT date) FROM contests WHERE season=?", (sources.SEASON,)).fetchone()
        schedule(db, sources.SEASON, today)
        after = db.execute("SELECT count(*), total(hs), total(as_), count(DISTINCT date) FROM contests WHERE season=?", (sources.SEASON,)).fetchone()
        if n := boxes(db, sources.SEASON, log):
            changed.append(f"ncaa_box ({n} games)")
        if n := campus.refresh(db, sources.SEASON, log):
            changed.append(f"campus_box ({n} games)")
        if before != after:
            changed.append("ncaa_schedule")
    finally:
        db.commit(); db.close()
    return changed


def player_key(name: str) -> str:
    """'Smith, Jr., J.D.' and 'JD Smith Jr' should land on the same person."""
    s = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    s = re.sub(r"[.'`’]", "", s)
    return " ".join(w for w in re.split(r"[^a-z]+", s) if w and w not in ("jr", "sr", "ii", "iii", "iv"))


def player_id(team: str, key: str) -> int:
    """Stable from build to build, and small enough for JavaScript to hold exactly."""
    raw = f"{team}|{key}".encode()
    return PLAYER_BASE + (zlib.crc32(raw) << 16 | zlib.adler32(raw) & 0xFFFF) 
