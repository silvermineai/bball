"""Where does this player's next shot come from, and does it go in?

Individual shots are read to train and then thrown away; only per-player totals
at eight spots and on a two-foot hexagon grid are kept. Every feature uses games before the one being predicted
plus what already happened to that shooter earlier in the same game.

Trained on 2026, scored on 2027. The shipped model is a multinomial logit, so the
app can replay "what if the last one was a missed three" without calling Python.
"""

from __future__ import annotations

import sys

import numpy as np
import polars as pl
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.linear_model import LogisticRegression

from . import sources, state

SPOTS = ["rim", "paint", "mid", "corner_l", "corner_r", "wing_l", "top", "wing_r"]
POINTS = np.array([2, 2, 2, 3, 3, 3, 3, 3])
K = len(SPOTS)
CONTEXT = ["first_shot", "last_made", "late_clock", "second_half", "hot"]


def _spot() -> pl.Expr:
    """Which of the eight spots a shot came from."""
    x = pl.col("shot_x")
    side = pl.when(x < 0)
    return (pl.when(pl.col("shot_zone") == "rim").then(0).when(pl.col("shot_zone") == "paint").then(1)
            .when(pl.col("shot_zone") == "mid").then(2)
            .when(pl.col("shot_zone") == "corner3").then(side.then(3).otherwise(4))
            .when(x < -8).then(5).when(x > 8).then(7).otherwise(6))


def load(season: int) -> pl.DataFrame:
    s = sources.read("ncaa_mbb_shots", season).drop_nulls(["shooter_player_id", "espn_game_id"])
    g = sources.read("mbb_schedule", season).select(
        pl.col("game_id").cast(pl.Int64), pl.col("game_date").cast(pl.Date).alias("date"),
        pl.col("home_id").cast(pl.Int64), pl.col("away_id").cast(pl.Int64)).unique("game_id")
    return (s.select(pl.col("espn_game_id").cast(pl.Int64).alias("game_id"),
                     pl.col("espn_team_id").cast(pl.Int64).alias("team"),
                     pl.col("shooter_player_id").cast(pl.Int64).alias("player"),
                     _spot().alias("spot"), "made", "period", "sec_left")
            .join(g, on="game_id").with_columns(
                opp=pl.when(pl.col("team") == pl.col("home_id")).then("away_id").otherwise("home_id"))
            .drop("home_id", "away_id")
            .sort(["date", "game_id", "period", "sec_left"], descending=[False, False, False, True]))


def positions(season: int) -> dict[int, str]:
    r = sources.read("ncaa_mbb_team_rosters", season, ["player_id", "position"])
    return {int(p): (q or "G") for p, q in r.iter_rows() if p}


def espn_ids(season: int) -> dict[int, int]:
    """NCAA player ids change on transfer; ESPN athlete ids follow the player."""
    x = sources.read("mbb_player_crosswalk", season, ["ncaa_player_id", "espn_athlete_id"]).drop_nulls()
    return {int(n): int(e) for n, e in x.iter_rows()}


def carryover(season: int, weight: float) -> dict[int, np.ndarray]:
    """Last season's shot counts, discounted, keyed by this season's player id."""
    old, last = espn_ids(season - 1), load(season - 1)
    totals = {}
    for p, z, n in last.group_by("player", "spot").len().iter_rows():
        if p in old:
            totals.setdefault(old[p], np.zeros(K))[z] += n * weight
    return {p: totals[e] for p, e in espn_ids(season).items() if e in totals}


def dataset(shots: pl.DataFrame, pos: dict[int, str], k_player=20.0, k_team=400.0, carry=None):
    """Sequential pass. Counts update only once a game is over."""
    carry = carry or {}
    n = len(shots)
    P, O, L = np.empty((n, K)), np.empty((n, K)), np.zeros((n, K))
    C, N, F = np.zeros((n, len(CONTEXT))), np.empty(n), np.empty((n, 1))
    base = np.array([.27, .27, .05, .05, .05, .11, .09, .11]) * 40
    by_pos = {q: base.copy() for q in "GFC"}
    seen, allowed, league = {}, {}, base * 5
    made, att = {}, {}
    zmade, zatt = np.array([.62, .42, .37, .35, .35, .33, .33, .33]) * 200, np.full(K, 200.0)
    i = 0
    for _, g in shots.group_by(["date", "game_id"], maintain_order=True):
        last, run = {}, {}
        rows = g.select("player", "opp", "spot", "made", "period", "sec_left").rows()
        for pl_, opp, z, mk, per, sec in rows:
            q = by_pos[pos.get(pl_, "G")]
            c = seen.get(pl_)
            if pl_ in carry:
                c = carry[pl_] if c is None else c + carry[pl_]
            tot = 0 if c is None else c.sum()
            P[i] = ((c if c is not None else 0) + k_player * q / q.sum()) / (tot + k_player)
            lg = league / league.sum()
            a = allowed.get(opp)
            O[i] = np.log(((a if a is not None else 0) + k_team * lg) / ((a.sum() if a is not None else 0) + k_team) / lg)
            if pl_ in last:
                L[i, last[pl_][0]] = 1
            C[i] = (pl_ not in last, last[pl_][1] if pl_ in last else 0, sec < 60, per >= 2, run.get(pl_, 0) >= 3)
            N[i] = tot
            # shrunk make rate at this spot
            zr = zmade[z] / zatt[z]
            F[i] = ((made[pl_][z] if pl_ in made else 0) + 60 * zr) / ((att[pl_][z] if pl_ in att else 0) + 60)
            last[pl_] = (z, mk)
            run[pl_] = run.get(pl_, 0) + 1 if mk else 0
            i += 1
        for pl_, opp, z, mk, _, _ in rows:
            for d, key in ((seen, pl_), (allowed, opp), (att, pl_), (made, pl_)):
                if key not in d:
                    d[key] = np.zeros(K)
            seen[pl_][z] += 1; allowed[opp][z] += 1; att[pl_][z] += 1; made[pl_][z] += mk
            league[z] += 1; zatt[z] += 1; zmade[z] += mk
            by_pos[pos.get(pl_, "G")][z] += 1
    state = {"by_pos": by_pos, "seen": seen, "allowed": allowed, "league": league,
             "att": att, "made": made, "zone_fg": zmade / zatt}
    return {"P": P, "O": O, "L": L, "C": C, "N": N, "F": F[:, 0]}, state


def design(d):
    return np.hstack([np.log(d["P"]), d["O"], d["L"], d["C"]])


def _metrics(p, y):
    order = np.argsort(-p, axis=1)
    return {"log_loss": float(-np.log(np.clip(p[np.arange(len(y)), y], 1e-9, 1)).mean()),
            "top1": float((order[:, 0] == y).mean()), "top2": float((order[:, :2] == y[:, None]).any(1).mean())}


def _learn(log=print) -> dict:
    """Everything fitted on last season. Reads nothing from this one."""
    tr = load(sources.SEASON - 1)
    # Player shrinkage chosen on the training season only.
    best = None
    y, before = tr["spot"].to_numpy(), sources.SEASON - 1
    for weight in (0.0, 0.25, 0.5):
        c = carryover(before, weight) if weight else {}
        for k in (10.0, 20.0):
            d, _ = dataset(tr, positions(before), k, carry=c)
            ll = _metrics(d["P"], y)["log_loss"]
            log(f"  carry {weight} shrinkage {k}: {ll:.4f}")
            if best is None or ll < best[0]:
                best = (ll, k, d, weight)
    _, k, d, weight = best
    # Skip opening weeks where nobody has any history to learn from.
    warm = np.arange(len(y)) > len(y) // 5
    logit = LogisticRegression(alpha=20.0, max_iter=400).fit(design(d)[warm], y[warm])
    boost = HistGradientBoostingClassifier(max_iter=80, learning_rate=0.08, max_leaf_nodes=15,
                                           min_samples_leaf=400, random_state=7).fit(design(d)[warm], y[warm])
    return {"k": k, "weight": weight, "logit": logit, "boost": boost, "league": np.bincount(y, minlength=K) / len(y), "trained": int(warm.sum())}


def train(log=print) -> dict:
    now, last = sources.SEASON, sources.SEASON - 1
    files = [sources.path(n, s) for s in (last - 1, last) for n in ("ncaa_mbb_shots", "mbb_schedule", "mbb_player_crosswalk")] + [sources.path("ncaa_mbb_team_rosters", last)]
    fit = state.once("shots", files, [sources, sys.modules[__name__]], lambda: _learn(log))
    k, weight, logit, boost, league = (fit[x] for x in ("k", "weight", "logit", "boost", "league"))
    te = load(now)
    dt, after = dataset(te, positions(now), k, carry=carryover(now, weight) if weight else None)
    yt = te["spot"].to_numpy()
    Xt = design(dt)
    raw = np.zeros((len(yt), K))  # naive: player's own share so far, add-one smoothing
    raw[:] = dt["P"]
    pt = logit.predict_proba(Xt)
    hist = dt["N"] >= 20
    made = te["made"].to_numpy()
    fg_league = after["zone_fg"][yt]
    brier = lambda p: float(((p - made) ** 2).mean())
    report = {
        "test_season": sources.SEASON, "shots_trained": fit["trained"], "shots_tested": len(yt),
        "league_average": _metrics(np.tile(league, (len(yt), 1)), yt), "player_history": _metrics(raw, yt),
        "model": _metrics(pt, yt), "boosted_check": _metrics(boost.predict_proba(Xt), yt),
        "model_with_history": _metrics(pt[hist], yt[hist]),
        "make_brier": brier(dt["F"]), "make_brier_league": brier(fg_league),
        "calibration": [{"spot": SPOTS[z], "predicted": float(pt[:, z].mean()), "actual": float((yt == z).mean())} for z in range(K)],
    }
    return {"coef": logit.coef_, "intercept": logit.intercept_, "state": after, "k": k,
            "carry": carryover(now, weight) if weight else {}, "report": report}


def player_profiles(m) -> dict[int, dict]:
    """Totals per spot plus the shrunk share and make rate the app needs."""
    s, out, pos = m["state"], {}, positions(sources.SEASON)
    zero = np.zeros(K)
    for p in s["seen"].keys() | m["carry"].keys():
        q, c = s["by_pos"][pos.get(p, "G")], s["seen"].get(p, zero)
        makes, e = s["made"].get(p, zero), c + m["carry"].get(p, zero)
        out[p] = {"att": c.astype(int).tolist(), "made": makes.astype(int).tolist(),
                  "share": ((e + m["k"] * q / q.sum()) / (e.sum() + m["k"])).round(4).tolist(),
                  "fg": ((makes + 60 * s["zone_fg"]) / (c + 60)).round(4).tolist()}
    return out


def team_allowed(m) -> dict[int, list]:
    lg = m["state"]["league"] / m["state"]["league"].sum()
    return {t: np.log((a + 400 * lg) / (a.sum() + 400) / lg).round(4).tolist() for t, a in m["state"]["allowed"].items()}


# ---------- hexagon maps ----------
HEX_W, HEX_H, STRIDE = 2.0, 3 ** 0.5, 64  # feet between centres across and down; shared/core.ts mirrors these


def _hexes(x, y):
    """Nearest hexagon centre. Odd rows sit half a hexagon to the right."""
    x, y = np.asarray(x, float) + 25, np.asarray(y, float) + 5.25
    best, near = np.zeros(len(x), int), np.full(len(x), np.inf)
    for r in (np.floor(y / HEX_H), np.floor(y / HEX_H) + 1):
        shift = (r % 2) * HEX_W / 2
        c = np.maximum(np.round((x - shift) / HEX_W), 0)
        d = np.hypot(x - c * HEX_W - shift, y - r * HEX_H)
        best = np.where(d < near, r * STRIDE + c, best).astype(int); near = np.minimum(near, d)
    return best


def _centres(h):
    r, c = np.divmod(np.asarray(h), STRIDE)
    return np.c_[c * HEX_W + (r % 2) * HEX_W / 2, r * HEX_H]


def maps(wanted: set[int], reach=3.0, steady=8.0):
    """(player, season, tries and makes per spot, packed hexagons) for this season's players.

    Each hexagon holds its number of tries and how far the player's make rate around
    there sits above or below the league's. One shot says nothing, so nearby shots
    count too and thin areas are pulled toward zero.
    """
    rows, league = [], {}
    for season in sources.MAPS:
        s = sources.read("ncaa_mbb_shots", season, ["shot_x", "shot_y", "shot_zone", "made", "shooter_player_id"]).drop_nulls(["shot_x", "shot_y", "shot_zone"])
        s = s.with_columns(spot=_spot(), hex=pl.Series(_hexes(s["shot_x"], s["shot_y"])), inside=pl.col("shot_y").is_between(-5.25, 30) & pl.col("shot_x").is_between(-25, 25))
        spot = s.group_by("spot").agg(pl.col("made").mean()).sort("spot")
        league[season] = spot["made"].round(4).to_list()
        # League rate per hexagon, leaning on the rate for its spot where shots are few.
        s = s.with_columns(lg=(pl.col("made").sum().over("hex", "spot") + 100 * pl.col("made").mean().over("spot")) / (pl.len().over("hex", "spot") + 100))
        ids = espn_ids(season)
        s = s.drop_nulls("shooter_player_id").with_columns(player=pl.col("shooter_player_id").cast(pl.Int64).replace_strict(ids, default=None, return_dtype=pl.Int64)).filter(pl.col("player").is_in(list(wanted)))
        for (p,), g in s.group_by("player"):
            att = np.bincount(g["spot"], minlength=K); made = np.bincount(g["spot"], weights=g["made"].cast(pl.Float64), minlength=K).astype(int)
            h = g.filter("inside").group_by("hex").agg(pl.len().alias("n"), (pl.col("made").cast(pl.Float64) - pl.col("lg")).sum().alias("over")).sort("hex")
            at = _centres(h["hex"]); near = np.exp(-((at[:, None] - at[None]) ** 2).sum(2) / (2 * reach ** 2))
            diff = near @ h["over"].to_numpy() / (near @ h["n"].to_numpy() + steady)
            packed = np.zeros(len(h), dtype=[("h", "<u2"), ("n", "u1"), ("d", "i1")])
            packed["h"], packed["n"], packed["d"] = h["hex"], np.minimum(h["n"], 255), np.clip((diff * 100).round(), -99, 99)
            rows.append((p, season, ",".join(map(str, att)), ",".join(map(str, made)), packed.tobytes()))
    return rows, league
