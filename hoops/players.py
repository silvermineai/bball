"""Next-game minutes, points, rebounds and assists for every rotation player.

A ridge on season-to-date, recent and last-season form. Fitted on 2026, scored on
2027 against the two numbers a coach would otherwise use: season average and the
last five games. Opponent and pace adjustments are applied by the app at read time.
"""

from __future__ import annotations

import numpy as np
import polars as pl
from sklearn.linear_model import Ridge

from . import sources

STATS = ["min", "pts", "reb", "ast"]
COLS = {"min": "minutes", "pts": "points", "reb": "rebounds", "ast": "assists", "stl": "steals", "blk": "blocks",
        "tov": "turnovers", "fgm": "field_goals_made", "fga": "field_goals_attempted", "tpm": "three_point_field_goals_made",
        "tpa": "three_point_field_goals_attempted", "ftm": "free_throws_made", "fta": "free_throws_attempted"}


def box(season: int) -> pl.DataFrame:
    return (sources.read("player_box", season).select(
        pl.col("athlete_id").cast(pl.Int64).alias("player"), pl.col("game_id").cast(pl.Int64).alias("game"),
        pl.col("team_id").cast(pl.Int64).alias("team"), pl.col("game_date").cast(pl.Date).alias("date"),
        pl.col("starter").fill_null(False).cast(pl.Int64).alias("starter"),
        *[pl.col(v).cast(pl.Float64, strict=False).fill_null(0).alias(k) for k, v in COLS.items()])
        .filter((pl.col("min") > 0) & pl.col("player").is_not_null()).unique(["player", "game"]).sort("player", "date", "game"))


def _features(b: pl.DataFrame, last: pl.DataFrame, future=False):
    """Everything is shifted one game, so a row never sees its own result."""
    prior = last.group_by("player").agg(*[pl.col(s).mean().alias(f"l_{s}") for s in STATS], ln=pl.len())
    if future:  # one extra row per player standing in for the next game
        b = pl.concat([b, b.group_by("player").last().with_columns(date=pl.lit("2100-01-01").str.to_date()).select(b.columns)]).sort("player", "date")
    over = lambda e: e.over("player", order_by="date")
    b = b.with_columns(
        n=over(pl.int_range(pl.len())),
        d_start=over(pl.col("starter").shift(1)).fill_null(0),
        **{f"s_{s}": over(pl.col(s).shift(1).cum_sum() / pl.col(s).shift(1).cum_count()) for s in STATS},
        **{f"e_{s}": over(pl.col(s).shift(1).ewm_mean(half_life=3, ignore_nulls=True)) for s in STATS},
        **{f"f_{s}": over(pl.col(s).shift(1).rolling_mean(5, min_samples=1)) for s in STATS})
    b = b.join(prior, on="player", how="left").with_columns(pl.col("ln").fill_null(0))
    w = pl.col("n") / (pl.col("n") + 4)
    b = b.with_columns(**{f"b_{s}": pl.when(pl.col("ln") > 5).then(w * pl.col(f"s_{s}") + (1 - w) * pl.col(f"l_{s}"))
                          .otherwise(pl.col(f"s_{s}")) for s in STATS})
    b = b.filter(pl.col("n") >= 3)
    names = [f"{k}_{s}" for k in "seb" for s in STATS] + ["d_start"]
    X = b.select(names).to_numpy()
    rate = np.c_[[b["e_min"] * b[f"s_{s}"] / b["s_min"] for s in STATS[1:]]].T  # recent minutes at season rates
    return b, np.hstack([X, rate])


def train():
    S = sources.SEASON
    now, last, older = box(S), box(S - 1), box(S - 2)
    tr, Xtr = _features(last, older)
    model = {s: Ridge(50.0).fit(Xtr, tr[s].to_numpy()) for s in STATS}
    report = check(model, now, last)
    return {"box": now, "projection": project(model, now, last), "report": report, "model": model}


def project(model, now, last) -> dict[int, list]:
    """The next game's minutes, points, rebounds and assists for everyone with three games."""
    nxt, X = _features(now, last, future=True)
    k = (nxt["date"].dt.year() == 2100).to_numpy()
    line = np.c_[[np.maximum(model[s].predict(X[k]), 0) for s in STATS]].T.round(1)
    return dict(zip(nxt.filter(pl.Series(k))["player"].to_list(), line.tolist()))


def check(model, now, last) -> dict:
    """Average miss for rotation players, beside the two numbers a coach would otherwise use."""
    te, X = _features(now, last)
    rot = te["s_min"].to_numpy() >= 15
    report = {"test_games": int(rot.sum())}
    for s in STATS:
        y, guess = te[s].to_numpy()[rot], model[s].predict(X)
        mae = lambda v: float(np.abs(v[rot] - y).mean())
        report[s] = {"model": mae(guess), "season_average": mae(te[f"s_{s}"].to_numpy()), "last_five": mae(te[f"f_{s}"].to_numpy()),
                     "half80": float(np.quantile(np.abs(guess[rot] - y), .8))}
    return report
