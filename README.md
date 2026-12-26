# Hoops

Men's college basketball picks, matchups and scouting for coaches and fans, across NCAA Divisions I, II and III. It runs on one Mac and is reachable only over Tailscale. A phone app uses the same data.

- **Games**: every game on the schedule with a predicted score, a win chance and the DraftKings line. Pick winners, build a streak and see how you do against the model.
- **Matchup**: where each team has the edge, who to guard, projected player lines and a clock that moves the win chance.
- **Next shot**: where each player is likely to shoot from next, given the shot clock, score and last shot.
- **Heat map**: every shot in two-foot hexagons, for this season and up to five earlier ones (Division I).
- **Skill set**: six skills on a radar, each out of 100 against rotation players in the same division.
- **Lineup lab**: which five to put on the floor, with an estimate for groups that have never played together.
- **Vs Vegas**: how the model has done against the closing line, week by week.

There are no play-by-play pages, and no play-by-play is stored in the app. The database holds summaries only: teams, games, player-game lines, shot counts per area of the floor and lineup estimates, about 20 MB in all.

## Run it

```bash
uv sync
scripts/install-mac.sh             # build, start at login, refresh every 3 hours, serve on Tailscale
scripts/web.sh                     # after changing the site: rebuild and restart it
scripts/hoops-url.sh               # print the private address
scripts/mobile.sh                  # phone app: scan the code with Expo Go (phone must be on Tailscale)
scripts/install-mac.sh uninstall   # stop everything above
```

For development: `python -m hoops refresh` updates the data, `cd web && npm run dev` runs the site.

A refresh runs one at a time. If a source is down it keeps the last copy and carries on, and anything saved but not yet built is picked up by the next run. Models trained on finished seasons are kept in `.local/hoops/models` and refitted only when their input files, code or libraries change; delete that folder to refit from scratch. The site answers only to `localhost` and `*.ts.net` names.

| Folder | What is in it |
|---|---|
| `hoops/` | Python: downloads, models, and the build of `data/hoops.sqlite3` |
| `shared/` | TypeScript used by both apps, including the next-shot and lineup maths |
| `web/` | Next.js site |
| `mobile/` | Expo app for iPhone and Android |

## How good are the predictions?

Settings were chosen on seasons 2021 to 2025. The 2025–26 season and this season were kept aside for testing, and every prediction uses only games played before it. Measured December 22, 2026, on games that had a line:

| Test | Model | Vegas |
|---|---:|---:|
| 2025–26 average miss, points (4,759 games) | 8.96 | **8.86** |
| 2026–27 so far (2,142 games) | 9.77 | **9.37** |
| 2025–26 winners picked | **71.0%** | 70.8% |
| 2026–27 winners picked | **75.0%** | 74.9% |
| Picks against the spread, 2025–26 and 2026–27 | 51.2% and 48.8% | 52.4% needed to break even |

Vegas is still a little closer, and the model is not a way to beat the spread. The previous model missed by 10.39 points on all 2025–26 games; this one misses by 9.11.

- **Next shot**: names the right spot, out of eight, 33% of the time. Always guessing the most common spot gets 27%.
- **Lineups**: fit on games through December 4, then checked on later games. Groups the model preferred did about 2.6 points per 100 possessions better (range 0.9 to 4.4). Trust the order more than the exact number.

### Divisions II and III

These ratings use final scores only, because that is all past seasons have. Settings were chosen on 2025–26, and this season is the test. Sportsbooks post no lines here, so the comparison is with always taking the home team.

| 2026–27 through December 23 | Games | Winners picked | Home team won | Average miss |
|---|---:|---:|---:|---:|
| Division II | 1,524 | 69.3% | 57.2% | 9.9 |
| Division III | 1,967 | 72.6% | 56.5% | 10.4 |

What these divisions do not have: player photos, heights, shot locations, lineups, or betting lines. The feed has no player ids either, so a player is a name on a team and does not carry over a transfer. NCAA.com publishes no player stats for 15 schools that recently joined, so [`hoops/campus.py`](hoops/campus.py) reads those from each school's own athletics site: one page per finished game, waiting the 10 or 30 seconds between pages that the sites ask for, and only when both teams' player points add up to the final score. NAIA schools appear only as opponents.

Data comes from [SportsDataverse](https://github.com/sportsdataverse) releases (CC BY 4.0), including DraftKings lines. Division II and III schedules and box scores come from the data service behind NCAA.com's scoreboard (`hoops/ncaa.py`). It is not a documented API and could change without notice; if it does, Division I keeps refreshing on its own.

School logos and player photos come from ESPN's image server, and Division II and III logos from NCAA.com. Each is fetched once, shrunk and kept in `data/img/`, which is not committed. They belong to their owners: check the rights before making the site public.

GitHub Actions is turned off for this repository. Nothing here deploys to Cloudflare.

---

# Older site: Silvermine Basketball Data Desk

Everything below describes the earlier publication in `frontend/` and `worker/`. The Hoops app does not use it.

College sports statistics, scouting and recruiting research from Silvermine.

**Live:** https://bball.silvermine.dev

The publication covers football, men’s college basketball and women’s college basketball with a Next.js frontend, Python bulk-data pipelines, independent forecast models and Cloudflare D1 storage. Native basketball pages now include 2026–27 forecasts, efficiency ratings, player statistics, impact rankings and roster observations. The site RSS feed also carries permitted publisher-wire headlines with original links and NCAA division scope.

Cloudflare uses four stores: `bball-football-v1` holds the high-volume football research archive, `bball-silvermine` keeps native scouting and compatibility tables, `bball-research-v2` holds basketball research datasets, both sports’ append-only forecast ledger, market evidence and immutable brief-archive metadata, and `bball-ncaa-box-v1` holds the high-volume NCAA player-game archive. The Worker’s `FOOTBALL_DB` and `NCAA_BOX_DB` bindings keep those large archives out of the shared stores while preserving the same public APIs. This keeps scheduled research refreshes independent of the legacy stores’ size ceilings.

## Football

| Tool | Route | What it does |
|---|---|---|
| Football desk | `/football/` | Upcoming games, model context, national ratings and journal |
| Matchups | `/football/matchups/` | Search by team/conference/week; current D1-backed projected scores, win estimates and uncertainty with a static evidence fallback |
| Player index | `/football/players/` | Search imported players; shareable season, role, division and qualification slices with offensive EPA rankings |
| Recruiting and rosters | `/football/recruiting/` | Search source-listed 2025–26 rosters, recruiting commitments, team talent and returning production with stable IDs, raw fields and release receipts |
| NCAA leaders | `/football/ncaa-leaders/` | Source-native NCAA player/game leaderboards for passing, rushing, receiving, defense, kicking and punt returns, with season archive pages from 2020 onward |
| Player careers | `/football/careers/` | Search 35,834 identified source athletes across nine seasons, compare category-specific career EPA and workload, and follow each team trail |
| Player game logs | `/football/player/?id=…&season=2025` | Exact-ID season production summary, EPA ranks, box-category coverage and raw source rows from Cloudflare D1 |
| Power ratings | `/football/ratings/` | Independent opponent-adjusted ridge team ratings |
| Defense and specialist leaders | `/football/events/` | Browse game evidence or group sacks, turnovers, kicking, punting and returns by source name/team |
| Model notebook | `/football/methodology/` | Holdout results, source receipts, missing coverage and limitations |
| Learning guide | `/football/learn/` | Plain-language explanations of EPA, success rate, team efficiency, forecasts and source coverage |
| Journal | `/blog/` | Generated matchup briefs and original statistical field guides |

The current football archive contains **18,758 schedule records** across 2022–26, **87,661 current model player box-score rows**, **1,015,076 NCAA-derived player-game rows across 2013–25**, **120,255 name-attributed defensive and specialist events**, and **788 current-season FBS schedule records**, of which **710 have a primary forecast**. Coverage is not a complete roster census. The independent 2025 test scored 784 games at **65.4% winner accuracy** and **14.24-point margin MAE**. No prospective betting advantage is claimed: the legacy imported betting archive has zero verified pregame line observations, while the separate ESPN Summary capture records only future rows that pass exact-ID and pregame-clock checks.

See [football architecture, source policy, model design, refresh workflow and remaining scope](docs/FOOTBALL.md).

## Basketball

| Tool | Route | What it does |
|---|---|---|
| Basketball desk | `/basketball/` | Upcoming forecasts, ratings and research coverage |
| Coach's desk | `/basketball/coach/` | One-page staff brief with the next slate, decision lanes, model holdout context and national recruiting workload radar |
| Matchups | `/basketball/matchups/` | 1,579 primary forecasts plus 50 labeled cold-start estimates for 2026–27, with score ranges, adjusted Four Factor lenses, dated publisher context and matchup briefs |
| Efficiency ratings | `/basketball/ratings/` | 366 independently rated teams, tempo, schedule strength and opponent-adjusted four factors |
| Boutique model archive | `/basketball/boutique/` | Attributed publisher adjusted team ratings and player Box Plus/Minus across 2005–06 through 2025–26, with model comparison context |
| Lineup lab | `/basketball/lineups/` | NCAA-derived five-player lineup combinations with possession thresholds, offensive/defensive ratings and net performance |
| Five-v-five matchup archive | `/basketball/matchup-stints/` | Search 1.53 million source stint rows aggregated into high-volume five-player versus five-player pairs across 2018–19 through 2025–26 |
| Program dossiers | `/basketball/programs/` | 366 programs with historical splits, game trends, player workloads and film questions |
| Matchup workbench | `/basketball/compare/` | Any two rated programs, transparent model-term decomposition, venue scenarios, historical factors and source-listed roster movement |
| Forecast lab | `/basketball/forecast-lab/` | Sort the 2026–27 slate by model confidence, uncertainty or roster-scenario disagreement; compare verified quotes when available or keep shareable browser-only manual market notes |
| Schedule clocks | `/api/basketball/research/schedule-times?season=2027&meta=1` | Exact-ID ESPN scoreboard observations showing which upcoming tips are source-confirmed versus date-only/TBD |
| Market archive | `/research/markets/?sport=basketball` | Inspect retained basketball and football lines with provider, bookmaker, capture time and the evidence gates used for model comparisons |
| Shooting lab | `/basketball/shooting/` | 1.45 million recorded attempts across 2024–25 and 2025–26, player/program shot maps and box-score reconciliation |
| Player statistics | `/basketball/players/` | 9,990 player/team entries, shareable ranking filters, workload filters and D1 game logs |
| Player source profiles | `/basketball/player/?id=…` | ESPN-derived identity, position, size, experience and status context across 24 seasons, with publisher season/game rows and release receipts |
| ESPN prospect dossiers | `/basketball/recruiting/prospect/?season=…&id=…` | Exact-ID source-attributed recruiting rank, grade, position ranks, commitment, school and hometown context |
| Player ID crosswalk | `/basketball/crosswalk/` | Search 2025–26 SportsDataverse ESPN/Fox/Yahoo identifiers with publisher match confidence and source receipt |
| Player profile browser | `/basketball/player-profiles/` | Search the complete legal source-profile archive by season, position, status or player ID; share filtered profile links and jump to dated evidence |
| NCAA player box archive | `/basketball/ncaa-player-box/` | Browse NCAA-derived game-level rows across 2010–11 through 2025–26 with shooting splits, playmaking context and a season-scoped integrity audit in the separate NCAA ID namespace |
| NCAA player cards | `/basketball/ncaa-player/` | Open one source-native NCAA ID across season production, live multi-metric ranking placement, shot profile, roster/high-school context, RAPM and recent game evidence |
| NCAA player comparison | `/basketball/ncaa-compare/` | Find players by name or program, then compare up to three exact NCAA source IDs across production, shooting, roster context and impact |
| NCAA player rankings | `/basketball/ncaa-rankings/` | Rank current NCAA-derived player/team rows by scoring, rebounding, playmaking, defense, fouls or shooting efficiency with configurable game, minute, position and class filters |
| NCAA historical leaderboard | `/basketball/ncaa-careers/` | Compare NCAA player-season rows across a selectable historical window with workload, exact source-roster class and position filters |
| NCAA roster intel | `/basketball/ncaa-rosters/` | Search NCAA roster records by class, position, size, hometown and high school; compare program-level source-ID continuity across adjacent releases |
| NCAA game context | `/basketball/game-context/` | Inspect retained ESPN game-day roster status (starters, active and DNP flags) and officiating assignments across 2003–04 through 2025–26, with source receipts |
| High-school pipeline | `/basketball/ncaa-high-schools/` | Aggregate source roster rows by high school, programs represented and recorded college production, with links back to the evidence rows |
| NCAA shooting profiles | `/basketball/ncaa-shooting/` | Compare NCAA-derived shot volume, zone efficiency and average distance by player/team across 2019–26 |
| Publisher stat browser | `/basketball/source-stats/` | Search all 44 retained source-defined player-season fields across the available 2024–25 and 2025–26 releases, with D1-backed pagination and CSV export |
| Team stat browser | `/basketball/team-stats/` | Search 45 attributed aggregate team-season fields across 2023–24 through 2025–26, with source display values, pagination and CSV export |
| NCAA team box archive | `/basketball/ncaa-team-box/` | Compare recomputed efficiency, tempo and Four Factor profiles for 341–365 source teams across 17 seasons, with source totals and CSV export |
| Player impact | `/basketball/impact/` | Publisher NCAA RAPM, kept in its own identity namespace |
| Within-team RAPM | `/basketball/impact/within-team/` | Compare source-published within-team player impact across 17 seasons with team possession samples |
| NCAA leaderboards | `/basketball/ncaa/` | Robots-respecting NCAA final national player-stat snapshots across D-I/D-II/D-III |
| Roster observations | `/basketball/recruiting/` | Searchable publisher recruiting wire plus dated school evidence, an all-354-program coverage map and clearly marked unconfirmed future listings |
| National prospect board | `/basketball/recruiting/` | Search the live ESPN 2025–30 men's basketball classes by rank, grade, position, commitment and destination, with exact source IDs and prospect-card links |
| Authorized recruiting feeds | `/basketball/recruiting/` | Coverage-only status for licensed CSV imports and the optional server-side CollegeBasketballData portal/player/team connector; provider payloads stay private in D1 |
| Roster impact lab | `/basketball/roster-lab/` | Compare returning workload, position continuity, class-year workload, incoming prior minutes, source-reported roster shape, efficiency rating and 2026–27 schedule coverage across source-listed programs |
| Press room | `/basketball/pressroom/` | Model-generated story angles for upcoming games, with links to evidence |
| Publisher news | `/basketball/news/` | Search retained ESPN and NCAA.com Division I–III basketball headlines with publisher, division, date, source links and CSV export |
| Model notebook | `/basketball/model/` | Disjoint fitting, calibration and test windows, metrics and source receipts |
| Scouting archive | `/basketball/scout/` | Native program dossier index and legacy-compatible dossier links |

The independent 2025–26 test scored 5,734 games at **67.2% winner accuracy** and **10.39-point margin MAE**. The weekly evaluation desk also publishes independent 2023–24 and 2024–25 transitions, with downloadable rows and fit evidence for all three dated tests. The historical player archive retains **3.68 million identified box-score rows** across 24 seasons. The nominal 80% margin interval covered **79.0%** of test outcomes. These retrospective results do not establish a betting advantage. Future roster listings are unconfirmed; roster absence does not imply departure.

Existing basketball URLs such as `/scout/333` redirect to the native `/basketball/scout/333/` dossier aliases. Native pages replace the old desk, player index, recruiting landing page, scouting archive, rankings, team, game and press indexes; game-planning and other remaining archive tools use the preserved application.

## Women’s basketball

The women’s desk is a separate sport edition, never a men’s fallback. It publishes observed player production, game-box aggregates, team source fields, shot-location profiles, player rankings, team ratings, upcoming games and an independently fit 2026–27 forecast. The current women’s model contains **2,283 upcoming forecasts** (2,207 primary and 76 cold-start rows), with **5,897 held-out 2026 games** and **17,339 calibration games** retained in the publication artifact. Women’s Division II and III rows remain explicit intake boundaries until a retained release supplies division labels and stable identities; no rows are inferred from school names or conference names.

Open the women’s desk at `/basketball/?gender=women&division=1`; the shared sport tabs preserve the same Teams, Players, Recruiting, Games, Predictions, Learn, Rankings and Division workflow.
The Women’s Division tab routes D1 to forecast readiness and D2/D3 to the source-native lower-division stat and intake desk at `/basketball/wbb-readiness/?gender=women&division=2` or `3`.

See [basketball architecture, source policy, model design and refresh workflow](docs/BASKETBALL.md).

See [program scouting definitions and publishing workflow](docs/BASKETBALL_SCOUTING.md) for pooled Four Factors, workload estimates and scenario-model parity checks.

See [shooting evidence, source coverage and Cloudflare storage](docs/BASKETBALL_SHOOTING.md) for play-by-play shot analysis.

## Forecast record

The [prospective scorecard](https://bball.silvermine.dev/research/scorecard/) preserves original football and basketball predictions, explains exclusions and links to D1-backed game histories. The ledger contains 2,323 forecasted games, of which 411 have confirmed starts. The [immutable reading archive](https://bball.silvermine.dev/research/briefs/) preserves each captured brief version separately. No prospective result or market advantage is claimed before qualifying games settle.

The [historical market archive](https://bball.silvermine.dev/research/markets/) exposes retained football market observations with matchup, source and capture-time context. Select the current 2026 season to inspect prospective ESPN Summary captures alongside the legacy archive; each row retains its provider, bookmaker, exact game ID and capture clock, and the timing policy keeps unsupported rows out of model comparison.

The [coverage desk](https://bball.silvermine.dev/research/coverage/) gathers current source editions, player/recruiting counts, model holdouts, forecast clocks and explicit source limitations in one dated view.

A credential-driven The Odds API connector records bookmaker updates and capture times, rejects ambiguous game matches and supports matched-game market comparisons. No odds credential is currently configured. See [the ledger protocol, source policy and publishing commands](docs/RESEARCH_LEDGER.md).

## Architecture

```text
ncaa_scraper/ncaa_scraper/
  football_sources.py     Attributed SportsDataverse bulk downloads and receipts
  football.py             Normalization, player rankings, artifacts and D1 export
  football_model.py       Ridge forecasts and temporal holdout evaluation
  basketball_sources.py   Basketball bulk-release catalog
  basketball.py           Basketball ingestion, rankings, rosters and D1 export
  basketball_standings.py  Compact source-native standings archive
  basketball_model.py     Possession efficiency model and independent calibration
  cbbd_recruiting.py      Key-gated authorized recruiting API intake with private receipts
  cbbd_lines.py           Key-gated CBBD pregame moneyline importer for the ledger
  basketball_matchups.py  Source-derived five-v-five matchup stint archive
  basketball_within_impact.py  NCAA within-team RAPM archive
  basketball_ncaa_team_box.py  NCAA season team-box profiles and recomputed rates
  analytics.py            Existing basketball analytics artifacts
  news_rss.py             Permitted ESPN/NCAA RSS context feed parser
  fetcher.py              NCAA cache reader with enforced robots checks
  market_csv.py           Fail-closed importer for licensed provider exports

frontend/app/             Next.js publication pages
frontend/src/             Preserved TanStack basketball application
frontend/public/data/     Generated public statistics and model artifacts
worker/                   Hono API, D1 schema and Cloudflare asset hosting
scripts/cloudflare.py     Wrangler wrapper using ~/.env credentials
scripts/publish-football.py  Manual refresh, validation, D1 sync and deployment
.local/                   Ignored source cache, football database and run logs
```

## Develop

```bash
npm --prefix frontend install
npm --prefix worker install
npm --prefix frontend run dev       # Next.js development on :3000
npm --prefix worker run dev         # API on :8787
npm --prefix frontend run build     # Next.js + preserved basketball -> dist/client
```

The static publication pages load committed data artifacts. Player logs require the Worker API on the same origin; the deployment serves both. For an integrated local preview, build the site and use Wrangler against seeded local D1:

```bash
cd worker
npx wrangler d1 execute bball-silvermine --local --file migrations/0008_football.sql
npx wrangler d1 execute bball-silvermine --local --file ../.local/football.sql
npm run dev
```

## Refresh and publish

```bash
# Download attributed releases if uncached, normalize and train
PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.football --sql .local/football.sql

# Model and ingestion checks
PYTHONPATH=ncaa_scraper .venv/bin/python -m unittest discover -s ncaa_scraper/tests -p 'test_football.py'

# Full refresh, validation, D1 synchronization and deployment
.venv/bin/python scripts/publish-football.py
.venv/bin/python scripts/publish-basketball.py
# Refresh the permitted ESPN basketball headline wire on its own
.venv/bin/python scripts/refresh-news-rss.py
```

Cloudflare credentials are read from process environment or `CF_API_TOKEN_ACCOUNT` and `CF_ACCOUNT_ID` in `~/.env`; secrets never enter client code. The former serialized daily GitHub Actions refresh is retained in [`.github/workflows-disabled/refresh-research.yml`](.github/workflows-disabled/refresh-research.yml) for auditability, but is currently disabled. It requires repository secrets `CF_ACCOUNT_ID` and `CF_API_TOKEN_ACCOUNT`; a manual run can select one sport and optionally use `THE_ODDS_API_KEY` for a licensed odds snapshot. Each successful deployment captures immutable matchup reading metadata in the research D1 and its content in R2. The legacy football/scouting store is no longer used for research refresh writes.

The scheduled basketball job uses an incremental D1 maintenance export: it refreshes the newest source seasons and preserves the complete historical archive already stored in Cloudflare. GitHub Actions also caches the attributed release bytes, so historical files can be reused without another upstream request. This avoids replaying millions of unchanged rows and keeps the daily job inside D1 storage limits. The workflow’s `full_d1_rebuild` dispatch option, or a local run with `BASKETBALL_D1_INCREMENTAL` unset, is reserved for an empty-database bootstrap or deliberate historical repair.

## Data policy

Football and native basketball data come from the [SportsDataverse release store](https://github.com/sportsdataverse/sportsdataverse-data), which labels its datasets [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Attribution and per-download provenance are retained. We normalize records, calculate rankings and fit an independent score model.

Direct ESPN automated fetching is disabled because source terms restrict extraction and model training. NCAA requests must pass robots checks; the current source policy disallows crawling. Cached basketball data remains available. Source restrictions are never bypassed with stealth browsers or proxy rotation.

The recruiting wire uses published ESPN and NCAA.com men’s-basketball RSS feeds for publisher context. NCAA Division I, II and III feeds are retained with their feed scope. Only each supplied headline, summary and article URL are retained, with publisher attribution; linked article pages are not fetched or rewritten.
