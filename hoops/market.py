"""Betting lines, and an honest scoreboard of the model against them.

`market` is always the home team's expected margin (home favoured by 6 is +6).
"""

from __future__ import annotations

import numpy as np
import polars as pl
from sklearn.linear_model import LogisticRegression

from . import sources


def closing(season: int) -> pl.DataFrame:
    if not sources.path("spreads", season).exists():
        return pl.DataFrame(schema={"id": pl.Int64, "market": pl.Float64})
    return sources.read("spreads", season).filter("game_spread_available").select(
        pl.col("game_id").cast(pl.Int64).alias("id"), pl.col("home_team_spread").alias("market")).drop_nulls()


def live() -> pl.DataFrame:
    """Latest pregame DraftKings snapshot per game. In-play rows are never used."""
    f = lambda c: pl.col(c).cast(pl.Float64, strict=False)
    return (sources.read("event_odds", sources.SEASON).filter(pl.col("status_state") == "pre")
            .sort("as_of_date").group_by("event_id").last()
            .select(pl.col("event_id").cast(pl.Int64).alias("id"), line=-f("spread"), line_open=-f("home_spread_open"),
                    total_line=f("over_under"), ml_home=f("home_moneyline_close"), ml_away=f("away_moneyline_close"),
                    odds_date=pl.col("as_of_date").cast(pl.Utf8)))


def implied(ml_home, ml_away):
    """Moneylines to a home win chance with the bookmaker's margin removed."""
    p = lambda m: np.where(m < 0, -m / (100 - m), 100 / (100 + m))
    h, a = p(np.asarray(ml_home, float)), p(np.asarray(ml_away, float))
    return h / (h + a)


def spread_to_prob():
    """Win chance implied by a spread, learned on seasons before the one shown."""
    xs, ys = [], []
    from . import games
    for s in (2022, 2023):
        j = games.load(s).filter("usable").join(closing(s), on="id")
        xs.append(j["market"].to_numpy()); ys.append(j["margin"].to_numpy() > 0)
    return LogisticRegression(alpha=1e-6).fit(np.concatenate(xs)[:, None], np.concatenate(ys))


def compare(t: pl.DataFrame) -> dict:
    """t needs margin, model, win, market, market_win. Games without a line are out."""
    rng = np.random.default_rng(7); t = t.drop_nulls(["model", "market"])
    y, m, v = (t[c].to_numpy() for c in ("margin", "model", "market"))
    p, q, won = t["win"].to_numpy(), t["market_win"].to_numpy(), t["margin"].to_numpy() > 0
    gap = np.abs(m - y) - np.abs(v - y)
    boot = [rng.choice(gap, len(gap)).mean() for _ in range(1000)]
    push = y == v; edge = np.abs(m - v); right = (m > v) == (y > v)
    buckets = []
    for lo, hi in ((0, 1), (1, 2), (2, 3), (3, 5), (5, 99)):
        k = ~push & (edge >= lo) & (edge < hi) & (m != v); n = int(k.sum())
        if n:
            r = float(right[k].mean()); se = 1.645 * (r * (1 - r) / n) ** .5
            buckets.append({"lo": lo, "hi": hi, "games": n, "rate": r, "low": max(0, r - se), "high": min(1, r + se), "roi": r * (100 / 110) - (1 - r)})
    k = ~push & (m != v)
    return {"games": len(y), "model_mae": float(np.abs(m - y).mean()), "market_mae": float(np.abs(v - y).mean()),
            "gap_low": float(np.quantile(boot, .05)), "gap_high": float(np.quantile(boot, .95)),
            "model_accuracy": float(((p > .5) == won).mean()), "market_accuracy": float(((q > .5) == won).mean()),
            "model_brier": float(((p - won) ** 2).mean()), "market_brier": float(((q - won) ** 2).mean()),
            "closer": float((gap < 0).mean()), "ats": float(right[k].mean()), "ats_games": int(k.sum()), "break_even": 110 / 210, "buckets": buckets}
