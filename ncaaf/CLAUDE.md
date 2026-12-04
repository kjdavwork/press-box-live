# CLAUDE.md — NCAAF Live (college football)

Guidance for Claude Code in `ncaaf/` (repository `press-box-live`; the root `CLAUDE.md` has the repo-wide conventions). Private notes for one installation (server, deploys, status history) go in `CLAUDE.local.md`, which isn't in git.

College football (FBS) scoreboard by week: conference chips, Top 25 and CFP rankings, game detail, My Team, standings. ESPN through the app's own nginx (`espn/` and `espn-core/` for the committee rankings).

Code map (`ncaaf-dashboard/`): `App.tsx` (shell, week nav, conference rail, poll), `components/GameCard.tsx`, `components/GameDetail.tsx`, `components/StatusPill.tsx`, `components/TeamLogo.tsx`, `components/PlayerStatsTable.tsx`, `components/SidePanels.tsx` (rankings, standings), `components/TeamView.tsx` (My Team), `services/espnService.ts` (`CONFERENCES`, status table, `fetchScoreboard`, `fetchGameDetail`, `fetchRankings`, `fetchStandings`), `utils/games.ts` (filter/group/sort), `utils/date.ts`, `types.ts`. Styles in `index.css` (plain CSS + tokens, light/dark by OS setting).

My Team keeps up to 5 favorites in the browser (`components/FavBar.tsx`, the same copy in each app): the first is the main team; Press Box Live reads the same storage key when the apps share its address.

## Agreed scope (2026-11-07)

1. **v1: FBS only.** Top 25 default view, conference picker (All FBS + 11 conferences), rankings on cards, CFP/AP rankings panel, week navigation, game detail ported from Gridiron Live.
2. **v2:** FCS (`groups=81`, 14 conferences), real conference standings.
3. **v3:** postseason — bowls and the College Football Playoff.

## Repository layout (mirrors the NFL project)

- `mockup/` — `snap.py` (captures a week from ESPN into `data.json`), `template.html`, `fetch_logos.py` (downloads each team's ESPN logo, light + dark variants, into `logos.json` — Artifacts can't load external images, so they're embedded as data URIs; the real app just uses ESPN's `team.logo` URL), `build.py` (embeds the data and logos, writes `mockup.html`, ~1.6MB). Re-run: `python3 -I mockup/snap.py mockup/data.json "$(date -u +%Y-%m-%dT%H:%MZ)" && python3 -I mockup/build.py`. The week number is hardcoded in `snap.py`.
- `ncaaf-dashboard/` — the source tree. Work in here.
- Versioned drops zipped from that folder into this directory as `ncaaf-dashboard-docker-v<N>-<label>.zip` (top-level `ncaaf-dashboard/` path inside, excluding `node_modules/`, `dist/`, `package-lock.json`), each with a `CHANGELOG_V<N>.md`. Don't overwrite older zips.

## What carries over from Gridiron Live

- `App.tsx` shell: skeleton only on real navigation (`isBackgroundRefresh`), self-rescheduling `setTimeout` poll (30s when anything is live, 60s otherwise), V28 merge-on-refresh hardening (never drop a game already on the board; `null` fetch keeps the previous list; discard responses for a week the user navigated away from).
- `utils/nflDate.ts` ideas: "today" as the earlier of US Eastern and local day; `mm/dd/yyyy` display dates; kickoff times in the viewer's local zone with its own zone label. ESPN's own `shortDetail` hardcodes "EST" — don't display it for kickoff times.
- `espnService.ts` structure. The game-detail `summary` response has the same keys as NFL's (`scoringPlays`, `drives`, `boxscore`, `pickcenter`, `winprobability`, `leaders`), so `GameDetail` ports with small changes. `fetchGameOdds`' binary moneyline devig applies unchanged (no draws in football).
- Down & distance ordinal helper, Docker/nginx setup, zip-drop + changelog convention.

## What does not carry over

- `teamPalette.ts` (32 NFL teams). FBS has ~136 teams; use ESPN's `team.color` / `alternateColor` (some are muddy) unless the user wants a hand-made table. This mostly matters for `HalftimeShow`, which needs the palette — decide whether it ships at all.
- `buildNflComGameUrl` (NFL.com highlights) — no equivalent identified.
- Thursday–Wednesday week math — ESPN takes a week number directly (below).
- The hardcoded-to-NFL "NFL SEASON" badge.

## Commands

Run inside `ncaaf-dashboard/`: `npm install`, `npm run dev` (Vite, port 3000; use `-- --port 3020 --strictPort` if 3000 is taken), `npm run build`, `npx tsc --noEmit -p tsconfig.json` (no lint/test framework). No API keys or env files.

## ESPN college football API — verified 2026-11-07 (week 10, live Saturday slate)

Base `https://site.api.espn.com/apis/site/v2/sports/football/college-football/{scoreboard,summary,rankings}`. No auth.

- **CORS**: `access-control-allow-origin: *`; `cache-control: max-age=10`.
- **Scoreboard default is FBS only** (51 events on 11/07; same as `groups=80`). FCS is `groups=81` (61 events). **Pass `limit=300`** — the default page size isn't guaranteed to hold a full Saturday.
- **Conference filter**: `groups=<id>`. FBS ids: 8 SEC, 5 Big Ten, 1 ACC, 4 Big 12, 9 Pac-12, 151 American, 17 Mountain West, 37 Sun Belt, 12 Conference USA, 15 MAC, 18 FBS Independents. Listed by the core API: `https://sports.core.api.espn.com/v2/sports/football/leagues/college-football/seasons/2026/types/2/groups/80/children` (`/81/children` for FCS's 14; ids not yet recorded). The mockup filters client-side from one FBS request instead of one request per conference; the real app can do either.
- **Per competitor**: `team.conferenceId`, `curatedRank.current` (99 = unranked), `records[]` with `type: total` (overall) and `type: vsconf`, `linescores`, `team.color`/`alternateColor`. Per competition: `conferenceCompetition` (bool), `neutralSite`, `situation` (live only: `downDistanceText`, `possession` = team id, `isRedZone`, `lastPlay.text`, `lastPlay.probability.homeWinPercentage`), `broadcasts[].names`, `leaders[]` (pass/rush/rec with `displayValue`).
- **Week calendar**: the scoreboard's `leagues[0].calendar` lists every week of the season (regular season = `value: "2"`, 15 weeks; postseason `"3"` has Bowls and CFP entries). Weeks run Monday/Tuesday to Monday, boundaries at midnight Pacific. A scoreboard request with no `week` returns ESPN's current week (`data.week.number`); with `week=N&seasontype=2&dates=<season year>` a specific one.
- **Standings**: `https://site.api.espn.com/apis/v2/sports/football/college-football/standings?group=<conf id>&season=<year>` (note `apis/v2`, not `apis/site/v2`). CORS `*`. `standings.entries[]`, each with `stats[]` keyed by `type`: `total`, `vsconf`, `streak`, `playoffseed` (ESPN's order).
- **Logos**: `team.logo` is `https://a.espncdn.com/i/teamlogos/ncaa/500/<id>.png`; `/500-dark/` serves a dark-background variant for every team (same image where a school has no dark artwork).
- **Weeks**: `week=N&seasontype=2` works natively. Week 10 FBS ran Wed 11/04 – Sat 11/07 (MAC and other weeknight games). `seasontype=3` is the postseason: bowls + CFP, 2025's ran 12/14 – 01/20, so the postseason view needs its own layout.
- **Status strings seen**: `STATUS_SCHEDULED`, `STATUS_IN_PROGRESS`, `STATUS_FINAL`. Expect `STATUS_HALFTIME`, `STATUS_END_PERIOD`, OT finals, postponed/canceled — collect before writing the mapping table; fall back to `status.type.state` (`pre`/`in`/`post`).
- **Rankings** (`/rankings`): Playoff Committee Rankings, AP Top 25, AFCA Coaches Poll, FCS Coaches Poll (plus D-II/D-III). Each rank has `current`, `previous`, `team`, `recordSummary`.
- **Game detail** (`/summary?event=<id>`): FBS and FCS both had `scoringPlays`, `drives`, two-team `boxscore.players`, `pickcenter`. 63 summaries fetched for week 10 with no errors.
- Unofficial API: ESPN dropped dash-range `dates=A-B` for NFL and soccer without notice in Sept 2026; expect that kind of break.
