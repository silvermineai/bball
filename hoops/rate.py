"""Ratings shown on every page, computed the same way in each division."""

from __future__ import annotations

import numpy as np
import polars as pl

from . import games


def pct(x, top=99, exact=False):
    """Percentile from 0 to `top` among the values given."""
    x = np.asarray(x, float)
    p = np.argsort(np.argsort(x)) / max(len(x) - 1, 1) * top
    return p if exact else p.round().astype(int)


def overall(production, impact):
    """60 to 99. Half what a player produces, half how strong their minutes make the team.

    Impact alone would rate every reserve on a great team above most stars.
    """
    return (60 + 39 * (pct(pct(production, exact=True) + pct(impact, exact=True), exact=True) / 99) ** 3).round().astype(int)


def skills(a, regular):
    """Six skills out of 100: percentiles among the rotation players given."""
    f = lambda k: np.array([a[p][k] for p in regular], float)
    m = f("min"); per = lambda x: x / m * 40
    use = f("fga") + .475 * f("fta")
    cols = {"Scoring": per(f("pts")) + 40 * (f("pts") / np.maximum(use, 1) / 2 - .5), "Shooting": (f("tpm") + 10) / (f("tpa") + 30) * np.sqrt(per(f("tpa")) + .5),
            "Finishing": (f("fgm") - f("tpm") + 15) / (f("fga") - f("tpa") + 30), "Passing": per(f("ast")) - .5 * per(f("tov")),
            "Rebounding": per(f("reb")), "Defense": per(f("stl")) * 1.5 + per(f("blk")) * 1.2}
    P = np.c_[[pct(v, 100) for v in cols.values()]].T
    return {p: r.tolist() for p, r in zip(regular, P)}


def four_factors(g, members):
    """Offense and defense: shooting, turnovers, offensive boards, free throws, threes. Value and rank among the members."""
    u = g.filter("usable"); parts = []
    for me, op in (("home", "away"), ("away", "home")):
        c = lambda s, k: pl.col(f"{s}_{k}")
        parts.append(u.select(pl.col(me).alias("t"), "poss", *[c(s, k).alias(f"{tag}{k}") for s, tag in ((me, "o_"), (op, "d_")) for k in games.BOX]))
    a = pl.concat(parts).group_by("t").agg(pl.all().sum()).sort("t")
    out = {}
    for tag, opp in (("o_", "d_"), ("d_", "o_")):
        c = lambda k, z=tag: a[f"{z}{k}"].to_numpy()
        fga = c("field_goals_attempted")
        out[tag] = np.c_[100 * (c("field_goals_made") + .5 * c("three_point_field_goals_made")) / fga, 100 * c("turnovers") / a["poss"].to_numpy(),
                         100 * c("offensive_rebounds") / (c("offensive_rebounds") + c("defensive_rebounds", opp)), 100 * c("free_throws_attempted") / fga,
                         100 * c("three_point_field_goals_attempted") / fga]
    mine = np.isin(a["t"].to_numpy(), members)
    good = {"o_": [1, -1, 1, 1, 1], "d_": [-1, 1, -1, -1, -1]}
    res = {}
    for tag, m in out.items():
        for j in range(5):
            v = np.where(mine, -good[tag][j] * m[:, j], np.inf)
            rk = np.argsort(np.argsort(v, kind="stable")) + 1
            for t, x, r, k in zip(a["t"], m[:, j], rk, mine):
                if k:
                    res.setdefault(t, {"o": [], "d": []})[tag[0]].append([round(float(x), 1), int(r)])
    return res
