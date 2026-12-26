"""Which five should be on the floor?

Two stages, both linear so the app can rate any five a coach drags together:

1. Skills: how box-score profiles and fit (spacing, size, creators) move a unit's
   scoring margin relative to its own team. Learned on last season, where profiles
   come from before a cutoff and the lineups being explained come after it.
2. On-court evidence: a per-player ridge on what stage 1 leaves unexplained.

Everything is net points per 100 possessions versus an average look for that team,
adjusted for opponent. Stints are read to fit and discarded.
"""

from __future__ import annotations

import datetime as dt
import re
import unicodedata
from itertools import combinations

import numpy as np
import polars as pl
from scipy import sparse
from sklearn.linear_model import Ridge

from . import games, sources

SKILLS = ["scoring", "usage", "assists", "turnovers", "off_reb", "def_reb", "steals", "blocks", "threes", "three_pct", "ft_rate", "fouls", "minutes"]
FIT = ["shooters", "bigs", "creators", "no_big", "two_plus_creators"]
F = pl.Float64


def profiles(season: int, before: dt.date) -> dict[int, np.ndarray]:
    """Per-player skill vector from box scores before a date, shrunk to the mean."""
    f = lambda c: pl.col(c).cast(F, strict=False).fill_null(0)
    b = sources.read("player_box", season).filter(pl.col("game_date").cast(pl.Date) < before).select(
        pl.col("athlete_id").cast(pl.Int64).alias("p"), min=f("minutes"), pts=f("points"), fga=f("field_goals_attempted"),
        fta=f("free_throws_attempted"), tpa=f("three_point_field_goals_attempted"), tpm=f("three_point_field_goals_made"),
        ast=f("assists"), tov=f("turnovers"), orb=f("offensive_rebounds"), drb=f("defensive_rebounds"),
        stl=f("steals"), blk=f("blocks"), pf=f("fouls")).filter(pl.col("min") > 0)
    g = b.group_by("p").agg(pl.all().sum(), n=pl.len()).filter(pl.col("p").is_not_null())
    m = g["min"].to_numpy()
    use = g["fga"].to_numpy() + 0.475 * g["fta"].to_numpy() + g["tov"].to_numpy()
    per = lambda c: g[c].to_numpy() / (m + 1e-9) * 40
    shoot = g["fga"].to_numpy() + 0.475 * g["fta"].to_numpy()
    three = (g["tpm"].to_numpy() + 0.33 * 50) / (g["tpa"].to_numpy() + 50)
    X = np.c_[(g["pts"].to_numpy() - 1.06 * shoot) / m * 40, use / m * 40, per("ast"), per("tov"), per("orb"), per("drb"),
              per("stl"), per("blk"), per("tpa"), 100 * (three - 0.33), per("fta"), per("pf"), m / g["n"].to_numpy()]
    mean = np.average(X, axis=0, weights=m)
    w = (m / (m + 120))[:, None]
    X = mean + w * (X - mean)
    out = dict(zip(g["p"].to_list(), X)); out[0] = mean
    return out


def fit_vector(P: np.ndarray) -> np.ndarray:
    """P is 5 x skills. Counts a coach would recognise."""
    shooters = ((P[:, 8] >= 3.5) & (P[:, 9] >= 0)).sum()
    bigs = (P[:, 4] + P[:, 5] + 2 * P[:, 7] >= 11).sum()
    creators = (P[:, 2] >= 4).sum()
    return np.array([shooters, bigs, creators, bigs == 0, creators >= 2], float)


def _key(name: str) -> str:
    """Compare 'Bell Jr., Melvin' with 'MELVIN.BELL' on letters alone."""
    last, _, first = name.partition(", ")
    words = re.split(r"[^A-Z]+", unicodedata.normalize("NFKD", f"{first} {last}").encode("ascii", "ignore").decode().upper().replace("'", ""))
    return "".join(w for w in words if w not in {"JR", "SR", "II", "III", "IV"})


def stints(season: int) -> pl.DataFrame:
    """team, opp (ESPN ids), five athlete ids, possessions and points both ways."""
    x = sources.read("mbb_team_crosswalk", season, ["ncaa_team", "espn_team_id"]).drop_nulls()
    team = {a: int(b) for a, b in x.iter_rows()}
    c = sources.read("mbb_player_crosswalk", season, ["ncaa_player_id", "espn_athlete_id"]).drop_nulls()
    espn = {str(a): int(b) for a, b in c.iter_rows()}
    r = sources.read("ncaa_mbb_team_rosters", season, ["team", "player", "player_id"])
    who = {(t, _key(p)): espn.get(str(i), 0) for t, p, i in r.iter_rows()}
    l = sources.read("ncaa_mbb_lineups", season, ["date", "team", "opponent", "poss", "pts", "opp_poss", "opp_pts",
        "start_min", "start_diff", "contest_id", *[f"player_{i}" for i in range(1, 6)]]).fill_null(0)
    rows, seen = [], {}
    for d, t, o, poss, pts, op, opts, st, diff, cid, *five in l.iter_rows():
        if t not in team or (poss + op) == 0 or (st > 30 and abs(diff) > 20):  # drop garbage time
            continue
        ids = []
        for n in five:
            if (t, n) not in seen:
                seen[(t, n)] = who.get((t, _key(n)), 0)
            ids.append(seen[(t, n)])
        rows.append((dt.date.fromisoformat(d[:10]), team[t], team.get(o, 0), cid, *sorted(ids), poss, pts, op, opts))
    return pl.DataFrame(rows, orient="row", schema=["date", "team", "opp", "game", "p1", "p2", "p3", "p4", "p5", "poss", "pts", "opp_poss", "opp_pts"])


def _ratings(season: int, on: dt.date):
    """Team ratings known on a date (previous season supplies the prior)."""
    *_, last = games.ratings_by_day(season - 1, None)
    d, index, off, dfn, tempo, edge, base, bt = last
    prior = {"base": base, "edge": edge, "tempo": bt, "teams": {t: (off[i], dfn[i], tempo[i]) for t, i in index.items()} | {0: (off[0], dfn[0], tempo[0])}}
    for d, index, off, dfn, tempo, edge, base, bt in games.ratings_by_day(season, prior):
        if d >= on:
            break
    return index, off, dfn, base


def frame(s: pl.DataFrame, prof: dict, rate) -> dict:
    """Opponent-adjusted margin per 100 for each unit-game, and its features."""
    index, off, dfn, base = rate
    five = ["p1", "p2", "p3", "p4", "p5"]
    g = s.group_by(["team", "opp", "game", *five]).agg(pl.col("poss", "pts", "opp_poss", "opp_pts").sum(), pl.col("date").min()).sort("team", "opp", "game", *five)  # a fixed order, so ties never move between builds
    ids = g.select(five).to_numpy()
    known = np.array([[p in prof and p != 0 for p in row] for row in ids])
    ok = known.sum(1) >= 4
    g, ids = g.filter(pl.Series(ok)), ids[ok]
    i = np.array([index.get(t, 0) for t in g["team"]]); o = np.array([index.get(t, 0) for t in g["opp"]])
    po, pd = g["poss"].to_numpy(), g["opp_poss"].to_numpy()
    w = (po + pd) / 2
    mine = g["pts"].to_numpy() - po * (base + off[i] + dfn[o]) / 100
    theirs = g["opp_pts"].to_numpy() - pd * (base + off[o] + dfn[i]) / 100
    y = 100 * (mine - theirs) / np.maximum(w, .5)
    P = np.array([[prof.get(p, prof[0]) for p in row] for row in ids])
    X = np.hstack([P.sum(1), np.array([fit_vector(q) for q in P])])
    # relative to the team's own possession-weighted average look
    team = g["team"].to_numpy()
    centre = {}
    for t in np.unique(team):
        k = team == t
        centre[t] = np.average(X[k], axis=0, weights=w[k])
        X[k] -= centre[t]
        y[k] -= np.average(y[k], weights=w[k])
    return {"g": g, "ids": ids, "X": X, "y": y, "w": w, "team": team, "centre": centre}


def _players(ids, columns):
    r = np.repeat(np.arange(len(ids)), 5); c = np.array([columns.get(p, -1) for p in ids.ravel()])
    k = c >= 0
    return sparse.csr_matrix((np.ones(k.sum()), (r[k], c[k])), shape=(len(ids), len(columns)))


def stage2(d, skill, lam):
    cols = {p: j for j, p in enumerate(sorted({p for p in d["ids"].ravel() if p}))}
    Z = _players(d["ids"], cols)
    m = Ridge(alpha=lam, fit_intercept=False, solver="sparse_cg").fit(Z, d["y"] - d["X"] @ skill, sample_weight=d["w"])
    return dict(zip(cols, m.coef_))


def project(d, skill, effects):
    return d["X"] @ skill + np.array([sum(effects.get(p, 0) for p in row) for row in d["ids"]])


def evaluate(pred, d) -> dict:
    """Within each team, did units the model liked beat the units it did not?"""
    rng = np.random.default_rng(7); team, y, w = d["team"], d["y"], d["w"]
    num = []
    for t in np.unique(team):
        k = np.flatnonzero(team == t)
        order = k[np.argsort(pred[k])]
        cum = np.cumsum(w[order]) / w[order].sum()
        lo, hi = order[cum <= .5], order[cum > .5]
        if w[lo].sum() > 60 and w[hi].sum() > 60:
            num.append(np.average(y[hi], weights=w[hi]) - np.average(y[lo], weights=w[lo]))
    num = np.array(num)
    b = [rng.choice(num, len(num)).mean() for _ in range(1000)]
    p = pred - np.average(pred, weights=w)
    return {"teams": len(num), "gap": float(num.mean()), "gap_low": float(np.quantile(b, .05)), "gap_high": float(np.quantile(b, .95)),
            "teams_right": float((num > 0).mean()), "slope": float((w * p * y).sum() / (w * p * p).sum()) if (p ** 2).sum() else 0.0}


def train(log=print) -> dict:
    S = sources.SEASON
    old = stints(S - 1)
    cut, cut2 = dt.date(S - 1, 1, 8), dt.date(S - 1, 2, 5)
    prof, rate = profiles(S - 1, cut), _ratings(S - 1, cut)
    seen = frame(old.filter(pl.col("date") < cut), prof, rate)
    mid = frame(old.filter(pl.col("date").is_between(cut, cut2, closed="left")), prof, rate)
    late = frame(old.filter(pl.col("date") >= cut2), prof, rate)
    sd = np.sqrt(np.average(mid["X"] ** 2, axis=0, weights=mid["w"]))
    best = None
    for a in (3e4, 1e5, 3e5, 1e6):
        skill = Ridge(alpha=a, fit_intercept=False).fit(mid["X"] / sd, mid["y"], sample_weight=mid["w"]).coef_ / sd
        for lam in (300, 1000, 3000, 10000):
            p = project(late, skill, stage2(seen, skill, lam))
            slope = evaluate(p, late)["slope"]
            err = float(np.average((late["y"] - p) ** 2, weights=late["w"]))
            if best is None or err < best[0]:
                best = (err, a, lam, slope)
    _, a, lam, slope = best
    log(f"  lineup penalties: skill {a:g}, player {lam:g}, slope {slope:.2f}")
    after = frame(old.filter(pl.col("date") >= cut), prof, rate)
    sd = np.sqrt(np.average(after["X"] ** 2, axis=0, weights=after["w"]))
    skill = Ridge(alpha=a * 2, fit_intercept=False).fit(after["X"] / sd, after["y"], sample_weight=after["w"]).coef_ / sd

    # Untouched test: this season, fitted through Dec 4, scored on what came after.
    new = stints(S)
    tcut = dt.date(S - 1, 12, 5)
    tprof, trate = profiles(S, tcut), _ratings(S, tcut)
    past, fut = (frame(new.filter(c), tprof, trate) for c in (pl.col("date") < tcut, pl.col("date") >= tcut))
    eff = stage2(past, skill, lam)
    unit = {}
    for row, y, w in zip(past["ids"], past["y"], past["w"]):
        k = tuple(row); q = unit.setdefault(k, [0, 0]); q[0] += y * w; q[1] += w
    raw = np.array([unit[tuple(r)][0] / (unit[tuple(r)][1] + 50) if tuple(r) in unit else 0 for r in fut["ids"]])
    used = np.array([unit.get(tuple(r), [0, 0])[1] for r in fut["ids"]])
    report = {"cutoff": str(tcut), "test_possessions": float(fut["w"].sum()), "model": evaluate(project(fut, skill, eff), fut),
              "skills_only": evaluate(project(fut, skill, {}), fut), "past_plus_minus": evaluate(raw, fut), "coach_usage": evaluate(used, fut)}

    today = max(new["date"]) + dt.timedelta(days=1)
    prof, rate = profiles(S, today), _ratings(S, today)
    d = frame(new, prof, rate)
    return {"skill": skill, "effects": stage2(d, skill, lam), "profiles": prof, "frame": d, "stints": new, "report": report}


def player_value(m) -> dict[int, float]:
    """Net points per 100 this player adds to a unit, before fit bonuses."""
    k = len(SKILLS)
    return {p: float(v @ m["skill"][:k] + m["effects"].get(p, 0)) for p, v in m["profiles"].items() if p}


def shapes(m, pos: dict[int, str], floor=0.04) -> dict[int, set[tuple]]:
    """Guard/forward/center mixes each coach has actually played, so suggestions
    never rest on a look (three centers, no guard) the data has not seen."""
    d, counts = m["frame"], {}
    for t, ids, w in zip(d["team"], d["ids"], d["w"]):
        if 0 not in ids:
            count = counts.setdefault(int(t), {}); k = shape(ids, pos); count[k] = count.get(k, 0) + w
    return {t: {k for k, w in c.items() if w >= floor * sum(c.values())} for t, c in counts.items()}


def shape(five, pos) -> tuple:
    q = [pos.get(int(p), "G") for p in five]
    return q.count("G"), q.count("F"), q.count("C")


def best_fives(m, team: int, pool: list[int], pos: dict[int, str], value: dict[int, float], allowed: set[tuple], top=5) -> list[tuple]:
    """Every realistic five from the rotation, scored. Pool is ordered by recent minutes."""
    if team not in m["frame"]["centre"] or len(pool) < 5:
        return []
    k = len(SKILLS); centre = m["frame"]["centre"][team] @ m["skill"]
    out = []
    for five in combinations(pool, 5):
        if shape(five, pos) not in allowed:
            continue
        P = np.array([m["profiles"][p] for p in five])
        out.append((sum(value[p] for p in five) + fit_vector(P) @ m["skill"][k:] - centre, five))
    return sorted(out, reverse=True)[:top]
