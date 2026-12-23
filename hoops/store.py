"""Build the one small SQLite file the apps read.

Kept: teams, games, players, player-game box lines, and the units worth talking
about. Not kept: play-by-play, individual shots, lineup stints, odds history.
"""

from __future__ import annotations

import datetime as dt
import json
import math
import sqlite3
import time

import numpy as np
import polars as pl

from . import games, lineups, market, players, shots, sources

DB = sources.ROOT / "data/hoops.sqlite3"
S = sources.SEASON
I64 = pl.Int64
# Lineup projections ran hotter than results this season (see the lineup report),
# so displayed sizes are pulled in. Rankings are unaffected.
LINEUP_SCALE = 0.6

SCHEMA = """
CREATE TABLE meta(key TEXT PRIMARY KEY, json TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE teams(id INTEGER PRIMARY KEY, name TEXT NOT NULL, abbr TEXT, mascot TEXT, color TEXT, alt TEXT, conf TEXT, d1 INTEGER NOT NULL,
  w INTEGER, l INTEGER, cw INTEGER, cl INTEGER, rank INTEGER, em REAL, data TEXT);
CREATE TABLE games(id INTEGER PRIMARY KEY, date TEXT NOT NULL, tip TEXT, tbd INTEGER, home INTEGER NOT NULL, away INTEGER NOT NULL, neutral INTEGER, conf INTEGER,
  final INTEGER, hs INTEGER, as_ INTEGER, model REAL, total REAL, win REAL, live INTEGER, made_at TEXT, market REAL, market_open REAL, total_line REAL, market_win REAL,
  ml_home INTEGER, ml_away INTEGER, odds_date TEXT, tv TEXT, venue TEXT, note TEXT);
CREATE INDEX games_date ON games(date);
CREATE INDEX games_home ON games(home, date);
CREATE INDEX games_away ON games(away, date);
CREATE TABLE players(id INTEGER PRIMARY KEY, team INTEGER NOT NULL, name TEXT NOT NULL, pos TEXT, cls TEXT, ht TEXT, jersey TEXT, g INTEGER, mpg REAL, ppg REAL, ovr INTEGER, data TEXT);
CREATE INDEX players_team ON players(team, mpg DESC);
CREATE INDEX players_ovr ON players(ovr DESC);
CREATE TABLE player_games(player INTEGER, game INTEGER, team INTEGER, starter INTEGER, min INTEGER, pts INTEGER, reb INTEGER, ast INTEGER, stl INTEGER, blk INTEGER, tov INTEGER,
  fgm INTEGER, fga INTEGER, tpm INTEGER, tpa INTEGER, ftm INTEGER, fta INTEGER, PRIMARY KEY(player, game)) WITHOUT ROWID;
CREATE INDEX pg_game ON player_games(game);
CREATE TABLE units(team INTEGER, kind TEXT, n INTEGER, p TEXT, proj REAL, net REAL, poss INTEGER, PRIMARY KEY(team, kind, n)) WITHOUT ROWID;
"""


def _pct(x, exact=False):
    """Percentile 0-99 among the values given."""
    x = np.asarray(x, float)
    p = np.argsort(np.argsort(x)) / max(len(x) - 1, 1) * 99
    return p if exact else p.round().astype(int)


def _clean(v):
    if isinstance(v, (np.floating, float)):
        if not math.isfinite(v):
            return None
        return round(float(v), 4)
    if isinstance(v, np.integer):
        return int(v)
    if isinstance(v, (dt.date, dt.datetime)):
        return v.isoformat()
    return v


def _insert(db, table, rows):
    rows = [tuple(_clean(v) for v in r) for r in rows]
    if rows:
        db.executemany(f"INSERT INTO {table} VALUES ({','.join('?' * len(rows[0]))})", rows)


def _previous() -> dict[int, tuple]:
    """Predictions already on file, so a pick made before tip is never rewritten."""
    if not DB.exists():
        return {}
    db = sqlite3.connect(DB)
    try:
        return {r[0]: r[1:] for r in db.execute("SELECT id, tip, model, total, win, live, made_at FROM games WHERE model IS NOT NULL")}
    finally:
        db.close()


def build(log=print) -> dict:
    t0, now = time.time(), dt.datetime.now(dt.timezone.utc)
    stamp = now.strftime("%Y-%m-%dT%H:%MZ")

    log("games: walk-forward ratings")
    table, latest = games.features(range(sources.HISTORY[0], S + 1))
    ok = pl.col("usable") & pl.col("both_d1") & (pl.col("season") >= 2020)
    prob = market.spread_to_prob()
    to_prob = lambda v: prob.predict_proba(np.asarray(v, float)[:, None])[:, 1]
    boards, frames = {}, {}
    for y in (S - 1, S):
        model = games.GameModel().fit(table.filter(ok & (pl.col("season") < y)))
        g = table.filter(pl.col("season") == y)
        m, q, p = model.predict(g)
        g = g.with_columns(model=pl.Series(m), total_=pl.Series(q), win=pl.Series(p)).join(market.closing(y), on="id", how="left")
        frames[y] = g
        done = g.filter(pl.col("usable") & pl.col("both_d1"))
        with_line = done.drop_nulls("market")
        boards[y] = {"all": games.score(*(done[c].to_numpy() for c in ("model", "total_", "win")), done),
                     "vs": market.compare(with_line.with_columns(market_win=pl.Series(to_prob(with_line["market"]))))}
    ratings = latest[S]
    log(f"  2026 error {boards[S-1]['vs']['model_mae']:.2f} vs market {boards[S-1]['vs']['market_mae']:.2f}  ({time.time()-t0:.0f}s)")

    log("next-shot model"); shot = shots.train(lambda *_: None)
    log("lineup model"); line = lineups.train(lambda *_: None)
    line["skill"] = line["skill"] * LINEUP_SCALE
    line["effects"] = {p: v * LINEUP_SCALE for p, v in line["effects"].items()}
    log("player projections"); proj = players.train()
    log(f"  models ready ({time.time()-t0:.0f}s)")

    # ---- games ----
    sched = sources.read("mbb_schedule", S).with_columns(pl.col("game_id").cast(I64).alias("id")).unique("id")
    info = {r["id"]: r for r in sched.select("id", "start_date", "time_valid", "broadcast", "venue_full_name", "notes_headline", "status_type_name",
            "home_conference_id", "conference_competition").iter_rows(named=True)}
    odds = {r["id"]: r for r in market.live().iter_rows(named=True)}
    old, rows, results = _previous(), [], []
    both = {}
    for r in frames[S].iter_rows(named=True):
        x, o = info[r["id"]], odds.get(r["id"], {})
        if x["status_type_name"] in ("STATUS_CANCELED", "STATUS_POSTPONED"):
            continue
        tip = x["start_date"]
        hs, as_ = (None, None)
        if r["final"]:
            hs, as_ = int((r["total"] + r["margin"]) / 2), int((r["total"] - r["margin"]) / 2)
        pred = (r["model"], r["total_"], r["win"]) if r["both_d1"] else (None,) * 3
        live, made = 0, stamp
        started = tip <= stamp
        prev = old.get(r["id"])
        if not started:
            live = 1
        elif prev and prev[4]:  # it was predicted before tip: keep that exact number
            pred, live, made = tuple(prev[1:4]), 1, prev[5]
        mk = o.get("line") if o.get("line") is not None else r["market"]
        mw = None
        if o.get("ml_home") is not None and o.get("ml_away") is not None:
            mw = float(market.implied(o["ml_home"], o["ml_away"]))
        elif mk is not None:
            mw = float(to_prob([mk])[0])
        both[r["id"]] = (r["home"], r["away"], hs, as_, r["conf"], r["date"], pred, mk, mw, live, r["both_d1"])
        rows.append((r["id"], r["date"], tip, int(not x["time_valid"]), r["home"], r["away"], int(r["venue"] == 0), int(r["conf"]), int(r["final"]), hs, as_,
                     *pred, live, made, mk, o.get("line_open"), o.get("total_line"), mw, o.get("ml_home"), o.get("ml_away"),
                     o.get("odds_date"), x["broadcast"] or None, x["venue_full_name"], x["notes_headline"]))

    # ---- teams ----
    side = lambda s: sched.select(pl.col(f"{s}_id").cast(I64).alias("id"), name=f"{s}_location", abbr=f"{s}_abbreviation", mascot=f"{s}_name",
                                  color=f"{s}_color", alt=f"{s}_alternate_color")
    names = pl.concat([side("home"), side("away")]).filter(pl.col("id") > 0).unique("id")
    cw = sources.read("mbb_team_crosswalk", S)
    conf = {int(a): (c or b) for a, b, c in cw.select("espn_team_id", "bart_conf", "espn_conference").iter_rows()}
    rec = {}
    for gid, (h, a, hs, as_, c, *_rest) in both.items():
        if hs is None:
            continue
        for t, won in ((h, hs > as_), (a, as_ > hs)):
            q = rec.setdefault(t, [0, 0, 0, 0]); q[0 if won else 1] += 1
            if c:
                q[2 if won else 3] += 1
    idx = [t for t in ratings["teams"] if t]
    em = {t: ratings["teams"][t][0] - ratings["teams"][t][1] for t in idx}
    rank = {t: i + 1 for i, t in enumerate(sorted(idx, key=lambda t: -em[t]))}
    ff = _four_factors(games.load(S))
    allowed = shots.team_allowed(shot)
    team_rows = []
    for r in names.iter_rows(named=True):
        t = r["id"]; w = rec.get(t, [0, 0, 0, 0]); d1 = t in em
        data = None
        if d1:
            o, d, q = ratings["teams"][t]
            data = json.dumps({"off": round(o, 2), "def": round(d, 2), "tempo": round(q, 2), "ff": ff.get(t), "allow": allowed.get(t)}, separators=(",", ":"))
        team_rows.append((t, r["name"], r["abbr"], r["mascot"], r["color"], r["alt"], conf.get(t), int(d1), *w, rank.get(t), em.get(t), data))

    # ---- players ----
    b = proj["box"].filter(pl.col("team").is_in(idx))
    team_of = dict(b.sort("date").group_by("player").last().select("player", "team").iter_rows())
    names_ = {int(p): (n, pos, j) for p, n, pos, j in sources.read("player_box", S).select("athlete_id", "athlete_display_name", "athlete_position_abbreviation", "athlete_jersey").drop_nulls("athlete_id").iter_rows()}
    ncaa = shots.espn_ids(S)
    bio = {ncaa[int(i)]: (c, h, p) for i, c, h, p in sources.read("ncaa_mbb_team_rosters", S, ["player_id", "class", "height", "position"]).iter_rows() if i and int(i) in ncaa}
    prof = {ncaa[p]: v for p, v in shots.player_profiles(shot).items() if p in ncaa}
    agg = b.group_by("player").agg(pl.len().alias("g"), pl.col("starter").sum().alias("gs"), *[pl.col(k).sum() for k in players.COLS])
    value = lineups.player_value(line)
    a = {r["player"]: r for r in agg.iter_rows(named=True)}
    # Impact: the team's strength split five ways, plus how the player compares with teammates.
    mins, avg = {}, {}
    for p, r in a.items():
        mins.setdefault(team_of[p], []).append((r["min"], value.get(p, 0)))
    for t, v in mins.items():
        avg[t] = sum(m * x for m, x in v) / sum(m for m, _ in v)
    impact = {p: em[team_of[p]] / 5 + value.get(p, 0) - avg[team_of[p]] for p in a}
    regular = [p for p, r in a.items() if r["g"] >= 4 and r["min"] / r["g"] >= 12]
    skill = _skills(a, regular)
    # Rating: half what the player produces, half how strong their minutes make the team.
    # Impact alone would rate every reserve on a great team above most stars.
    blend = _pct([value.get(p, 0) for p in regular], True) + _pct([impact[p] for p in regular], True)
    ovr = dict(zip(regular, (60 + 39 * (_pct(blend, True) / 99) ** 3).round().astype(int)))
    player_rows = []
    for p, r in a.items():
        n, g = names_[p], r["g"]
        c = bio.get(p, (None, None, None))
        data = {"imp": round(impact[p], 2), "val": round(value.get(p, 0), 3), "proj": proj["projection"].get(p), "gs": r["gs"],
                "pg": {k: round(r[k] / g, 1) for k in ("reb", "ast", "stl", "blk", "tov")},
                "sh": [r[k] and int(r[k]) for k in ("fgm", "fga", "tpm", "tpa", "ftm", "fta")],
                "skill": skill.get(p), "shots": prof.get(p),
                "fit": [round(float(x), 5) for x in line["profiles"][p][[2, 4, 5, 7, 8, 9]]] if p in line["profiles"] else None}
        player_rows.append((p, team_of[p], n[0], c[2] or n[1], c[0], c[1], n[2], g, r["min"] / g, r["pts"] / g, ovr.get(p), json.dumps(data, separators=(",", ":"))))
    order = ["min", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "tpm", "tpa", "ftm", "fta"]
    pg_rows = [(p, g, t, s, *map(int, v)) for p, g, t, s, *v in b.select("player", "game", "team", "starter", *order).iter_rows()]

    unit_rows, centre = _units(line, b, idx, {r[0]: (r[3] or "G")[0] for r in player_rows})
    meta = {
        "season": S, "updated": stamp, "scores_through": str(max(d for *_x, d, _p, _m, _w, _l, _b in
                    [(v[0], v[5], v[6], v[7], v[8], v[9], v[10]) for v in both.values() if v[2] is not None])),
        "league": {"base": ratings["base"], "edge": ratings["edge"], "tempo": ratings["tempo"]},
        "game_model": {"half80": model.half80, "total_half80": model.total_half80, "sd": model.sd},
        "scoreboard": {str(y): v for y, v in boards.items()},
        "weekly": _weekly(frames[S], to_prob),
        "shots": {**shot["report"], "spots": shots.SPOTS, "points": shots.POINTS.tolist(), "context": shots.CONTEXT,
                  "coef": shot["coef"].round(4).tolist(), "intercept": shot["intercept"].round(4).tolist()},
        "lineups": {**line["report"], "scale": LINEUP_SCALE, "fit": lineups.FIT, "fit_coef": line["skill"][len(lineups.SKILLS):].round(4).tolist()},
        "centre": centre, "players": proj["report"],
        "previous_model": {"season": 2026, "margin_mae": 10.39, "accuracy": 0.672},
    }
    log("writing")
    _write({"teams": team_rows, "games": rows, "players": player_rows, "player_games": pg_rows, "units": unit_rows,
            "meta": [(k, json.dumps(v, separators=(",", ":"), default=_clean)) for k, v in meta.items()]})
    counts = {"teams": len(team_rows), "games": len(rows), "players": len(player_rows), "player_games": len(pg_rows), "units": len(unit_rows)}
    log(f"done in {time.time()-t0:.0f}s: {counts}, {DB.stat().st_size/1e6:.1f} MB")
    return {"counts": counts, "meta": meta}


def _write(tables):
    """Write beside the live file, verify, then swap, so readers never see half a build."""
    tmp = DB.with_suffix(".tmp"); tmp.unlink(missing_ok=True)
    DB.parent.mkdir(exist_ok=True)
    db = sqlite3.connect(tmp)
    db.executescript(SCHEMA)
    for name, rows in tables.items():
        _insert(db, name, rows)
    db.commit()
    bad = db.execute("SELECT count(*) FROM games WHERE model IS NOT NULL AND (abs(model) > 80 OR win NOT BETWEEN 0 AND 1)").fetchone()[0]
    if bad or not db.execute("SELECT count(*) FROM games WHERE final=1").fetchone()[0]:
        raise ValueError(f"refusing to publish: {bad} impossible predictions")
    db.execute("ANALYZE"); db.commit(); db.execute("VACUUM"); db.close()
    tmp.replace(DB)


def _four_factors(g):
    """Offense and defense: shooting, turnovers, offensive boards, free throws, threes. Value and national rank."""
    u = g.filter("usable"); parts = []
    for me, op in (("home", "away"), ("away", "home")):
        c = lambda s, k: pl.col(f"{s}_{k}")
        parts.append(u.select(pl.col(me).alias("t"), "poss", *[c(s, k).alias(f"{tag}{k}") for s, tag in ((me, "o_"), (op, "d_")) for k in games.BOX]))
    a = pl.concat(parts).group_by("t").agg(pl.all().sum())
    out = {}
    for tag, opp in (("o_", "d_"), ("d_", "o_")):
        c = lambda k, z=tag: a[f"{z}{k}"].to_numpy()
        fga = c("field_goals_attempted")
        out[tag] = np.c_[100 * (c("field_goals_made") + .5 * c("three_point_field_goals_made")) / fga, 100 * c("turnovers") / a["poss"].to_numpy(),
                         100 * c("offensive_rebounds") / (c("offensive_rebounds") + c("defensive_rebounds", opp)), 100 * c("free_throws_attempted") / fga,
                         100 * c("three_point_field_goals_attempted") / fga]
    d1 = np.isin(a["t"].to_numpy(), games.d1_teams(S))
    good = {"o_": [1, -1, 1, 1, 1], "d_": [-1, 1, -1, -1, -1]}
    res = {}
    for tag, m in out.items():
        for j in range(5):
            v = np.where(d1, -good[tag][j] * m[:, j], np.inf)
            rk = np.argsort(np.argsort(v)) + 1
            for t, x, r, k in zip(a["t"], m[:, j], rk, d1):
                if k:
                    res.setdefault(t, {"o": [], "d": []})[tag[0]].append([round(float(x), 1), int(r)])
    return res


def _skills(a, regular):
    """Six 0-99 skills, percentiles among rotation players."""
    f = lambda k: np.array([a[p][k] for p in regular], float)
    m = f("min"); per = lambda x: x / m * 40
    use = f("fga") + .475 * f("fta")
    cols = {"Scoring": per(f("pts")) + 40 * (f("pts") / np.maximum(use, 1) / 2 - .5), "Shooting": (f("tpm") + 10) / (f("tpa") + 30) * np.sqrt(per(f("tpa")) + .5),
            "Finishing": (f("fgm") - f("tpm") + 15) / (f("fga") - f("tpa") + 30), "Passing": per(f("ast")) - .5 * per(f("tov")),
            "Rebounding": per(f("reb")), "Defense": per(f("stl")) * 1.5 + per(f("blk")) * 1.2}
    P = np.c_[[_pct(v) for v in cols.values()]].T
    return {p: r.tolist() for p, r in zip(regular, P)}


def _units(line, b, idx, pos):
    d = line["frame"]; rows, centres = [], {}
    seen = {}
    for t, ids, y, w in zip(d["team"], d["ids"], d["y"], d["w"]):
        if 0 in ids:
            continue
        q = seen.setdefault(int(t), {}).setdefault(tuple(int(i) for i in ids), [0, 0]); q[0] += y * w; q[1] += w
    k = len(lineups.SKILLS); value = lineups.player_value(line)
    last = dict(b.group_by("team").agg(pl.col("game").unique()).iter_rows())
    for t in idx:
        if t not in d["centre"] or t not in last:
            continue
        c = float(d["centre"][t] @ line["skill"]); centres[t] = round(c, 3)
        def rate(five):
            P = np.array([line["profiles"].get(p, line["profiles"][0]) for p in five])
            return sum(value.get(p, 0) for p in five) + float(lineups.fit_vector(P) @ line["skill"][k:]) - c
        used = sorted(seen.get(t, {}).items(), key=lambda z: -z[1][1])[:5]
        for n, (five, (s, w)) in enumerate(used):
            rows.append((t, "used", n, json.dumps(five), rate(five), s / w, round(w)))
        # rotation = most minutes over the team's last five games, so injured players drop out
        tb = b.filter(pl.col("team") == t)
        recent = tb.select("game", "date").unique().sort("date")["game"].to_list()[-5:]
        pool = tb.filter(pl.col("game").is_in(recent)).group_by("player").agg(pl.col("min").sum()).sort("min", descending=True)["player"].to_list()[:9]
        pool = [p for p in pool if p in line["profiles"]]
        for n, (v, five) in enumerate(lineups.best_fives(line, t, pool, pos)):
            s, w = seen.get(t, {}).get(tuple(sorted(five)), (0, 0))
            rows.append((t, "best", n, json.dumps(five), v, s / w if w else None, round(w)))
    return rows, centres


def _weekly(g, to_prob):
    g = g.filter(pl.col("usable") & pl.col("both_d1")).drop_nulls("market").with_columns(
        week=pl.col("date").dt.truncate("1w"), a=(pl.col("model") - pl.col("margin")).abs(), b=(pl.col("market") - pl.col("margin")).abs())
    return [[str(w), n, round(a, 2), round(b, 2)] for w, n, a, b in g.group_by("week").agg(pl.len(), pl.col("a").mean(), pl.col("b").mean()).filter(pl.col("len") >= 30).sort("week").iter_rows()]
