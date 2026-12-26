"""Run: .venv/bin/python -m pytest hoops/tests -q   (needs downloaded sources)"""

import datetime as dt
import sqlite3

import numpy as np
import polars as pl
import pytest

from hoops import campus, games, lineups, lower, market, ncaa, shots, sources, state, store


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
    assert tables == {"meta", "teams", "games", "players", "player_games", "units", "shot_maps"}
    assert store.DB.stat().st_size < 60e6
    # every game inside a division has a prediction
    assert db.execute("""SELECT count(*) FROM games g JOIN teams h ON h.id=g.home JOIN teams a ON a.id=g.away
                         WHERE h.div>0 AND h.div=a.div AND g.model IS NULL""").fetchone()[0] == 0
    assert [r[0] for r in db.execute("SELECT count(*) > 280 FROM teams WHERE div>0 GROUP BY div ORDER BY div")] == [1, 1, 1]
    # skills are out of 100 and measured inside each division
    for d in (1, 2, 3):
        top, low = db.execute("""SELECT max(json_extract(p.data,'$.skill[0]')), min(json_extract(p.data,'$.skill[0]')) FROM players p JOIN teams t ON t.id=p.team WHERE t.div=?""", (d,)).fetchone()
        assert (top, low) == (100, 0)


def season(bump=0):
    """Twenty teams, ten weeks. `bump` changes only the final week's scores."""
    rows, r = [], np.random.default_rng(1)
    for w in range(10):
        order = r.permutation(20)
        for k in range(10):
            rows.append((w * 10 + k, dt.date(2026, 11, 1) + dt.timedelta(7 * w), f"t{order[k]}", f"t{order[k + 10]}", int(70 + r.integers(-9, 9)) + (bump if w == 9 else 0), 68, "F"))
    return pl.DataFrame(rows, schema=["id", "date", "home", "away", "hs", "as_", "state"], orient="row")


def test_lower_division_predictions_only_use_earlier_games():
    div = {f"t{i}": 2 for i in range(20)}
    a, end_a = lower.walk(2027, season(), div, lower.START)
    b, end_b = lower.walk(2027, season(40), div, lower.START)
    assert np.array_equal(a["r_margin"], b["r_margin"])  # the last week's results never reach its own predictions
    assert end_a["teams"] != end_b["teams"]              # but they do move the ratings afterward


def test_box_lines_and_player_names():
    side = lambda i, *p: {"teamId": i, "playerStats": [dict(firstName=f, lastName=l, minutesPlayed=m, points=x, starter=True, number=3) for f, l, m, x in p]}
    box = {"teams": [{"teamId": "7", "seoname": "a", "color": "#ABCDEF"}, {"teamId": "8", "seoname": "b"}],
           "teamBoxscore": [side(7, ("J.D.", "Smith Jr.", "31:30", "12"), ("", "TEAM", "0", "2")), side(8)]}
    teams, lines = ncaa.parse_box(box)
    assert teams[0][3] == "abcdef" and len(lines) == 1 and lines[0][6:8] == (31.5, 12.0)
    assert ncaa.parse_box({"teams": box["teams"], "teamBoxscore": [side(7), side(8)]}) is None
    assert ncaa.player_key("J.D. Smith Jr.") == ncaa.player_key("JD Smith") == "jd smith"
    assert ncaa.PLAYER_BASE < ncaa.player_id(1, "jd smith") < 2 ** 53


def test_school_site_boxes():
    row = lambda *c: "<tr>" + "".join(f"<td>{x}</td>" for x in c) + "</tr>"
    sidearm = lambda *rows: "<table>" + row("##", "Player", "GS", "MIN", "FG", "3PT", "FT", "ORB-DRB", "REB", "PF", "A", "TO", "BLK", "STL", "PTS") + "".join(rows) + "</table>"
    page = "<html>" + sidearm(row("02", "02 <a class='boxscore_player_link'>Mora, Julian</a>", "*", 35, "5-11", "4-6", "6-6", "1-2", 3, 2, 2, 1, 0, 3, 20),
                              row("TM", "TM Team", "", "", "0-0", "0-0", "0-0", "2-4", 6, 0, 0, 2, 0, 0, 0)) + sidearm(row("1", "SMITH,JOE", "", 9, "1-2", "0-0", "0-0", "0-1", 1, 0, 0, 0, 0, 0, 2)) + "</html>"
    sides = campus.parse_box(page)
    us = campus.pick(sides, 20, 2)
    assert len(us) == 1 and (us[0]["name"], us[0]["num"], us[0]["starter"], us[0]["tpa"], us[0]["orb"], us[0]["pts"]) == ("Julian Mora", "2", 1, 6, 1, 20)
    assert campus.pick(sides, 2, 20)[0]["name"] == "Joe Smith"
    assert campus.pick(sides + sides, 20, 2) == us  # halves listed after the full game
    roster = "<table>" + row("#", "Name", "Name", "Pos.", "Yr.") + row("0", "No.: 0", "Trey", "Wilson III", "Pos.: G", "Yr.: 2nd") + "</table>"
    assert campus.parse_roster(roster) == {"trey wilson": ("G", "Sophomore")}
    assert campus.pick(sides, 21, 2) is None  # a box that does not add up to the final score is not used
    presto = "<table>" + row("Player", "MIN", "FGM-A", "3PM-A", "FTM-A", "OREB", "DREB", "REB", "AST", "STL", "BLK", "TO", "PF", "PTS") + row("STARTERS") \
        + row("15 - <a class='player-name'>Jack Swider</a> - F", 38, "2-6", "2-6", "2-2", 2, 6, 8, 2, 1, 2, 2, 3, 8) + row("RESERVES") + row("3 - <a class='player-name'>Al Ito</a> - G", 5, "0-1", "0-0", "0-0", 0, 0, 0, 0, 0, 0, 0, 0, 0) + "</table>"
    a, b = campus.parse_box(presto)[0]
    assert (a["pos"], a["starter"], a["orb"], a["ast"], b["starter"]) == ("F", 1, 2, 2, 0)


def test_school_links_stay_on_the_school_site():
    base = "https://school.edu"
    link = lambda h: f"<a href='{h}' aria-label='Box score on November 9, 2026'>x</a>"
    good = ["/sports/mens-basketball/stats/a/boxscore/1", "https://www.school.edu/boxscore/2"]
    bad = ["http://127.0.0.1:9999/x/boxscore/3", "https://other.example/boxscore/4", "http://school.edu/boxscore/5", "https://school.edu.other.example/boxscore/6"]
    assert len(campus.parse_schedule("<html>" + "".join(map(link, good + bad)) + "</html>", base)) == 2


def test_work_on_finished_seasons_is_redone_only_when_an_input_changes(tmp_path, monkeypatch):
    monkeypatch.setattr(state, "MODELS", tmp_path / "models")
    f, runs = tmp_path / "a.parquet", []
    make = lambda: runs.append(1) or len(runs)
    f.write_bytes(b"one")
    assert [state.once("x", [f], [state], make) for _ in range(2)] == [1, 1]
    f.write_bytes(b"two")
    assert state.once("x", [f], [state], make) == 2
    (tmp_path / "models/x.pickle").write_bytes(b"cut sh")
    assert state.once("x", [f], [state], make) == 3


def test_only_one_run_at_a_time(tmp_path, monkeypatch):
    monkeypatch.setattr(state, "HOME", tmp_path)
    with state.only_one() as a, state.only_one() as b:
        assert (a, b) == (True, False)
    with state.only_one() as c:
        assert c


def test_a_failed_download_keeps_the_old_copy_and_the_rest(tmp_path, monkeypatch):
    for k, v in {"HOME": tmp_path, "RAW": tmp_path / "raw", "UNBUILT": tmp_path / "unbuilt", "FILES": {"mbb_schedule": "a", "team_box": "b"}}.items():
        monkeypatch.setattr(sources, k, v)
    monkeypatch.setattr(sources, "spreads", lambda *a, **k: None)
    def fetch(tag, name, dest, force=False):
        if tag == "a" and force:
            raise sources.requests.ConnectionError("down")
        return force
    monkeypatch.setattr(sources, "fetch", fetch)
    try:
        sources.refresh(); raise AssertionError("a file that never existed must stop the run")
    except sources.requests.ConnectionError:
        pass
    (tmp_path / "raw").mkdir(); sources.path("mbb_schedule", sources.SEASON).write_bytes(b"old")
    assert sources.refresh() == [f"team_box_{sources.SEASON}"]


def test_the_same_file_uploaded_again_is_not_a_change(tmp_path, monkeypatch):
    import io
    raw = tmp_path / "raw"
    monkeypatch.setattr(sources, "HOME", tmp_path); monkeypatch.setattr(sources, "RAW", raw); monkeypatch.setattr(sources, "UNBUILT", tmp_path / "unbuilt")
    body = io.BytesIO(); pl.DataFrame({"a": [1]}).write_parquet(body)
    class Reply:
        status_code, headers = 200, {"ETag": "new"}
        def __init__(self): self.raw = io.BytesIO(body.getvalue())
        def __enter__(self): return self
        def __exit__(self, *a): pass
        def raise_for_status(self): pass
    monkeypatch.setattr(sources.requests, "get", lambda *a, **k: Reply())
    dest = raw / "x_2027.parquet"
    assert sources.fetch("t", dest.name, dest, force=True) and sources.UNBUILT.exists()
    sources.UNBUILT.unlink()
    assert not sources.fetch("t", dest.name, dest, force=True) and not sources.UNBUILT.exists()


def test_hexagons_find_the_nearest_centre():
    r = np.random.default_rng(3); x, y = r.uniform(-25, 25, 500), r.uniform(-5.25, 30, 500)
    at = shots._centres(shots._hexes(x, y)) - [25, 5.25]
    assert np.hypot(at[:, 0] - x, at[:, 1] - y).max() <= shots.HEX_W / 3 ** 0.5 + 1e-9
