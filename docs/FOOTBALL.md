# Football data and forecasting

The football-first publication is built in **Next.js 16**, React and Tailwind, statically exported to Cloudflare Workers Assets. Structured source records, model versions, forecasts and market observations are stored in **Cloudflare D1**. Football research uses the dedicated `bball-football-v1` database; the legacy `bball-silvermine` store keeps shared authentication, scouting and compatibility tables. This split keeps the high-volume football archive below D1's per-database size limit while preserving the same public API routes. The plain-language [football learning guide](/football/learn/) maps the raw source archive to EPA, team efficiency, forecast and matchup questions. Native basketball forecasts and research pages now start at `/basketball/`; the preserved TanStack shell is retained only for archived compatibility links. See [basketball documentation](BASKETBALL.md).

## Published data edition

The live football archive contains 37,820 schedule records, 709,608 player box-score rows, 1,015,076 NCAA-derived player-game rows, 51,524 season-roster rows and 8,624 recruiting rows across the retained editions. Coverage spans multiple divisions. The production/live API model is FBS-vs-FBS. The receipt-backed matchup archive also publishes a separately trained exact-FCS static score cohort plus exact-division D2 and D3 score models when each division clears its dated-history gates; the FCS cohort stays separate from the primary API model so model lineage cannot be mixed. This is **not** a complete roster census, and source row counts are not unique-athlete counts.

The live edition uses a five-season schedule window and excludes older retained history from the production fit. The September 22, 2026 model edition covers 604 upcoming FBS forecasts from 2,610 current-season schedule rows; 2,006 rows are outside the trained FBS field. Its fixed 2025 holdout covers 784 games and excludes 24 games involving unseen teams. Probability-pick accuracy is 65.43%; margin-pick accuracy is 66.20%. Margin MAE is 14.24 points, margin RMSE 17.99 and total MAE 12.98. A constant home-margin baseline has 15.99-point MAE on the same games. These are retrospective baseline results, not proof of market advantage.

The current football scorecard keeps 604 rows for the active model edition. A September 21 capture retained 1,447 pregame market observations in the live archive and linked 49 upcoming games to at least one exact-ID spread, total or moneyline comparison. These are capture-clock observations from ESPN Summary pickcenter responses, not verified closing lines.

The same edition retains 1,015,076 NCAA-derived player game rows across 2013–2025 (53,479 in 2013, 53,994 in 2014, 52,049 in 2015, 52,461 in 2016, 52,610 in 2017, 53,258 in 2018, 55,330 in 2019, 28,405 in 2020, 53,545 in 2021, 56,840 in 2022, 236,492 in 2023, 59,781 in 2024 and 206,832 in 2025). These records expand source evidence and search coverage; their names are not stable athlete identities and they do not enter the FBS forecast fit.

The v2 change separates probability and interval calibration from the test season. Brier score is 0.211391, log loss 0.610242, and the nominal 80% margin range covers 80.61% of the test outcomes. Point forecasts and score-model errors are unchanged from v1 on this source edition. Probability-pick accuracy is lower than the margin-pick accuracy; no improvement in winner selection is claimed.

## Sources and collection policy

- Bulk files are downloaded from the [SportsDataverse release store](https://github.com/sportsdataverse/sportsdataverse-data). Its README labels datasets **CC BY 4.0**; retain attribution, license link and a description of changes. Source licenses do not independently verify every upstream right.
- Publisher-provided source data includes ESPN and CollegeFootballData-derived records. We do not fetch those providers directly in this pipeline.
- The separate `ncaa_mfb_player_stats` release supplies NCAA-derived player game rows for 2013–2025. Silvermine retains its full source fields in the `ncaa_player_stats` namespace and uses the ESPN game ID when present for schedule context. The release has player names, team IDs and contest IDs but no stable athlete ID; those rows are searchable source evidence only and never join to ESPN player careers by name.
- `stats.ncaa.org/robots.txt` disallows crawling. The NCAA fetcher now checks robots and stops; its previous browser/stealth fallback was removed. Existing cached pages remain readable.
- [ESPN/Disney terms](https://disneytermsofuse.com/english/) restrict automated extraction and model training. Direct ESPN fetching is disabled. Re-enabling it requires an appropriate source license, not merely a working URL.
- Downloads use an identified user agent, one request per second, conditional ETags, durable local caches, bounded retries and immediate stops on 401/403. Long rate-limit pauses abort the run for later retry.
- Each receipt records dataset, season, source URL, retrieval time, last-modified value, ETag and SHA-256. No raw credentials are logged or committed.
- Every nonempty imported stat column is retained, including unknown `stat_1`–`stat_5` columns. Unmapped labels are never guessed. Missing values remain missing.
- Defense and specialist advanced rows lacking stable player IDs are retained but never linked by name alone.

## Model design

`football_model.py` fits separate ridge regressions for home margin and game total. Features are intercept, non-neutral venue, and team indicators. The margin uses opposite team signs; the total uses additive team effects. Team regularization is fixed at 12 and 24, home-field regularization at 2; intercepts are unpenalized. Training weights decay by 0.65 per season.

The v2 procedure has three temporal windows:

1. Fit initial score coefficients on 2022–2023.
2. Predict 2024: 787 scored games, 11 unseen-team games excluded. Fit a logistic home-win curve on the binary outcomes (`intercept = 0.03536320733907593`, `margin slope = 0.08705446509617575`, L2 penalty 0.01). Both outcomes and at least 100 binary games are required. The 80th percentile of absolute raw-margin errors sets a symmetric half-width of 23.767887135829675 points, using NumPy's linear quantile interpolation.
3. Refit score coefficients on 2022–2024 and evaluate 2025 with that earlier probability curve and range width frozen. Production then refits score coefficients on all eligible completed games through its current cutoff, retaining the same calibration.

No 2025 outcomes enter evaluation coefficients, probability calibration or interval calibration. Tests perturb all 2025 outcomes and verify the calibration and evaluation coefficients cannot change. The fixed choices were not tuned against the 2025 results. The procedure is retrospective: it was designed after that season and source corrections may postdate games.

Probability picks choose home at a displayed probability of at least 50%; margin picks choose home above zero raw margin. The logistic intercept can shift the winner threshold near an even matchup. Binary metrics omit tied finals. Brier, log loss and reliability bins use four-decimal displayed probabilities (log/Brier inputs are clipped to `[1e-6,1-1e-6]`); interval coverage tests inclusive one-decimal displayed endpoints. Score errors use full-precision predictions. The empirical range is not a guarantee of future coverage. Brier and log loss measure overall probabilistic performance, not calibration alone; see [scikit-learn's calibration documentation](https://scikit-learn.org/stable/modules/calibration.html).

`/football/methodology/` displays the three windows, metrics, a reliability chart and all ten bins with sample counts. `/data/football/validation.json` contains calibration/test game records, raw predictions, displayed test forecasts, training IDs, excluded IDs, both fitted coefficient sets, source receipts and the model implementation SHA-256. The D1 artifact manifest records this file's SHA-256; the large file is served through Cloudflare Assets. The JavaScript artifact tests independently reproduce the model predictions, quantile, probability mapping and reported metrics.

V1 artifacts retain their original normal-error/sigma interpretation for exact reproduction. Their sigma came from the 2025 test RMSE, so their probability and range statistics are not a separately calibrated benchmark. All 744 prior published forecasts reproduce unchanged under the compatibility path, and all earlier D1 model, prediction and ledger registration rows are retained. The ledger keeps the earliest eligible registration per game; v2 publication does not reset that selection.

There are no injury, transfer, depth-chart, recruiting, weather or coaching features yet. Unknown teams and non-FBS opponents receive no score estimate.

The football matchup desk now reads the latest registered forecast edition from Cloudflare D1 after the static page loads. `GET /api/football/research/forecasts?season=2026&status=upcoming` exposes bounded, validated pages for the latest model, including a top-level `resolved_model_id`, row model IDs, capture clock, participants and the three persisted forecast values. The resolved ID is the exact edition selected by the query; it is not inferred from the `latest` alias, and an `all` page reports an ID only when every returned row belongs to one edition. This gives market and research consumers an explicit model join key. The browser merges those values into the source-linked cards and falls back to the published asset when the API is unavailable; it never invents a forecast for a game without a static prediction. Completed and future-kickoff filters are applied in D1, and older model rows remain available through the explicit `model` filter.

The primary football landing page uses the same live D1 read for its lead matchup card. It derives the displayed score estimate from the persisted total and home margin, labels the card as a live model estimate, and keeps the bundled forecast as its fallback when the read is unavailable. A separate capture-status line identifies the active model edition and row count so the homepage's first impression has an explicit data clock.

The matchup desk also publishes a **research-only football efficiency challenger**. It uses lagged, three-season team EPA-per-play and yards-per-play rates from the retained advanced team-game records, shrinks sparse teams toward the league prior, and applies a residual correction to the published score-only margin. The challenger is shown beside eligible upcoming games as a margin scenario; it does not change the primary probability, interval, forecast registration or market ledger. The artifact now reports independent 2023, 2024 and 2025 transitions: each correction is fitted only on earlier transition rows, and each table includes the score-only baseline beside challenger MAE/RMSE. Lift is +0.17 points in 2023, −0.09 in 2024 and −0.07 in 2025, so the evidence is mixed and remains a research comparison rather than a betting signal.

## Calibration release verification

The v2 release passed 12 football tests, 12 ledger tests, 23 frontend tests and 15 Worker tests, plus Worker type checking and the combined production build. An independent database audit checked exact temporal cohorts, the fitted logistic gradient, all 744 legacy forecast reproductions, unchanged point forecasts, retained historical rows and the implementation hash. Browser checks covered desktop/mobile layout, chart hydration, the evidence download, a game brief and the forecast guide. The compatibility shell remains a 523 KB JavaScript bundle and no longer copies the research data tree into its temporary Vite output.

Production verification checked byte equality for the model/evidence/ledger assets, methodology, forecast guide, sample brief and homepage, and confirmed the basketball overview was unchanged. Live D1 history retains both v1 and v2 with their original registration clocks. Deployed Worker version: `160e4aaf-c504-4c02-a71e-62b3c6df33fb`.

## Weekly model experiment

The [weekly evaluation](FOOTBALL_EVALUATION.md) now compares two independent dated transitions (2024 and 2025), with 65 historical weekly refits and frozen-field baselines. Across the 2025 holdout, margin MAE falls from 14.24 to 13.64 points and probability-pick accuracy rises from 65.4% to 70.2%; the separate 2024 holdout is published beside it. This retrospective evidence is published separately; it does not replace production forecasts or prospective ledger results.

## Team efficiency

The [efficiency desk](FOOTBALL_EFFICIENCY.md) now exposes all 10,340 retained advanced team-game records across 2020–2026 with 12 play-weighted measures, two-team comparisons, opponent-only FBS filtering and game-level evidence. The historical expansion archives ten additional source releases in R2 and verifies their complete D1 rows. Rates remain descriptive and do not modify forecasts. The research-only challenger now carries a stable feature-state ID, the exact lagged game/team IDs and source-receipt hashes used for each current scenario, plus signed per-feature residual contributions on matchup cards. That evidence explains the challenger margin without changing the primary forecast, probability, interval or market ledger.

## Player rankings

FBS offensive ranks use publisher total EPA separately for passing (minimum 100 plays), rushing (50) and receiving (30). The player board also orders the selected category by total EPA, EPA per play, yards per play, success rate or volume, while showing category games and the source rank. It exports both the visible page and every matching filtered row with source athlete/team IDs, category, volume, EPA and qualification state. These are production ranks, not all-position prospect grades. EPA can overlap between passers and receivers and must not be summed across categories. Players below thresholds remain searchable and unranked. Team affiliations refer to the selected stat season.

The [NCAA player leaders board](/football/ncaa-leaders/) adds season-scoped aggregates from the complete NCAA-derived player-game release for passing, rushing, receiving, defense, kicking and punt returns. It sums the retained counting fields within source name, team ID and category, shows source-row/game denominators, and links back to raw records and the attributed release. Season archive pages cover every release with a supported leader category from 2020 onward; older NCAA rows remain in the raw archive when their source category is not one of the six leaderboard categories. The board deliberately excludes team aggregate rows and never merges names across seasons or teams because the release does not provide a stable athlete ID. These leaders are a source-native triage view, separate from the identified EPA rankings and forecast model.

The player board also shows an **EPA-per-play cohort percentile** beside the source or Silvermine rank. It compares finite observed rates within the selected season, division, category and qualification cohort, keeps ties together, excludes unavailable rates from the denominator and carries the value into CSV exports. It is a descriptive rate context for learning about workload and efficiency; it is not a composite grade, a replacement for the source rank or a forecast input.

`/api/football/players/:id?season=2010&page=0` returns an exact-athlete-ID season summary alongside up to 50 source rows with schedule context for the 17-season 2010–2026 archive. The summary exposes publisher passing, rushing and receiving aggregates (EPA, plays, yards, touchdowns, games and available EPA rank) plus counts of additional box-score categories; separate categories are never added into a composite. `/api/football/coverage` returns authoritative D1 row counts. Public pages read generated static artifacts; player logs and the football matchup forecast rows read D1 directly, with the matchup page retaining its static evidence fallback. The `/football/players/` board preserves season, category, division, search, qualification and page controls in the URL, so a coach can share a specific evaluation slice.
`/api/football/source-stats?dataset=box&season=2025&q=player&page=0` is the bounded raw-source browser for every retained football dataset: player boxes, passing/rushing/receiving aggregates, defensive and specialist events, NCAA-derived player game stats, advanced team rates, team directory rows and the historical market archive. It returns parsed source fields with exact record keys, optional game context and the matching source receipt URL, retrieval clock and SHA-256; `dataset=all` provides a cross-dataset view. Literal search, season, team, game and page filters are validated server-side. The `/football/source-stats/` page makes those records discoverable while preserving the name-only boundary for defense, specialist and NCAA-derived player releases. Its page export includes receipt columns, and its bounded full export walks every matching API page (up to 1,001 pages) with progress feedback; narrow the literal search when a slice exceeds that browser safety limit.

## Defensive and specialist event notebook

`/football/events/` exposes 120,255 name-attributed defensive and specialist records across 2018–2026, including 2025 and the partial 2026 edition. These 18 retained source editions are **not unique athletes**. Every current row joins to its game by game ID and to a participant by team ID. No athlete ID is present, and repeated names are never merged into career totals or linked to player profiles. The football homepage surfaces 2025 sacks and kick-return-yard leaders as source-name/team triage boards, with direct filtered links back to this notebook.

The notebook supports season/type/team/division/name filters, game drilldown, metric sorting in either direction, positive-value filtering, full raw-row inspection, field coverage, source receipts and CSV downloads of the visible page. The Player leaders view groups one selected metric by the exact source name/team label, reports source-record and game counts, and exports the grouped page; it is a triage aggregation, not an athlete identity or a composite grade. The URL preserves browsing filters. Missing metrics remain null; source zeroes and negative yardage are retained. The current 2026 specialist release has no kickoff-return fields, which the field coverage table reports explicitly.

Definitions were checked against [the cfbfastR loader source](https://github.com/sportsdataverse/cfbfastR/blob/master/R/load_espn_cfb.R). `field_goals` counts attempts, not makes; zero `field_goals_yards` can reflect an unparsed distance. `punts_yards` is gross, not net yardage. These releases do not establish total tackles, defensive snaps, field-goal accuracy or complete return opportunities. Grouped leaders preserve the name-only source boundary and should be opened back into game records before personnel conclusions.

The Python builder `ncaa_scraper.football_events` reads the existing football warehouse in read-only mode and normalizes finite numeric metrics while preserving every original source field. It writes a separate ignored `.local/football-events.sqlite3`, a compact public `/data/football/events.json` index, and Cloudflare SQL. Migration `0014_football_events.sql` stores immutable source editions and rows with active-edition pointers. Each edition incorporates source receipts, normalized game context, all rows and the implementation SHA-256. Source row keys are meaningful only within their edition. Refreshes retain previous editions; activation follows row publication.

`GET /api/football/events?dataset=defense&season=2025&sort=sacks&positive=1` returns at most 40 records. Add `view=leaders` to group the selected metric by source player name, team ID and division; leaders require a metric sort and expose source-record/game counts plus the summed metric. Optional `q`, `team`, `game`, `division`, `direction` and zero-based `page` filters are validated and bound. Literal name search uses SQLite's case-insensitive ASCII matching; percent and underscore are literal characters. `edition=football-events-…` pins queries to a retained edition and must match the requested dataset/season. Unknown editions return 404. Count and data queries read the same immutable edition. Metric paths and ordering are allow-listed; numeric nulls sort last in either direction.

```bash
PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.football_events --sql .local/football-events.sql
PYTHONPATH=ncaa_scraper .venv/bin/python -m unittest discover -s ncaa_scraper/tests -p 'test_football_events.py'
.venv/bin/python scripts/sync-football-events.py
```

The full football publisher rebuilds and syncs these event editions after refreshing the underlying sources. The standalone path does not regenerate forecasts or research registrations. The record audit reconciles every source row, numeric field and opponent join; tests also cover missing/zero/negative values, edition retention, SQL replay, validated API filters and safe CSV cells.

The event notebook release passed three Python tests, 20 Worker tests, 26 frontend tests, Worker type checking and the combined production build. The expanded artifact contains 120,255 source rows; each edition is built from the immutable football source rows and retains its receipt evidence. Fractional sack counts and sack yardage remain visible; two-decimal display precision retains every current metric exactly. Live checks compared 12 API result sets—including paging, signed yardage, nulls, literal name search and edition pins—with independently selected local records. Desktop/mobile checks covered filtering, source inspection, game drilldown, CSV downloads, URL reload and fractional yardage. An application-router test covers canonical and trailing-slash API URLs. Deployed Worker version: `29c18e54-b730-4faf-9199-fe3ddeb8d0c4`.

## Market integrity

The legacy SportsDataverse football market archive contains **zero verified pregame observations** because its rows lack bookmaker publication time. The research ledger also captures prospective ESPN Summary pickcenter rows for future 2026 games when exact event/team IDs and a pregame capture clock pass validation. The latest validated capture inspected 120 eligible games, found pickcenter data for 49, accepted 145 market rows and rejected 71 incomplete or invalid rows. ESPN supplies no independent quote-update clock, so these rows remain clearly labeled capture-clock evidence. Observations first collected after kickoff cannot be relabeled as historical pregame quotes or closing lines. No market advantage or prospective betting performance is reported. The site still publishes a separate 2025 retrospective benchmark joining 784 exact game IDs to the fixed preseason holdout: it compares model and archived-line margin/total error and winner picks, labels every row as archive-only, and leaves the prospective scorecard unchanged.

Home spread is negative for a home favorite; model home margin is positive for a home favorite. Their point difference is `model_home_margin + home_spread`. D1 retains prior model and forecast versions and market observations. The [shared research ledger](RESEARCH_LEDGER.md) now registers predictions and implements prospective settlement and matched-game evaluation. Live odds account validation and future real-result scoring remain pending.

## Run and publish

```bash
# Import cached releases (first run downloads), train, generate static JSON and D1 SQL
PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.football --sql .local/football.sql

# Validate source/model integrity
PYTHONPATH=ncaa_scraper .venv/bin/python -m unittest discover -s ncaa_scraper/tests -p 'test_football.py'

# Build Next.js and the preserved basketball SPA
npm --prefix frontend run build

# Full refresh + validation + D1 sync + deployment
.venv/bin/python scripts/publish-football.py
```

The publisher requires requests, numpy and python-dotenv. Cloudflare credentials are read from the process environment or `CF_API_TOKEN_ACCOUNT` / `CF_ACCOUNT_ID` in `~/.env`. They are passed to Wrangler through its environment only. No secrets enter the frontend. Football imports target `bball-football-v1` by default; set `FOOTBALL_D1_DATABASE` for an audited alternate database.

SQL imports replace current schedule/stat snapshots by dataset and season, while keeping historical prediction and market observations. The publisher splits the football export into statement-aligned, bounded remote D1 imports so a transient Cloudflare reset can restart from the scoped deletes without replaying one giant transaction. There are no destructive changes to basketball tables. The local football database is under ignored `.local/`; the existing basketball SQLite database is separate. The Worker selects the dedicated football binding for football routes and falls back to the legacy binding only for local compatibility.

The former serialized daily GitHub Actions refresh is retained in [`.github/workflows-disabled/refresh-research.yml`](../.github/workflows-disabled/refresh-research.yml) for auditability, but is currently disabled. It uses the same publisher, requires `CF_ACCOUNT_ID` and `CF_API_TOKEN_ACCOUNT` repository secrets, and exposes manual sport selection. A successful deployment invokes the immutable brief archive capture. The local `~/.env` workflow remains available for development and audited manual runs.

## Remaining goal scope

- The active basketball pages have migrated to Next.js; the TanStack shell remains only for archived compatibility URLs.
- Continue collecting timestamped basketball roster transitions and independent holdouts before considering any roster feature for the production efficiency baseline.
- Add verified rosters, recruiting records, eligibility and transfers with provenance.
- Extend the football efficiency challenger with more retained historical seasons and evaluate rolling splits and calibration stability before considering any production change.
- Configure and validate the licensed odds connector against a live account; collect pregame observations and evaluate future real finals through the shared ledger.
- Expand stats beyond the available box-score sample, extend historical advanced-team coverage, and document coverage against expected games/players.
- Preserve completed game briefs as an archive and add deeper human-reviewed game analysis.
- The first scheduled refresh completed successfully on September 7, 2026, including validation and combined Cloudflare deployment. Monitor source freshness and expected coverage after each run.

## Historical player expansion

The [historical player archive](FOOTBALL_PLAYER_HISTORY.md) now covers 2010–2026: 693,774 raw player box rows and 119,699 athlete/program/season records. The 17-season catalog excludes 2,146 retained team-placeholder entries from player indexes and exposes per-season source coverage and asset hashes. Defense and specialist events remain a separate name-attributed notebook; they are not joined to athlete profiles without stable source IDs. The active forecast snapshot above is intentionally narrower than this historical archive.

The daily football publisher bootstraps the 2010–2024 schedule and team-directory releases from the same conditional, rate-limited source cache before rebuilding this archive. Those dependency receipts are synchronized to D1 when a remote edition is missing, so a clean GitHub Actions runner can validate and publish historical player rows without depending on a prior forecast-only checkout.

## Matchup notebooks

The [football matchup notebooks](FOOTBALL_BRIEFS.md) add two-sided unit comparisons, prior-season EPA leaders and private film notes to all 744 forecast briefs. Readers can select prior/current team seasons and FBS/all-opponent samples, inspect denominators and source receipts, and open the exact prospective game record. All forecast, statistics and ledger artifacts remain unchanged by this presentation release.

The [coverage desk](/research/coverage/) also performs a read-only live D1 check for football. `GET /api/football/coverage` returns table row counts for games and each retained football stat dataset plus source-receipt counts and the latest recorded retrieval clock. The page shows this beside the basketball warehouse check; counts are source rows, not a complete player census.

## Roster and recruiting context

The [football recruiting desk](/football/recruiting/) now reads four additional attributed SportsDataverse release families: ESPN season rosters, recruiting commitments, team talent and returning production. The September 21, 2026 personnel import retains 51,524 season-roster rows, 8,624 recruit rows, 632 team-talent rows and 472 returning-production rows for 2025–26. Rosters carry stable ESPN athlete IDs, team IDs, position, experience, status and listed size where supplied; recruiting rows preserve the source recruit ID, position, stars and grade; team files preserve talent ranks, blue-chip share and returning offensive/defensive production.

`GET /api/football/recruiting?view=rosters&season=2026` returns a bounded, receipt-backed personnel slice. Switch `view` to `recruits`, `talent` or `returning`; all views accept literal `q`, team ID, division, page and limit filters. The recruit view also returns a full-filtered position-room summary with recruit counts, recorded-grade coverage, average recorded grade and source star bands. Position groups must reconcile to the class total before the UI renders them; blank source positions remain an explicit unavailable group. The endpoint keeps raw source fields alongside the display projection, uses a five-second D1 budget and five-minute edge cache, and returns a retryable 503 when the warehouse is unavailable. Personnel records are source context only: they do not establish enrollment, transfer completion, eligibility, depth-chart order or a forecast feature. The raw `/football/source-stats/` browser also exposes these four namespaces for full field inspection.

These releases are processed by the SportsDataverse cfbfastR pipeline and are refreshed on its published schedule; the roster release is annual while game data refreshes during the season. Silvermine stores the release URL, retrieval clock, ETag/last-modified values and SHA-256 receipt, and does not fetch ESPN pages directly. The standalone `scripts/sync-football-recruiting.py` path updates an existing football D1 with only the validated 2025–26 personnel scopes in bounded replayable imports; the regular football publisher includes the same datasets in its complete export.
