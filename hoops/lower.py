"""Divisions II and III: ratings, predictions, teams and players.

Only final scores exist for past seasons, so the rating is points for and against,
adjusted for opponent and home floor, in points per game. Settings were chosen on
2026 alone; 2027 is the test. Teams outside the NCAA share one rating. Games against
Division I are left out of the ratings, and exhibitions are left out altogether.
"""

from __future__ import annotations

import collections
import datetime as dt
import json
import zlib

import numpy as np
import polars as pl
from sklearn.linear_model import LinearRegression, LogisticRegression

from . import games, ncaa, players, rate, sources

S = sources.SEASON
PARAMS = {"prior": 3.0, "carry": 1.0, "halflife": 200.0, "tempo_prior": 4.0, "luck": 0.0}
MIN_GAMES = 15  # a full schedule in the feed; opponents from elsewhere show up a few times
CLASS = {"Freshman": "Fr.", "Sophomore": "So.", "Junior": "Jr.", "Senior": "Sr.", "Graduate Student": "Gr."}
CONF = {
    "cacc": "CACC", "ccaa": "CCAA", "ciaa": "CIAA", "conference-carolinas": "Conference Carolinas", "dii-independent": "Independent", "ecc": "East Coast",
    "g-mac": "Great Midwest", "gac": "Great American", "gliac": "GLIAC", "glvc": "Great Lakes Valley", "great-northwest": "Great Northwest", "gulf-south": "Gulf South",
    "lone-star": "Lone Star", "mec": "Mountain East", "mid-america-intercollegiate": "MIAA", "ne10": "Northeast-10", "nsic": "Northern Sun", "pacwest": "PacWest",
    "peach-belt": "Peach Belt", "psac": "PSAC", "rmac": "Rocky Mountain", "sac": "South Atlantic", "siac": "SIAC", "sunshine-state": "Sunshine State",
    "amcc": "Allegheny Mountain", "american-rivers": "American Rivers", "asc": "American Southwest", "atlantic-east": "Atlantic East", "c2c": "Coast to Coast",
    "cciw": "CCIW", "ccs": "Collegiate South", "centennial": "Centennial", "cne": "New England", "cunyac": "CUNYAC", "diii-independent": "Independent",
    "empire-8": "Empire 8", "great-northeast": "Great Northeast", "hcac": "Heartland", "landmark": "Landmark", "liberty-league": "Liberty League", "little-east": "Little East",
    "mac-commonwealth": "MAC Commonwealth", "mac-freedom": "MAC Freedom", "mascac": "MASCAC", "miac": "MIAC", "michigan-intercol. ath. assn.": "Michigan (MIAA)",
    "mwc": "Midwest", "nacc": "Northern Athletics", "ncac": "North Coast", "nescac": "NESCAC", "newmac": "NEWMAC", "njac": "NJAC", "north-atlantic": "North Atlantic",
    "nwc": "Northwest", "oac": "Ohio Athletic", "odac": "Old Dominion", "pac": "Presidents’", "saa": "Southern Athletic", "scac": "Southern Collegiate", "sciac": "SCIAC",
    "skyline": "Skyline", "sliac": "St. Louis (SLIAC)", "sunyac": "SUNYAC", "uaa": "University Athletic", "umac": "Upper Midwest", "united-east": "United East",
    "usa-south": "USA South", "wiac": "Wisconsin (WIAC)",
}


def team_id(slug: str) -> int:
    return ncaa.TEAM_BASE + zlib.crc32(slug.encode()) % ncaa.TEAM_BASE


def contests(db, season: int) -> pl.DataFrame:
    return pl.DataFrame(db.execute("SELECT id, div, both, date, epoch, timed, state, home, away, hs, as_, hconf, aconf, tv FROM contests WHERE season=? ORDER BY date, id", (season,)).fetchall(),
                        schema=["id", "div", "both", "date", "epoch", "timed", "state", "home", "away", "hs", "as_", "hconf", "aconf", "tv"], orient="row", infer_schema_length=None
                        ).with_columns(pl.col("date").str.to_date())


def members(c: pl.DataFrame) -> tuple[dict[str, int], dict[str, str]]:
    """Division and conference of every team with a full schedule and an NCAA conference."""
    seen, conf = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for d, both, h, a, hc, ac in c.select("div", "both", "home", "away", "hconf", "aconf").iter_rows():
        for t, k in ((h, hc), (a, ac)):
            seen[t][0 if both else d] += 1; conf[t][k] += 1
    div = {}
    for t, n in seen.items():
        if sum(n.values()) >= MIN_GAMES and conf[t].most_common(1)[0][0]:
            div[t] = max((2, 3), key=lambda d: n[d])
    return div, {t: conf[t].most_common(1)[0][0] for t in div}


def frame(c: pl.DataFrame) -> pl.DataFrame:
    """The columns the rating solver needs. Counting each game as 100 trips keeps everything in points per game."""
    hs, as_ = pl.col("hs").cast(pl.Float64), pl.col("as_").cast(pl.Float64)
    return c.select("id", "date", "home", "away", hs=hs, as_=as_, home_adj=hs, away_adj=as_, poss=pl.lit(100.0), pace=pl.lit(70.0), neutral=pl.lit(False),
                    usable=((pl.col("state") == "F") & (hs + as_ > 40)).fill_null(False), margin=hs - as_, total=hs + as_)


def walk(season: int, c: pl.DataFrame, div: dict[str, int], prior, p=PARAMS):
    """Every game priced from results before that morning, and the ratings after the last one."""
    g = frame(c); out = []
    by_day = {k[0]: v for k, v in g.group_by("date")}
    for d, index, off, dfn, tempo, edge, base, bt in games.ratings_by_day(season, prior, p, g, sorted(div)):
        for i, h, a, m, q, ok in by_day.get(d, g.head(0)).select("id", "home", "away", "margin", "total", "usable").iter_rows():
            x, y = index.get(h, 0), index.get(a, 0)
            out.append((i, h, a, off[x] + dfn[y] - off[y] - dfn[x] + 2 * edge, 2 * base + off[x] + dfn[y] + off[y] + dfn[x], m, q, ok and x > 0 and y > 0, x > 0 and y > 0, div.get(h, 0)))
    teams = {t: (off[i], dfn[i], 0.0) for t, i in index.items()} | {games.NON_D1: (off[0], dfn[0], 0.0)}
    return (pl.DataFrame(out, schema=["id", "home", "away", "r_margin", "r_total", "margin", "total", "done", "known", "div"], orient="row", infer_schema_length=None),
            {"base": base, "edge": edge, "tempo": bt, "teams": teams})


START = {"base": 75.0, "edge": 1.5, "tempo": 70.0, "teams": {games.NON_D1: (-6.0, 6.0, 0.0)}}


def seasons(db, d1: set[str], p=PARAMS):
    """Ratings carried from season to season. Yields (season, contests, division, conference, priced games, ratings)."""
    prior = START
    for y in (S - 2, S - 1, S):
        c = contests(db, y); div, conf = members(c)
        rated = c.filter(~pl.col("home").is_in(list(d1)) & ~pl.col("away").is_in(list(d1)))
        priced, prior = walk(y, rated, div, prior, p)
        yield y, c, div, conf, priced, prior


class Model:
    """Straight-line correction of the ratings, and margin to win chance, learned on one season."""

    def fit(self, t: pl.DataFrame):
        t = t.filter("done"); r, m = t["r_margin"].to_numpy(), t["margin"].to_numpy()
        self.m = LinearRegression().fit(r[:, None], m)
        self.t = LinearRegression().fit(t["r_total"].to_numpy()[:, None], t["total"].to_numpy())
        guess = self.m.predict(r[:, None])
        self.p = LogisticRegression(alpha=1e-6).fit(guess[:, None], m > 0)
        self.half80 = float(np.quantile(np.abs(m - guess), .8))
        return self

    def predict(self, t: pl.DataFrame):
        m = self.m.predict(t["r_margin"].to_numpy()[:, None])
        return m, self.t.predict(t["r_total"].to_numpy()[:, None]), self.p.predict_proba(m[:, None])[:, 1]


def board(model: Model, t: pl.DataFrame) -> dict:
    t = t.filter("done")
    m, q, p = model.predict(t)
    return games.score(m, q, p, t) | {"home_accuracy": float((t["margin"] > 0).mean())}


def _d1_names() -> dict[str, int]:
    x = sources.read("mbb_team_crosswalk", S)
    return {n: int(i) for i, a, b in x.select("espn_team_id", "ncaa_team", "espn_location").iter_rows() for n in (a, b) if n}


def link(c: pl.DataFrame, names: dict[str, str], div: dict[str, int], espn_games, d1: dict[str, int]):
    """Match the feed's games against Division I to ESPN's copy of the same game.

    A Division I team plays once a day, so its date settles which game it is. That also
    tells us which ESPN id belongs to the lower-division school.
    """
    by = {}
    for gid, date, home, away in espn_games:
        for me, opp in ((home, away), (away, home)):
            by[(me, date)] = (gid, opp)
    same, vote = {}, collections.defaultdict(collections.Counter)
    for i, date, h, a in c.select("id", "date", "home", "away").iter_rows():
        for big, small in ((h, a), (a, h)):
            e = d1.get(names.get(big))
            if e is None or big in div or small in d1:
                continue
            for k in (0, 1, -1):
                hit = by.get((e, (date + dt.timedelta(k)).isoformat()))
                if hit and hit[1] not in d1.values():
                    same[i] = hit[0]; vote[hit[1]][small] += 1
                    break
    return same, {e: v.most_common(1)[0][0] for e, v in vote.items()}


def build(espn_games: list, espn_teams: list, old: dict, stamp: str, stat_model, log=print) -> dict:
    db = ncaa.connect()
    try:
        return _build(db, espn_games, espn_teams, old, stamp, stat_model, log)
    finally:
        db.close()


def _build(db, espn_games, espn_teams, old, stamp, stat_model, log):
    info = {s: (n, a or n, m, c) for s, n, a, m, c in db.execute("SELECT slug, name, abbr, mascot, color FROM teams")}
    names = {s: v[0] for s, v in info.items()}
    d1 = _d1_names(); d1_slugs = {s for s, n in names.items() if n in d1}
    run = list(seasons(db, d1_slugs))
    _, _, _, _, last, _ = run[1]
    _, c, div, conf, now, ratings = run[2]
    d1_slugs -= set(div)
    model = Model().fit(last)
    boards = {d: {"2026": board(model, last.filter(pl.col("div") == d)), "2027": board(model, now.filter(pl.col("div") == d))} for d in (2, 3)}
    for d in (2, 3):
        b = boards[d]["2027"]; log(f"  D{d}: {sum(v == d for v in div.values())} teams, off by {b['margin_mae']:.2f} on {b['games']} games, {b['accuracy']:.1%} of winners")

    same, espn_slug = link(c, names, div, [(r[0], r[1], r[4], r[5]) for r in espn_games], d1)
    ids = {s: team_id(s) for s in names}
    if len(set(ids.values())) != len(ids):
        raise ValueError("two NCAA schools share an id")
    swap = {e: ids[s] for e, s in espn_slug.items() if s in div}
    rows = [(*r[:4], swap.get(r[4], r[4]), swap.get(r[5], r[5]), *r[6:]) for r in espn_games]

    # ---- games ----
    m, q, p = model.predict(now)
    guess = {i: x for i, k, *x in zip(now["id"], now["known"], m, q, p) if k}
    today, rec, game_id, kept = dt.date.today(), collections.defaultdict(lambda: [0, 0, 0, 0]), {}, []
    for i, date, epoch, timed, state, h, a, hs, as_, hc, ac, tv in c.select("id", "date", "epoch", "timed", "state", "home", "away", "hs", "as_", "hconf", "aconf", "tv").iter_rows():
        big = h in d1_slugs or a in d1_slugs
        if h not in div and a not in div or (big and i not in same):
            continue  # nobody we cover, or an exhibition against Division I
        final = state == "F" and (hs or 0) + (as_ or 0) > 40
        if state not in ("F", "P", "I") or (not final and (today - date).days > 2):
            continue  # called off
        same_conf = bool(hc) and hc == ac
        if final:
            for t, won in ((h, hs > as_), (a, as_ > hs)):
                r = rec[t]; r[0 if won else 1] += 1
                if same_conf:
                    r[2 if won else 3] += 1
        game_id[i] = same.get(i, ncaa.GAME_BASE + i)
        if big:
            continue
        gid = game_id[i]
        tip = dt.datetime.fromtimestamp(epoch, dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ") if timed and epoch else f"{date + dt.timedelta(1)}T04:59Z"
        pred, live, made, prev = guess.get(i, (None,) * 3), 0, stamp, old.get(gid)
        if not final and tip > stamp:
            live = 1
        elif prev and prev[4]:  # it was predicted before tip: keep that exact number
            pred, live, made = tuple(prev[1:4]), 1, prev[5]
        kept.append((gid, date.isoformat(), tip, int(not timed), ids[h], ids[a], 0, int(same_conf), int(final), hs if final else None, as_ if final else None,
                     *pred, live, made, *(None,) * 7, tv or None, None, None))

    # ---- players ----
    box, who = _players(db, ids, div, game_id, c)
    total = _team_box(db, c, div)
    team_rows, player_rows, meta = [], [], {}
    of_id = {ids[s]: s for s in div}
    kept_teams = {t for r in kept for t in (r[4], r[5])}
    for s, t in ids.items():
        if s not in div and t in kept_teams:  # an opponent from outside the NCAA
            n, ab, mas, col = info[s]
            team_rows.append((t, n, ab, mas, col, None, None, 0, s, *(rec[s] if s in rec else (0,) * 4), None, None, None))
    for d in (2, 3):
        mine = sorted(s for s, v in div.items() if v == d)
        off = np.array([ratings["teams"][s][0] for s in mine]); dfn = np.array([ratings["teams"][s][1] for s in mine])
        off, dfn, base = off - off.mean(), dfn - dfn.mean(), ratings["base"] + (off.mean() + dfn.mean())
        em = off - dfn; place = np.argsort(np.argsort(-em)) + 1
        strength = dict(zip(mine, em))
        ff = rate.four_factors(total, mine)
        trips = {}
        for h, a, n in total.filter("usable").select("home", "away", "poss").iter_rows():
            for s in (h, a):
                trips.setdefault(s, []).append(n)
        pace = float(np.mean([np.mean(v) for s, v in trips.items() if div.get(s) == d]))
        for k, s in enumerate(mine):
            n, ab, mas, col = info[s]; v = trips.get(s, [])
            data = {"off": round(float(off[k]), 2), "def": round(float(dfn[k]), 2), "tempo": round((sum(v) + 4 * pace) / (len(v) + 4) - pace, 2), "ff": ff.get(s), "of": len(mine), "allow": None}
            team_rows.append((ids[s], n, ab, mas, col, None, CONF.get(conf[s], conf[s]), d, s, *rec[s], int(place[k]), float(em[k]), json.dumps(data, separators=(",", ":"))))
        b = box.filter(pl.col("div") == d).drop("div")
        a = {r["player"]: r for r in b.group_by("player").agg(pl.len().alias("g"), pl.col("starter").sum().alias("gs"), pl.col("team").last(), *[pl.col(k).sum() for k in players.COLS]).iter_rows(named=True)}
        regular = [p for p, r in a.items() if r["g"] >= 4 and r["min"] / r["g"] >= 12]
        skill = rate.skills(a, regular)
        make = {p: _production(r) for p, r in a.items()}
        mates = collections.defaultdict(lambda: [0.0, 0.0])
        for p, r in a.items():
            mates[r["team"]][0] += make[p] * r["min"]; mates[r["team"]][1] += r["min"]
        lift = [strength[of_id[a[p]["team"]]] / 5 + 0.4 * (make[p] - mates[a[p]["team"]][0] / mates[a[p]["team"]][1]) for p in regular]
        ovr = dict(zip(regular, rate.overall([make[p] for p in regular], lift)))
        empty = b.head(0)
        proj, report = players.project(stat_model, b, empty), players.check(stat_model, b, empty)
        for p, r in a.items():
            n, pos, cls, num = who[p]; g = r["g"]
            data = {"imp": None, "val": 0, "proj": proj.get(p), "gs": r["gs"], "pg": {k: round(r[k] / g, 1) for k in ("reb", "ast", "stl", "blk", "tov")},
                    "sh": [int(r[k]) for k in ("fgm", "fga", "tpm", "tpa", "ftm", "fta")], "skill": skill.get(p), "shots": None, "fit": None}
            player_rows.append((p, r["team"], n, pos, cls, None, num, g, r["min"] / g, r["pts"] / g, ovr.get(p), json.dumps(data, separators=(",", ":"))))
        meta[d] = {"league": {"base": float(base), "edge": ratings["edge"], "tempo": pace}, "half80": model.half80, "scoreboard": boards[d], "players": report}
    order = ["min", "pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "tpm", "tpa", "ftm", "fta"]
    lines = [(p, g, t, s, *(int(round(x)) for x in v)) for p, g, t, s, *v in box.select("player", "game", "team", "starter", *order).iter_rows()]
    return {"teams": [r for r in espn_teams if r[0] not in swap] + team_rows, "games": rows + kept, "players": player_rows, "player_games": lines, "meta": meta}


def _production(r) -> float:
    """Box-score value per 40 minutes, with short stints pulled toward an ordinary reserve."""
    v = (r["pts"] + .7 * r["reb"] + r["ast"] + 1.5 * r["stl"] + 1.2 * r["blk"] - 1.2 * r["tov"] - .6 * r["fga"] - .3 * r["fta"])
    return (v * 40 + 12 * 100) / (r["min"] + 100)


def _players(db, ids, div, game_id, c):
    """Box lines in the same shape as Division I, and who each player is."""
    stats = list(players.COLS)
    raw = db.execute(f"SELECT l.contest, l.team, l.name, l.num, l.pos, l.cls, l.starter, {', '.join('l.' + k for k in stats)} FROM lines l JOIN contests c ON c.id=l.contest WHERE c.season=? ORDER BY c.date, c.id", (S,)).fetchall()
    date = dict(c.select("id", "date").iter_rows())
    first = collections.defaultdict(set)  # "J. Smith" is the only J... Smith on the team
    for r in raw:
        k = ncaa.player_key(r[2]).split(" ")
        if len(k[0]) > 1:
            first[(r[1], k[0][0], k[-1])].add(" ".join(k))
    seen, who, votes = {}, {}, collections.defaultdict(lambda: (collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter()))
    for r in raw:
        cid, t = r[0], r[1]
        if t not in div or cid not in game_id or not any(r[7:]):
            continue
        k = ncaa.player_key(r[2]); w = k.split(" ")
        full = first.get((t, w[0][:1], w[-1]), ())
        if len(w[0]) == 1 and len(full) == 1:
            k = next(iter(full))
        if not k:
            continue
        p = ncaa.player_id(ids[t], k)
        seen[(p, cid)] = (p, game_id[cid], ids[t], date[cid], r[6], *r[7:], div[t])
        for box, v in zip(votes[p], (r[2], r[4], r[5], r[3])):
            if v and v != "*":
                box[v] += 1
    top = lambda b: b.most_common(1)[0][0] if b else None
    for p, (n, pos, cls, num) in votes.items():
        who[p] = (max(n, key=lambda x: (n[x], len(x))), (top(pos) or "")[:1], CLASS.get(top(cls), top(cls)), top(num))
    box = pl.DataFrame(list(seen.values()), schema=["player", "game", "team", "date", "starter", *stats, "div"], orient="row", infer_schema_length=None)
    box = box.with_columns(pl.col("starter").cast(pl.Int64), *[pl.col(k).cast(pl.Float64) for k in stats]).filter(pl.col("min") > 0)
    return box.sort("player", "date", "game"), who


def _team_box(db, c, div) -> pl.DataFrame:
    """Team totals added up from player lines, for the style-of-play ranks."""
    want = {"field_goals_attempted": "fga", "field_goals_made": "fgm", "three_point_field_goals_made": "tpm", "three_point_field_goals_attempted": "tpa",
            "free_throws_attempted": "fta", "free_throws_made": "ftm", "offensive_rebounds": "orb", "defensive_rebounds": "reb-orb", "turnovers": "tov"}
    t = pl.DataFrame(db.execute(f"SELECT contest, team, count(*), {', '.join(f'total({v})' for v in want.values())} FROM lines GROUP BY 1, 2").fetchall(),
                     schema=["id", "team", "n", *want], orient="row", infer_schema_length=None).filter(pl.col("n") >= 5).drop("n")
    g = c.filter(pl.col("state") == "F").select("id", "home", "away")
    for s in ("home", "away"):
        g = g.join(t.rename({k: f"{s}_{k}" for k in want}), left_on=["id", s], right_on=["id", "team"])
    trips = lambda s: pl.col(f"{s}_field_goals_attempted") + .475 * pl.col(f"{s}_free_throws_attempted") - pl.col(f"{s}_offensive_rebounds") + pl.col(f"{s}_turnovers")
    return g.with_columns(poss=(trips("home") + trips("away")) / 2).with_columns(usable=pl.col("poss").is_between(35, 130))
