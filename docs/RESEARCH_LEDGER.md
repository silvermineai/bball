# Forecast record and market comparisons

The shared Next.js scorecard lives at `/research/scorecard/`. It reads the current edition from the bounded `/api/research/scorecard` endpoint backed by the dedicated Cloudflare D1 research ledger, and falls back to the checked-in edition when the live API is unavailable. Individual game history at `/research/game/?sport=football&id=…` reads Cloudflare D1 through a paginated, read-only API. Basketball uses `sport=basketball`. The scorecard exports both the visible page and every matching filtered game row, including registration clocks, settlement status and serialized qualifying quote evidence. The live endpoint applies the same first-eligible-registration policy and latest-state selection as the local report generator, so the public page can reflect newly settled games and accepted licensed quotes without waiting for a static asset rebuild.

The historical market archive lives at `/research/markets/` and reads retained football archive observations plus any matched basketball/football `audit_markets` quotes through `/api/research/markets`. It is a searchable, paginated research view with page and bounded full-filter CSV exports and a sport selector. Basketball rows expose retained decimal prices and the two-sided implied home probability for moneylines. The archive metadata also lists the connectors available for the selected sport, supported markets and whether a provider-update clock is available. For football, metadata now includes the retained betting-release receipts (release URL, season, fetch clock, SHA-256 and publisher attribution), so the historical line source can be audited without opening a row export. Every row carries its source, observed/capture time and provider update time when supplied; the scorecard only uses observations that pass its provider, capture-time, participant and kickoff checks.

The immutable brief list at `/api/research/briefs` caches successful read-only slices at the edge for five minutes. If D1 is temporarily unavailable, it serves the latest static ledger release from the compact `frontend/public/data/research/briefs.json` release with `source:"bundled_release"`; those fallback rows preserve archive availability but do not add historical versions beyond the bundled edition.

## Current edition

The current registration contains 2,323 forecasted games: 744 football and 1,579 basketball. Confirmed start times make 312 football and 99 basketball games eligible for future scoring; three additional football games are awaiting a result. The other 1,879 games remain visible but excluded because their source start time is unconfirmed. Thirty football games have settled in the prospective record; basketball has no settled games yet. There are no licensed-feed quote observations in this edition. Missing metrics are null, not zero accuracy.

The football calibration release on September 5, 2026 adds 744 immutable v2 registrations. Subsequent basketball refreshes preserve every earlier registration while adding a new immutable model fingerprint when the published model edition changes; the ledger now retains 13,252 versions across the same 2,323 games (2,199 football and 11,053 basketball). The earliest eligible registration still supplies each game's prospective selection. All versions remain available through the game-history API. See [football calibration methodology](FOOTBALL.md#model-design).

This prospective record is separate from each model's retrospective holdout. Registration times are local pipeline observations, not independently notarized public release times. Existing generated forecasts are registered at the time this ledger first sees them; their registration time is never backdated to the earlier model generation date.

## Storage and selection

`0010_research_ledger.sql` creates five separate `audit_*` tables in the dedicated `bball-research-v2` D1. The local warehouse is ignored `.local/research-ledger.sqlite3`. Predictions contain the original game participants, start time/confirmation, model cutoff, generation time, first registration time and full estimate. The `(sport,game,model)` registration is immutable. Reusing that identity with changed predictions is an error. D1 exports use `INSERT OR IGNORE`, never replacement. Native football/scouting tables remain in `bball-silvermine`; the research store also carries the immutable brief-archive metadata from `0015_brief_archive.sql`.

Game state observations preserve source URL, retrieval time and file SHA-256. Consecutive identical observations are deduplicated; corrections, including a return to a prior result, append another observation. Older observations never replace newer states. History is paginated in D1 rather than silently truncated in the UI.

Evaluation policy `first-eligible-registration-v1` chooses one forecast per game before examining its result: the earliest eligible local registration. An eligible forecast has confirmed, unchanged participants and start time, with model cutoff ≤ generation ≤ registration < scheduled start. If the schedule changes, the old registration stays excluded; a new eligible model version may qualify later. Missing, inconsistent or unscored finals do not contribute to metrics. Results include overtime. As-of reports ignore observations and registrations from after their cutoff. The public `games` array keeps that one-row-per-game selection; the companion `versions` array retains every immutable registration and its qualifying market comparisons so native matchup briefs can verify the active model without changing prospective scoring.

Metrics include margin/total MAE, winner accuracy, Brier score, log loss and empirical interval coverage. Each metric exposes its sample count. Tied outcomes are excluded from binary metrics, and exactly 50% probabilities produce no winner pick. Corrected source finals can revise a later report without changing the original prediction.

## Licensed odds connector

`odds_feed.py` implements [The Odds API v4](https://the-odds-api.com/liveapi/guides/v4/). Its [terms](https://the-odds-api.com/terms-and-conditions.html) permit storage, analytical UI display and derived values while prohibiting resale as a competing raw data service. No subscription has been purchased and no account has been created. No sports-odds credential was configured at release, so the connector has fixture-based validation but has not been verified against a live account.

`cbbd_lines.py` provides an authorized basketball path through the [CBBD lines endpoint](https://api.collegebasketballdata.com/api/lines), using the server-side `CBBD_API_KEY`. It matches the provider's team names and start time exactly to the retained schedule and records the ingest clock as the capture clock. Because the endpoint does not provide quote update times and its spread/total objects do not include paired prices, the importer stores only valid pregame moneylines as `h2h` observations; spread and total values remain outside the ledger rather than receiving invented prices. Run `PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.cbbd_lines --season 2027`, or add `--cbbd-lines` to `scripts/publish-research.py`. Without a key it fails before making a provider call.

## Public ESPN summary connector

`espn_pickcenter.py` captures the current `pickcenter` values from ESPN's public game summary endpoint for confirmed 2027 basketball games within a bounded 90-day window (the implementation caps any request at 90 days and 120 events). The companion `espn_football_pickcenter.py` applies the same exact-ID and future-game policy to the 2026 college-football slate. Both require the summary event ID, competition start instant and home/away ESPN IDs to match the retained schedule exactly, and store complete two-sided moneyline, spread and total markets only. ESPN does not provide a quote update clock in these responses, so the capture clock is recorded as both observation and update time; the connectors accept future games only and never promote historical summaries into prospective comparisons. Raw responses are kept in the ignored `.local/odds` cache, while the ledger stores bounded receipts and derived prices. Run either module directly, or add `--espn-lines --sport basketball`, `--espn-lines --sport football`, or `--espn-lines --sport both` to `scripts/publish-research.py`; sport-scoped runs only open the matching warehouse. Scheduled refreshes invoke this bounded capture automatically; an offseason run can legitimately record zero basketball quotes when no game in the window has a current pickcenter.

## ESPN prospect release

`espn_recruiting.py` retrieves the public ESPN men's basketball recruiting list and its linked prospect records for the 2025 through 2030 classes, with four concurrent requests and a two-megabyte response bound. Before an edition can replace the current class, the scraper verifies the source count and single-page metadata, rejects invalid or duplicate athlete references, and requires a valid detail response for every listed prospect. A partial refresh fails closed and leaves the prior edition active. The normalized release retains source rank, grade, position, school references, commitment description, high-school and hometown fields, exact source URL and response hash. The Worker serves `/api/basketball/research/recruiting-rankings` with season selection, pagination and search; the recruiting desk labels every value as ESPN source evidence and links to the original prospect card. Destination cards also expose a transparent source-rank points total: each ranked commitment contributes `max(1, 101 − national rank)` and an unranked commitment contributes zero. This is a Silvermine comparison aid, not an official ESPN class ranking. It is separate from the reviewed school-announcement release and authorized portal intake: a rank or commitment description does not establish a roster spot, transfer date or NCAA eligibility. Raw response bodies remain in the ignored `.local/recruiting/espn` cache, and the former scheduled workflow (currently disabled) refreshed each class before publication.

When a quote is available, comparisons expose the bookmaker overround—the sum of both implied prices minus one—alongside the model’s point or probability difference. Moneyline comparisons also show the normalized, vig-adjusted home probability. Spread and total edges remain point differences because the production model does not claim a market-outcome distribution.

The scorecard surfaces the connector state directly. When no licensed quote has been captured, it shows the bounded server-side setup command and links to this policy instead of presenting an empty comparison table as if the market were checked. A missing key is an unavailable observation, never a zero line or a model edge.

Set `THE_ODDS_API_KEY` (or `ODDS_API_KEY`) in the process environment or `~/.env`. Never put it in frontend code. A manual run requests one US-region snapshot of the three standard markets (head-to-head, spreads and totals), at most once per selected sport. The default horizon is seven days, capped at fourteen. Sports without confirmed upcoming games in that window are skipped. There are no automatic retries, redirect following or hidden historical-data purchases. Quota response headers, safe query parameters, capture time and source hash are retained; error bodies and authenticated URLs are not logged. Each response is bounded to 10 MB.

Provider events must match exactly one known game using exact normalized program names/source aliases, home/away ordering, and confirmed start time. No fuzzy name matching, reverse-home inference, or guessed date joins occur. Ambiguous/unmatched events and invalid markets are retained privately for review. Standard markets require two distinct outcomes, valid decimal prices, opposite spread points or equal total points, and a provider update no later than capture.

A comparison additionally requires registration ≤ capture < start and provider update ≤ capture. A quote older than 24 hours at capture is excluded. The last qualifying observation per provider/bookmaker/market is used; it is explicitly not a verified closing line. It may also be stale when the reader opens the site, so its capture/update times are shown.

Model and market errors are compared on exactly the same settled games, separately by bookmaker and market. A positive spread difference (`model home margin + home spread`) favors the home side; positive total difference favors over. Moneyline probabilities normalize the two inverse decimal prices to remove the two-way overround. For settled spreads and totals, each comparison also reports the quoted side result (home/away or over/under), the model-side result and a paired error tally showing how many scored games favored the model, line or neither; these are hypothetical source-score results, not placed bets, execution prices, official bookmaker settlement or profit estimates.

The legacy SportsDataverse betting archive remains outside this evaluation because it does not provide a verified publisher clock/bookmaker. Its importer no longer promotes future archive rows to verified pregame observations solely because they were downloaded before a scheduled game.

### Connector configuration preflight

Before starting a capture, run the redacted connector preflight:

```bash
PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.market_config
```

It reports whether `THE_ODDS_API_KEY`/`ODDS_API_KEY` or `CBBD_API_KEY`/`COLLEGE_BASKETBALL_DATA_API_KEY` is configured, and lists copyable sport-specific commands for the credentialed, ESPN and licensed-CSV paths. It never prints credential values or makes a provider request. A `missing` status keeps the capture fail-closed; configure the server environment or use the exact-match CSV path below.

### Licensed CSV imports

When a licensed provider supplies a CSV export instead of an API credential, `market_csv.py` provides the same fail-closed path without scraping sportsbook pages. Every import requires the sport, provider name, license URL and source file. Required columns are `game_id`, `market` (`spreads`, `totals` or `h2h`), `starts_at`, `captured_at`, `updated_at`, `home_name`, `away_name`, `bookmaker`, plus a line and both decimal prices (or American prices) for the selected market. The importer checks the exact source game ID, participant names, UTC start, pregame capture and provider-update clocks, stores a file SHA-256 receipt, and rolls back the entire file if any row fails. It never infers a game from a team-name search.

The market desk provides a header-only [CSV template](../frontend/public/data/research/market-import-template.csv) so an operator can start an authorized export without copying the schema from this document. It contains no provider data and is only a shape guide; the importer still requires the provider identity, license URL and all market-specific values.

The market desk also offers a browser-only preflight for that template. It checks the required columns, exact participant fields, market-specific lines and paired prices, timezone-bearing capture/update/start clocks, and the rule that a quote must be captured before kickoff. The selected file is read locally and never uploaded; a successful preflight is a preparation aid, not an import or a license check.

For example:

```bash
PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.market_csv \
  licensed-lines.csv --sport basketball --provider "Licensed Feed" \
  --license-url https://provider.example/terms
PYTHONPATH=ncaa_scraper .venv/bin/python scripts/sync-ledger.py
```

The command updates the local immutable ledger and emits `.local/research-ledger.sql`; the normal validation/deployment workflow then publishes qualifying comparisons. A CSV import is an attribution and storage mechanism, not permission to redistribute the provider's raw feed.

Imports are idempotent at the quote identity `(sport, game_id, provider, bookmaker, market, captured_at)`. Re-running the same export reports `duplicate_markets` and leaves one retained observation; if a later file changes the line, prices, participants or provider update at that identity, the entire file is rejected and rolled back so the operator can resolve the source correction explicitly. The command output separates `inserted_markets` from validated rows and duplicates.

## Refresh and publish

```bash
# Register current generated forecasts, observe local source states, generate scorecard and D1 SQL
PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.research_ledger --sql .local/research-ledger.sql

# Optional: capture from an already-configured licensed account
PYTHONPATH=ncaa_scraper .venv/bin/python -m ncaa_scraper.odds_feed --sport both

# Validate/build/sync/deploy the current scorecard; scope optional captures when refreshing one sport
.venv/bin/python scripts/publish-research.py --sport basketball
```

Refresh football or basketball first to obtain updated schedules and results. Both existing sport publish scripts now register forecasts and observe source states before rebuilding, then sync append-only ledger rows to D1 before deployment. The former serialized daily GitHub Actions refresh is retained in [`.github/workflows-disabled/refresh-research.yml`](../.github/workflows-disabled/refresh-research.yml) for auditability, but is currently disabled; it had manual sport selection, optional licensed connectors and a bounded public ESPN capture. Manual runs can request `capture_espn_lines`; scheduled runs invoke the ESPN connector automatically and also capture licensed sources when their repository secrets are present. Every sport selection runs its source refresh in batch mode, then performs one combined frontend/Worker validation and deployment so a football-only or basketball-only run cannot silently finish without publishing. The workflow runs a release-health gate for generated timestamps and structural coverage before deployment. Repository secrets are required before its first run. Live account validation, settlement against future real finals and verified closing-line feeds remain open work.

## Release verification

The release passed 27 Python tests (source/model/ledger integrity), five Worker API/routing tests, Worker type checking and the combined Next.js/legacy production build. Browser checks covered desktop/mobile scorecards, sport/status/search filters, live D1 prediction/state histories and archive routing. Settled spread/total/moneyline rendering was checked with isolated browser test data; no fabricated market observations were published. Replaying all 4,646 D1 insert statements wrote zero rows, and sampled original registration timestamps remained unchanged. The first scheduled refresh completed successfully on September 7, 2026, including validation and combined Cloudflare deployment. Live odds collection remains unverified because no provider credential is configured.
