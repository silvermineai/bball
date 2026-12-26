"""Pregame margin, total and win-probability model.

Walk-forward by construction: every feature for a game on day D uses only games
finished before D. Ratings are an opponent-adjusted ridge refit for each game
day, pulled toward a preseason prior (last season's rating, regressed). A small
gradient-boosted model then learns what the ratings miss.

Protocol: hyperparameters are chosen on 2021-2025. 2026 and 2027 are never used
to choose anything, and each is scored by a model trained only on earlier seasons.
"""

from __future__ import annotations

import datetime as dt
from functools import lru_cache

import numpy as np
import polars as pl
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import LogisticRegression, Ridge

from . import sources

NON_D1 = 0
BOX = ["field_goals_attempted", "field_goals_made", "three_point_field_goals_made",
       "three_point_field_goals_attempted", "free_throws_attempted", "free_throws_made",
       "offensive_rebounds", "defensive_rebounds", "turnovers"]
I64 = pl.Int64
EPOCH = dt.date(1970, 1, 1).toordinal()
# Chosen on 2021-2025 only.
PARAMS = {"prior": 5.0, "carry": 1.0, "halflife": 200.0, "tempo_prior": 4.0, "luck": 0.5}


@lru_cache(maxsize=None)
def load(season: int) -> pl.DataFrame:
    """One row per scheduled game, with box-score rates when it is final."""
    g = sources.read("mbb_schedule", season).select(
        pl.col("game_id").cast(I64).alias("id"),
        pl.lit(season).alias("season"),
        pl.col("game_date").cast(pl.Date).alias("date"),
        pl.col("start_date").alias("tip"),
        pl.col("home_id").cast(I64).alias("home"),
        pl.col("away_id").cast(I64).alias("away"),
        pl.col("home_score").cast(pl.Float64, strict=False).alias("hs"),
        pl.col("away_score").cast(pl.Float64, strict=False).alias("as_"),
        pl.col("neutral_site").fill_null(False).alias("neutral"),
        pl.col("conference_competition").fill_null(False).alias("conf"),
        (pl.col("status_type_name") == "STATUS_FINAL").alias("final"),
        pl.col("status_period").cast(pl.Float64, strict=False).alias("periods"),
    ).unique("id").filter((pl.col("home") > 0) & (pl.col("away") > 0))
    b = sources.read("team_box", season).select(
        pl.col("game_id").cast(I64).alias("id"), pl.col("team_id").cast(I64),
        *[pl.col(c).cast(pl.Float64, strict=False) for c in BOX],
    ).unique(["id", "team_id"])
    for side in ("home", "away"):
        g = g.join(b.rename({c: f"{side}_{c}" for c in BOX}),
                   left_on=["id", side], right_on=["id", "team_id"], how="left")

    def poss(s):
        return (pl.col(f"{s}_field_goals_attempted") + 0.475 * pl.col(f"{s}_free_throws_attempted")
                - pl.col(f"{s}_offensive_rebounds") + pl.col(f"{s}_turnovers"))
    minutes = 40 + 5 * (pl.col("periods").fill_null(2) - 2).clip(0, 6)
    g = g.with_columns(poss=(poss("home") + poss("away")) / 2, minutes=minutes)
    ok = pl.col("final") & pl.col("poss").is_between(35, 130) & (pl.col("hs") + pl.col("as_") > 40)
    # Shooting luck: points if every three and free throw fell at the average rate.
    g = g.with_columns(**{f"{s}_adj": pl.col(c)
        - 3 * (pl.col(f"{s}_three_point_field_goals_made") - 0.34 * pl.col(f"{s}_three_point_field_goals_attempted"))
        - (pl.col(f"{s}_free_throws_made") - 0.72 * pl.col(f"{s}_free_throws_attempted"))
        for s, c in (("home", "hs"), ("away", "as_"))})
    ok = ok & pl.col("home_adj").is_not_null() & pl.col("away_adj").is_not_null()
    return g.with_columns(
        usable=ok.fill_null(False),
        pace=pl.col("poss") * 40 / pl.col("minutes"),
        margin=pl.col("hs") - pl.col("as_"), total=pl.col("hs") + pl.col("as_"),
    ).sort("date", "id")


def d1_teams(season: int) -> list[int]:
    """Programs with a full schedule. Everyone else shares one 'non-D1' rating."""
    g = load(season)
    n = pl.concat([g["home"], g["away"]]).value_counts()
    return sorted(n.filter(pl.col("count") >= 15)[n.columns[0]].to_list())


def ratings_by_day(season: int, prior: dict[int, tuple] | None, p=PARAMS, g=None, teams=None):
    """Yield (date, offense, defense, tempo, home edge, base, base tempo) known that morning.

    Defense is points allowed above average, so lower is better.
    Division I by default; lower.py passes its own games and teams.
    """
    g = load(season) if g is None else g
    teams = d1_teams(season) if teams is None else teams
    index = {t: i + 1 for i, t in enumerate(teams)}
    n = len(teams) + 1
    u = g.filter("usable")
    h = np.array([index.get(t, 0) for t in u["home"]], dtype=int)
    a = np.array([index.get(t, 0) for t in u["away"]], dtype=int)
    day = u["date"].to_numpy().astype("datetime64[D]").astype(int)
    poss, pace = u["poss"].to_numpy(), u["pace"].to_numpy()
    eh, ea = (100 * (u[f"{s}_adj"].to_numpy() * p["luck"] + u[c].to_numpy() * (1 - p["luck"])) / poss
              for s, c in (("home", "hs"), ("away", "as_")))
    venue = np.where(u["neutral"].to_numpy(), 0.0, 1.0)
    rows = list(zip(h, a, venue, eh, ea, pace))

    b0, t0 = np.zeros(2 + 2 * n), np.zeros(1 + n)
    b0[0], b0[1], t0[0] = 104.0, 1.8, 68.5
    b0[2], b0[2 + n] = -11.0, 11.0
    if prior:
        b0[0], b0[1], t0[0] = prior["base"], prior["edge"], prior["tempo"]
        for t, (o, d, q) in prior["teams"].items():
            if t == NON_D1 or t in index:
                i = index.get(t, 0)
                b0[2 + i], b0[2 + n + i], t0[1 + i] = p["carry"] * o, p["carry"] * d, p["carry"] * q
        o, d, q = prior["teams"][NON_D1]
        b0[2], b0[2 + n], t0[1] = o, d, q
    # prior strength is in units of games
    lam = np.full(2 + 2 * n, p["prior"]); lam[0] = 20; lam[1] = 400
    lamt = np.full(1 + n, p["tempo_prior"]); lamt[0] = 20
    # Normal equations are updated game by game and decayed day by day, so each
    # morning costs one small solve instead of a refit over the whole season.
    G, c = np.zeros((2 + 2 * n,) * 2), np.zeros(2 + 2 * n)
    H, e = np.zeros((1 + n,) * 2), np.zeros(1 + n)
    b, t, i, prev = b0, t0, 0, None
    for d in sorted(set(g["date"].to_list())) + [dt.date(season, 7, 1)]:
        k = d.toordinal() - EPOCH
        if prev is not None:
            decay = 0.5 ** ((k - prev) / p["halflife"])
            fresh = False
            while i < len(rows) and day[i] < k:
                hi, ai, v, yh, ya, pc = rows[i]
                w = 1 / decay
                for own, opp, edge, y in ((hi, ai, v, yh), (ai, hi, -v, ya)):
                    col = np.array([0, 1, 2 + own, 2 + n + opp]); val = np.array([1, edge, 1, 1.0])
                    G[np.ix_(col, col)] += w * np.outer(val, val)
                    c[col] += w * val * (y - val @ b0[col])
                col = np.array([0, 1 + hi, 1 + ai]) if hi != ai else np.array([0, 1 + hi])
                val = np.array([1.0, 1, 1]) if hi != ai else np.array([1.0, 2])
                H[np.ix_(col, col)] += w * np.outer(val, val)
                e[col] += w * val * (pc - val @ t0[col])
                i += 1; fresh = True
            G *= decay; c *= decay; H *= decay; e *= decay
            if fresh:
                b = b0 + np.linalg.solve(G + np.diag(lam), c)
                t = t0 + np.linalg.solve(H + np.diag(lamt), e)
                if not (np.isfinite(b).all() and np.isfinite(t).all()):
                    raise FloatingPointError("rating solve diverged")
        prev = k
        yield d, index, b[2:2 + n], b[2 + n:], t[1:], b[1], b[0], t[0]


def _rolling_form(season: int) -> dict:
    """Schedule-side features: rest days and games played, before each game."""
    out, last, n = {}, {}, {}
    for gid, d, h, a in load(season).select("id", "date", "home", "away").iter_rows():
        out[gid] = tuple(
            v for t in (h, a) for v in (min((d - last[t]).days, 10) if t in last else 10, n.get(t, 0)))
        for t in (h, a):
            last[t] = d; n[t] = n.get(t, 0) + 1
    return out


@lru_cache(maxsize=None)
def _rotation(season: int) -> dict:
    """Per (game, team), from that team's earlier games only:

    missing: share of usual production that sat out the previous game (an injury proxy)
    talent:  last season's value of the players getting this season's minutes, wherever
             they played, which is how transfers show up before results do.
    """
    raw = sources.read("player_box", season, ["game_id", "team_id", "athlete_id", "game_date", "minutes",
        "points", "rebounds", "assists", "steals", "blocks", "turnovers", "field_goals_attempted", "free_throws_attempted"])
    f = lambda c: pl.col(c).cast(pl.Float64, strict=False).fill_null(0)
    p = raw.filter(pl.col("athlete_id").is_not_null()).select(
        pl.col("game_id", "team_id", "athlete_id").cast(I64), pl.col("game_date").cast(pl.Date), f("minutes").alias("min"),
        v=(f("points") + 0.7 * f("rebounds") + f("assists") + 1.5 * f("steals") + 1.2 * f("blocks")
           - 1.2 * f("turnovers") - 0.6 * f("field_goals_attempted") - 0.3 * f("free_throws_attempted")).clip(0),
    ).filter(pl.col("min") > 0).sort("game_date", "game_id")
    last = sources.read("mbb_player_value", season - 1, ["player_id", "min", "box_bpm"]).drop_nulls()
    # Shrink small samples toward a replacement-level newcomer.
    prior = {int(i): (b * m - 3.0 * 200) / (m + 200) for i, m, b in last.iter_rows()}
    out = {}
    for (team,), rows in p.group_by("team_id"):
        value, mins, games, previous = {}, {}, 0, set()
        for (_, gid), x in rows.group_by(["game_date", "game_id"], maintain_order=True):
            if games:
                total = sum(mins.values())
                talent = 5 * sum(m * prior.get(q, -3.0) for q, m in mins.items()) / total
                missing = (sum(v for q, v in value.items() if q not in previous) / max(sum(value.values()), 1)
                           if games >= 4 else None)
                out[(gid, team)] = (missing, talent)
            previous = set()
            for q, m, v in x.select("athlete_id", "min", "v").iter_rows():
                mins[q] = mins.get(q, 0) + m; value[q] = value.get(q, 0) + v; previous.add(q)
            games += 1
        out[("next", team)] = (0.0, 5 * sum(m * prior.get(q, -3.0) for q, m in mins.items()) / sum(mins.values()))
    return out


FEATURES = ["r_margin", "r_total", "r_pace", "o_h", "d_h", "o_a", "d_a", "venue", "conf",
            "rest_h", "rest_a", "n_h", "n_a", "miss_h", "miss_a", "day", "talent", "talent_early", "r_early"]
LINEAR = [FEATURES.index(c) for c in ("r_margin", "venue", "r_early", "talent_early")]


def files(seasons) -> list:
    """Every file features() reads for these seasons."""
    return [sources.path(n, s) for s in seasons for n in ("mbb_schedule", "team_box", "player_box")] + [sources.path("mbb_player_value", s - 1) for s in seasons]


def features(seasons, p=PARAMS, prior=None) -> tuple[pl.DataFrame, dict]:
    """Walk-forward feature table for every game, plus the latest ratings.
    `prior` is the ratings at the end of the season before the first one."""
    rows, latest = [], {}
    for season in seasons:
        g = load(season)
        by_day = {k[0]: v for k, v in g.group_by("date")}
        form, avail = _rolling_form(season), _rotation(season)
        start = min(by_day)
        for d, index, off, dfn, tempo, edge, base, bt in ratings_by_day(season, prior, p):
            for x in by_day.get(d, g.head(0)).iter_rows(named=True):
                h, a = index.get(x["home"], 0), index.get(x["away"], 0)
                venue = 0.0 if x["neutral"] else 1.0
                pace = bt + tempo[h] + tempo[a]
                ph = (base + off[h] + dfn[a] + venue * edge) * pace / 100
                pa = (base + off[a] + dfn[h] - venue * edge) * pace / 100
                f = form[x["id"]]
                (miss_h, tal_h), (miss_a, tal_a) = (
                    avail.get((x["id"], x[s]), (None, None) if x["final"] else avail.get(("next", x[s]), (None, None)))
                    for s in ("home", "away"))
                talent = tal_h - tal_a if tal_h is not None and tal_a is not None and h and a else None
                early = 5 / (5 + min(f[1], f[3]))
                rows.append({**{k: x[k] for k in ("id", "season", "date", "home", "away", "margin", "total", "usable", "final")},
                    "both_d1": h > 0 and a > 0,
                    "r_margin": ph - pa, "r_total": ph + pa, "r_pace": pace,
                    "o_h": off[h], "d_h": dfn[h], "o_a": off[a], "d_a": dfn[a], "venue": venue,
                    "conf": float(x["conf"]), "rest_h": f[0], "n_h": f[1], "rest_a": f[2], "n_a": f[3],
                    "miss_h": miss_h, "miss_a": miss_a, "talent": talent, "r_early": (ph - pa) * early,
                    "talent_early": ((ph - pa) if talent is None else talent * 0.7) * early,
                    "day": (d - start).days})
        snapshot = {t: (off[i], dfn[i], tempo[i]) for t, i in index.items()}
        snapshot[NON_D1] = (off[0], dfn[0], tempo[0])
        prior = {"base": base, "edge": edge, "tempo": bt, "teams": snapshot}
        latest[season] = prior
    return pl.DataFrame(rows, infer_schema_length=None), latest


class GameModel:
    """Ratings -> linear recalibration -> boosted residual -> calibrated probability."""

    def fit(self, t: pl.DataFrame):
        X, m, q = t.select(FEATURES).to_numpy().astype(float), t["margin"].to_numpy(), t["total"].to_numpy()
        # Out-of-fold by season, so calibration never sees its own training rows.
        s = t["season"].to_numpy()
        oof = np.zeros(len(t)); oot = np.zeros(len(t))
        for v in np.unique(s):
            tr = s != v
            oof[~tr], oot[~tr] = self._fit(X[tr], m[tr], q[tr])._raw(X[~tr])
        self._fit(X, m, q)
        self.prob = LogisticRegression(alpha=1e-6).fit(np.c_[oof, oof * np.abs(oof) / 10], m > 0)
        self.sd = float(np.sqrt(np.mean((m - oof) ** 2)))
        self.half80 = float(np.quantile(np.abs(m - oof), 0.8))
        self.total_half80 = float(np.quantile(np.abs(q - oot), 0.8))
        return self

    def _fit(self, X, m, q):
        gb = dict(max_iter=120, learning_rate=0.04, max_leaf_nodes=8, min_samples_leaf=150,
                  l2_regularization=20, random_state=7)
        self.lm = Ridge(1.0).fit(X[:, LINEAR], m)
        self.lt = Ridge(1.0).fit(X[:, [1, 2]], q)
        self.gm = HistGradientBoostingRegressor(**gb).fit(X, m - self.lm.predict(X[:, LINEAR]))
        self.gt = HistGradientBoostingRegressor(**gb).fit(X, q - self.lt.predict(X[:, [1, 2]]))
        return self

    def _raw(self, X):
        return (self.lm.predict(X[:, LINEAR]) + self.gm.predict(X),
                self.lt.predict(X[:, [1, 2]]) + self.gt.predict(X))

    def predict(self, t: pl.DataFrame):
        X = t.select(FEATURES).to_numpy().astype(float)
        m, q = self._raw(X)
        return m, q, self.prob.predict_proba(np.c_[m, m * np.abs(m) / 10])[:, 1]


def score(m, q, p, t):
    y, tot = t["margin"].to_numpy(), t["total"].to_numpy()
    win = y > 0
    p = np.clip(p, 1e-4, 1 - 1e-4)
    return {"games": len(y), "margin_mae": float(np.abs(m - y).mean()), "total_mae": float(np.abs(q - tot).mean()),
            "accuracy": float(((p > .5) == win).mean()), "brier": float(((p - win) ** 2).mean()),
            "log_loss": float(-np.where(win, np.log(p), np.log(1 - p)).mean())}
