"""Run: .venv/bin/python -m pytest hoops/tests -q   (needs downloaded sources)"""

import datetime as dt
import sqlite3

import numpy as np
import polars as pl
import pytest

from hoops import games, lineups, market, shots, store


def ratings_on(season, day):
    for d, index, off, dfn, *_ in games.ratings_by_day(season, None):
        if d >= day:
            return off.copy(), dfn.copy()


def test_ratings_ignore_results_from_the_same_day_and_later(monkeypatch):
    day = dt.date(2024, 1, 15)
    before = ratings_on(2024, day)
    g = games.load(2024)
    wild = g.with_columns(*[pl.when(pl.col("date") >= day).then(pl.col(c) + 50).otherwise(pl.col(c)).alias(c) for c in ("hs", "home_adj")])
    monkeypatch.setattr(games, "load", lambda s: wild)
    after = ratings_on(2024, day)
    assert np.array_equal(before[0], after[0]) and np.array_equal(before[1], after[1])
    # ...but the change is visible the next week, so the test can fail.
    assert not np.array_equal(ratings_on(2024, dt.date(2024, 1, 25))[0], before[0])


def test_shot_features_ignore_the_shot_being_predicted():
    s = pl.DataFrame({"game_id": [1, 1, 2], "player": [7, 7, 7], "team": [1] * 3, "opp": [2] * 3, "spot": [0, 6, 3],
                      "made": [True, False, True], "period": [1] * 3, "sec_left": [900., 800., 900.], "date": [dt.date(2026, 1, 1)] * 2 + [dt.date(2026, 1, 2)]})
    a, _ = shots.dataset(s, {7: "G"})
    b, _ = shots.dataset(s.with_columns(spot=pl.Series([0, 6, 5])), {7: "G"})
    assert np.array_equal(shots.design(a)[2], shots.design(b)[2])
    assert a["N"].tolist() == [0, 0, 2]          # same-game shots do not count as history
    assert a["L"][1].argmax() == 0               # but the previous shot is known


def test_moneyline_vig_is_removed():
    assert market.implied([-110], [-110])[0] == pytest.approx(0.5)
    assert market.implied([-200], [170])[0] == pytest.approx(0.6429, abs=1e-3)


def test_names_match_across_sources():
    assert lineups._key("Bell Jr., Melvin") == lineups._key("Bell, Melvin") == "MELVINBELL"
    assert lineups._key("Fredson-Cole, Jacolb") == "JACOLBFREDSONCOLE"
    assert lineups._key("DOM.CLAY") == lineups._key("Clay, Dom")


@pytest.mark.skipif(not store.DB.exists(), reason="no build")
def test_store_is_small_and_has_no_event_tables():
    db = sqlite3.connect(store.DB)
    tables = {r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
    assert tables == {"meta", "teams", "games", "players", "player_games", "units"}
    assert store.DB.stat().st_size < 20e6
    # every D-I vs D-I game has a prediction
    assert db.execute("""SELECT count(*) FROM games g JOIN teams h ON h.id=g.home JOIN teams a ON a.id=g.away
                         WHERE h.d1 AND a.d1 AND g.model IS NULL""").fetchone()[0] == 0
