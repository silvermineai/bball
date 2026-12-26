"""Download the few summary-level release files the app needs.

Source: SportsDataverse bulk releases (CC BY 4.0). Play-by-play is never kept:
past closing spreads only exist inside the event files, so we read one number
per game out of them and delete the event file immediately.
"""

from __future__ import annotations

import filecmp
import shutil
import sys
import tempfile
from pathlib import Path

import polars as pl
import requests
import urllib3

ROOT = Path(__file__).resolve().parent.parent
HOME = ROOT / ".local/hoops"
RAW = HOME / "raw"
UNBUILT = HOME / "unbuilt"  # exists while saved data has not reached the app yet
FAILURES = (requests.RequestException, urllib3.exceptions.HTTPError, pl.exceptions.PolarsError, OSError)
BASE = "https://github.com/sportsdataverse/sportsdataverse-data/releases/download"
ESPN = "espn_mens_college_basketball"
SEASON = 2027
HISTORY = range(2019, SEASON)  # team/player boxes used to train the game model

FILES = {
    "mbb_schedule": f"{ESPN}_schedules",
    "team_box": f"{ESPN}_team_boxscores",
    "player_box": f"{ESPN}_player_boxscores",
    "ncaa_mbb_shots": "ncaa_mbb_shots",
    "ncaa_mbb_lineups": "ncaa_mbb_lineups",
    "ncaa_mbb_team_rosters": "ncaa_mbb_team_rosters",
    "mbb_player_crosswalk": "mbb_crosswalk",
    "mbb_team_crosswalk": "mbb_crosswalk",
    "mbb_player_value": "mbb_player_value",
    "event_odds": "espn_mbb_event_odds",
}
MAPS = range(SEASON - 5, SEASON + 1)  # shot maps go back as far as a current player could
# Player-level NCAA files feed the shot and lineup models, which need less history.
RECENT = {k for k in FILES if k.startswith("ncaa_") or "crosswalk" in k}


def path(name: str, season: int) -> Path:
    return RAW / f"{name}_{season}.parquet"


def read(name: str, season: int, columns=None) -> pl.DataFrame:
    return pl.read_parquet(path(name, season), columns=columns)


def mark() -> None:
    """Call before saving new data, so a run that dies early is finished by the next one."""
    HOME.mkdir(parents=True, exist_ok=True)
    UNBUILT.touch()


def fetch(tag: str, filename: str, dest: Path, force=False) -> bool:
    """Download when missing or changed upstream. Returns True when bytes moved."""
    if dest.exists() and not force:
        return False
    etag_file = dest.with_suffix(".etag")
    headers = {}
    if dest.exists() and etag_file.exists():
        headers["If-None-Match"] = etag_file.read_text()
    with requests.get(f"{BASE}/{tag}/{filename}", headers=headers, stream=True, timeout=120) as r:
        if r.status_code == 304:
            return False
        r.raise_for_status()
        dest.parent.mkdir(parents=True, exist_ok=True)
        tmp = dest.with_suffix(".part")
        with tmp.open("wb") as f:
            shutil.copyfileobj(r.raw, f)
        pl.read_parquet_schema(tmp)  # refuse a truncated or non-parquet body
        same = dest.exists() and filecmp.cmp(tmp, dest, shallow=False)  # often re-uploaded unchanged
        if same:
            tmp.unlink()
        else:
            if dest.parent == RAW:
                mark()
            tmp.replace(dest)
        if etag := r.headers.get("ETag"):
            etag_file.write_text(etag)
    return not same


def spreads(season: int, force=False) -> None:
    """One closing spread per game; the event file is discarded."""
    dest = path("spreads", season)
    if dest.exists() and not force:
        return
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d) / "events.parquet"
        fetch(f"{ESPN}_pbp", f"play_by_play_{season}.parquet", tmp)
        pl.read_parquet(
            tmp, columns=["game_id", "home_team_spread", "game_spread_available"]
        ).group_by("game_id").first().write_parquet(dest.with_suffix(".part"))
        dest.with_suffix(".part").replace(dest)


def refresh() -> list[str]:
    """Current season always re-checked; finished seasons downloaded once."""
    changed = []
    for name, tag in FILES.items():
        if name in ("ncaa_mbb_shots", "mbb_player_crosswalk"):
            seasons = MAPS
        elif name == "event_odds":
            seasons = [SEASON]
        elif name in RECENT:
            seasons = range(SEASON - 2, SEASON + 1)
        elif name == "mbb_player_value":
            seasons = range(HISTORY[0] - 1, SEASON)  # only ever used as last season's value
        else:
            seasons = [*HISTORY, SEASON]
        for s in seasons:
            try:
                if fetch(tag, f"{name}_{s}.parquet", path(name, s), force=s == SEASON):
                    changed.append(f"{name}_{s}")
            except FAILURES as e:
                if not path(name, s).exists():
                    raise  # nothing older to fall back on
                print(f"{name}_{s} not refreshed, keeping the last copy: {e!r}", file=sys.stderr)
    for s in (2022, 2023, 2026, *([SEASON] if UNBUILT.exists() else [])):
        try:
            spreads(s, force=s == SEASON)
        except FAILURES as e:  # these only feed the comparison with Vegas
            print(f"spreads_{s} not refreshed: {e!r}", file=sys.stderr)
    return changed
