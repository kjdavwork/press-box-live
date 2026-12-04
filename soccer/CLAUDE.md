# CLAUDE.md — Pitch Live (soccer)

Guidance for Claude Code in `soccer/` (repository `press-box-live`; the root `CLAUDE.md` has the repo-wide conventions). Private notes for one installation (server, deploys, status history) go in `CLAUDE.local.md`, which isn't in git.

Soccer scoreboard for eight leagues (MLS, Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Liga MX, NWSL): daily / weekly board, match detail sheet (events, stats, lineups, odds, play-by-play, form, meetings), a penalty-kick halftime show in the home team's colors, My Team and the league table. ESPN through the app's own nginx `/espn/` route.

Code map (`pitch-live/`): `App.tsx` (header, league row, date nav, groups, rail, poll), `components/MatchCard.tsx`, `components/MatchDetail.tsx` (the sheet), `components/HalftimeShow.tsx` (canvas), `components/StatusPill.tsx`, `components/TeamView.tsx` (My Team page, `MyTeamPanel`, `TablePanel`, `findRow`), `components/TeamLogo.tsx`, `components/FavBar.tsx`, `services/espnService.ts` (`LEAGUES`, `fetchScoreboard`, `fetchMatchDetail`, status table, My Team fetches), `types.ts`. Styles in `index.css`.

My Team keeps up to 5 teams across all leagues in one list (`pitch-live.fav` = `[{ league, id, name, abbr, logo, color }]`); tapping a team from another league switches to it. `mls-feed-probe/probe.py` is a research script for MLS's own stats feed (`PROBE_ORIGIN` sets the app address it reports).

## What this is

**Pitch Live** (name chosen by the user 2026-10-04) — a soccer scoreboard dashboard, single-page React/TypeScript, client-only, fetching ESPN's public site API directly from the browser, self-hosted via Docker/nginx in **its own container**. A sibling to the NFL dashboard (`../nfl/nfl-dashboard/`, "Gridiron Live"), which is the reference implementation: read its `CLAUDE.md`, `App.tsx`, `services/espnService.ts`, `components/GameCard.tsx` and `components/GameDetail.tsx` before building the equivalent piece here. It is a separate app on purpose — the NFL one has too much football-specific UI (down/distance, quarters, halftime show) to bolt soccer onto.

Scope, agreed with the user:
1. **MLS only** (`usa.1`) first.
2. Then the top leagues (see "League tiers").
3. League is a single setting from day one (`LEAGUE_SLUG` in `services/espnService.ts`) so step 2 is a picker, not a rewrite.

## Commands

Run inside `pitch-live/`:

- `npm install`
- `npm run dev` — Vite dev server on port 3000. No API keys or env files.
- `npm run build` — production build to `dist/`
- `npx tsc --noEmit -p tsconfig.json` — typecheck (no lint/test framework configured)

Docker: `Dockerfile` (two-stage, nginx on container port 3000) and `nginx.conf` are copied unchanged from the NFL app.

## ESPN soccer API — verified facts

Base: `https://site.api.espn.com/apis/site/v2/sports/soccer/<league-slug>/{scoreboard,summary}`. No auth.

- **CORS** (2026-10-04): `access-control-allow-origin: *`; `cache-control: max-age=3`. Direct browser fetch works; no proxy backend needed.
- **Date bucketing**: `dates=YYYYMMDD` is bucketed by US Eastern day (2026-10-04, MLS: a 02:30Z Sunday kickoff is returned under Saturday). Measured 2026-10-11 for `eng.1`, `esp.1`, `ger.1`, `ita.1`, `fra.1`, `mex.1`, `usa.nwsl` and `usa.1` — 72 single-date requests each, 10 weeks, 811 matches: every match was in exactly one bucket and it was always its Eastern date. No kickoff fell between midnight Eastern and midnight Pacific, so those two boundaries can't be told apart from the sample. The two empty `eng.1` Saturdays noted on 2026-10-04 were a fixture gap (no matches 09/21–10/09), not a bucketing problem.
- **Season info**: the scoreboard's `leagues[0].season` (`year`, `startDate`, `endDate`, `displayName`) is present even when `events` is empty. `year` is the starting year for split-year leagues (`eng.1` and `mex.1`: June 2026 to June 2027, `year: 2026`); `mapSeasonLabel` derives "2026–27" from the dates. Liga MX's `season.type.name` is the half-season ("Torneo Apertura").
- **All leagues at once**: `soccer/all/scoreboard` returns the day's matches across every league (100 events on a Sunday — possibly a cap, unverified), and `soccer/all/summary?event=<id>` works without knowing the slug.
- **Live behaviour** (2026-10-04, LALIGA 2 match polled mid-first-half): clock advanced 20'→22' across ~60s, lineups/stats/odds present, a yellow card appeared in `keyEvents`. A goal arriving live has not been observed yet.
- **Live MLS match captured** (2026-10-10, event `761845`, `summary` polled every 30s): three goals arrived live, each in `keyEvents` and the header score within one poll of each other. `status.type.name` **flips between `STATUS_FIRST_HALF`/`STATUS_SECOND_HALF` and `STATUS_IN_PROGRESS`** for a poll or two at a time (15 times in the match). `STATUS_IN_PROGRESS` is not in `STATUS_BY_NAME`; it falls through to the `state: in` branch, whose `shortDetail` is the clock, so the pill should be unaffected — worth adding to the table anyway. All 28 team stats, per-player stats in `rosters[].roster[].stats` (14 per player: goals, assists, shots, fouls, cards, saves…), commentary and `pickcenter` odds updated during play. `subbedIn`/`subbedOut` on roster entries mark substitutions. Listed kickoff was 17:00Z; play started 17:10Z. No red card, so the second-yellow string is still unseen.
- **Scoreboard live** (2026-10-10, event `761848`, `scoreboard` polled every 30s): `STATUS_IN_PROGRESS` appears there too (15 of 252 polls), with `shortDetail` equal to the clock. A new goal's entry in `competitions[0].details` arrived **one poll before the competitor `score` changed** on four of five goals (and one poll after on the other) — so for up to 30s a card can list a scorer the score doesn't yet count, or the reverse. New goal type seen: `goal---free-kick`. One `summary` request in 252 failed (TLS timeout after 20s); the next succeeded.
- Sample MLS event IDs (2026 season): `761804` (finished, RBNY @ CLB, goals + keyEvents + pickcenter), `761815` (was scheduled when checked 2026-09-17).
- This is an unofficial API. ESPN dropped dash-range date queries without notice in Sept 2026; expect that kind of break.

## mlssoccer.com stats feed — possible second source (MLS only)

Checked 2026-10-08 against finished matches, then captured live on 2026-10-10 (Toronto 2–1 Montréal, 265 polls at 30s, `mls-feed-probe/capture-MLS-MAT-0009MR/`). `mls-feed-probe/probe.py [MLS_MATCH_ID ESPN_EVENT_ID]` captures one live match from this feed and ESPN side by side. Nothing in the app uses this feed. One match — an indication, not a guarantee.

Live findings (2026-10-10):
- **It is live.** `data_status: live` throughout; team stats changed on every poll, `minute_of_play` every minute, xG on each shot. Key events, team stats and player stats return **404 until kickoff**, then appear together.
- **Faster than ESPN's summary.** Kickoff, all three goals and full time showed up 60–95s earlier here than in ESPN's `summary` header; halftime and the restart about 30s earlier. ESPN's `scoreboard` (what the cards use) was not in that capture — the probe records it from the second capture on.
- **Populated in play, absent from ESPN:** team and per-player xG, distance covered and top speed; every shot with pitch coordinates, distance, body part, outcome and its own xG; fouls, corners and offsides as events; goalkeeper expected saves; officials; temperature and humidity.
- **Where both feeds have a stat they mostly agree** (shots, shots on target, corners, saves, yellow cards matched at full time) but not always: fouls 10/19 here against ESPN's 9/17, offsides 4/1 against 4/2, possession 54/46 against 52/48, passes 374/344 against 351/339. Don't mix the two sources inside one stat panel.
- Lineups were present 10 minutes before kickoff on both feeds (earlier not captured). Attendance was 0 on both at full time. Four minutes after the whistle `data_status` was still `live`; it reads `postmatch` on older matches.
- No errors or rate limiting in 265 polls of five endpoints; CORS and cache headers unchanged throughout.

Second capture (2026-10-10, Orlando 3–2 Columbus, 252 polls, `capture-MLS-MAT-0009MO/`, ESPN `scoreboard` included):
- **ESPN's scoreboard is no faster than its summary** — every score and status change landed on the same poll in both. So the lag below is what the cards see.
- **Goals: this feed led ESPN's scoreboard by about 95s on three of five, 60s on one, and 0s on one** (the 53' goal showed on the same poll). Kickoff, halftime, restart and full time each led by about 30s. Across both matches: usually 1–1.5 minutes ahead on goals, not always.
- Within this feed, a goal reaches `key_events` up to one poll before `result` on `/matches/<id>` changes.
- Same live behaviour as the first match: 404s until kickoff, `data_status: live` throughout, stats moving on most polls, again no errors or rate limiting.
- Disagreements again: shots 20/26 here against ESPN's 20/27, on target 8/14 against 8/15, fouls 15/10 against 14/10, yellow cards 3/2 against 4/2 (ESPN lists a 59' yellow that is absent here).
- Both matches kicked off 10 minutes after the listed time.

Base `https://stats-api.mlssoccer.com`, undocumented, no auth, `access-control-allow-origin: *`, `cache-control: no-store`. IDs are its own (`MLS-MAT-…`, `MLS-CLU-…`), not ESPN's — matching the two means joining on date and team code. 2026 season id: `MLS-SEA-0001KA`.

- `/matches/seasons/<season id>?match_date[gte]=YYYY-MM-DD&match_date[lte]=YYYY-MM-DD&per_page=100` — the schedule (a date filter is required). Includes MLS NEXT Pro; filter on `competition_id` (`MLS-COM-000001` regular season, `…002` playoffs). Has `match_status`, `minute_of_play`, `result`.
- `/matches/<id>` — match info, lineups (`initial_line_up`, `latest_line_up`), referees, weather, attendance.
- `/matches/<id>/key_events?per_page=500` — shots (with pitch coordinates and distance), goals, fouls, cards, substitutions, corners, offsides.
- `/matches/<id>/commentary?per_page=500` — text commentary.
- `/statistics/clubs/matches/<id>` — 143 team stats per side, including `xG`, `possession_ratio`, `distance_covered`.
- `/statistics/players/matches/<id>?per_page=100` — about 120 stats per player, including `xG`, passes, `distance_covered`, `maximum_speed`.
- Lists default to 20 rows with a `next_page_token`; `per_page` up to at least 500 works.

## League tiers

Measured 2026-10-04 on the most recent finished match per league. Every league sampled had goals/cards/subs, full lineups and 28 team stats; the split is in text commentary. One match per league — an indication, not a guarantee.

- **Full detail (100+ commentary entries):** `usa.1` MLS, `eng.1` Premier League, `esp.1` LaLiga, `ger.1` Bundesliga, `ita.1` Serie A, `fra.1` Ligue 1, `mex.1` Liga MX, `usa.nwsl` NWSL, `ned.1` Eredivisie, `por.1` Primeira Liga, `eng.2` Championship, `bra.1` Brazilian Serie A, `arg.1` Argentine Liga Profesional, `uefa.europa` Europa League, `conmebol.libertadores` (91), `eng.w.1` Women's Super League, `eng.league_cup` (70).
- **Key events only (12–20 entries):** `sco.1`, `ksa.1`, `jpn.1`, `tur.1` (also no odds), `bel.1`, `esp.2`, `ger.2`, `usa.usl.1`.
- **Not measured** (no finished match in a 3-week lookback): `uefa.champions`, `eng.fa`, `uefa.europa.conf`, `concacaf.champions`, `aus.1`.

Rollout after MLS: see "Rollout order" under "Next steps: adding the next league".
