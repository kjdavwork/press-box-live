# CLAUDE.md — NHL Live

Guidance for Claude Code in `nhl/` (repository `press-box-live`; the root `CLAUDE.md` has the repo-wide conventions). Private notes for one installation (server, deploys, status history) go in `CLAUDE.local.md`, which isn't in git.

NHL scoreboard and live game tracker: games by day with live notices (power play / 4-on-4 timer, penalties, TV timeouts and stoppages, goalie pulled, intermission clock, a Zamboni animation in the home team's colors), game detail, My Team (standings, schedule, an optional AI brief), playoff mode and bracket. Built for a TV as well as laptop and phone (sizing tiers, arrow-key navigation).

Two parts: the React page (`nhl-dashboard/`, Vite) served by nginx, and a Node server (`nhl-dashboard/api/server.js`, Express) that relays the NHL's API (`api-web.nhle.com`) and ESPN, and runs the optional AI pieces with Google's API. The page calls `api/…` relative to itself.

- **AI is optional.** Without `GOOGLE_AI_API_KEY` the server answers `GET api/ai-status` with `{ "enabled": false }` and the page leaves out My Team's AI Analyst, the preview's AI matchups and the playoff series brief. With a key, new generations are capped per hour (`AI_BRIEFS_PER_HOUR`, default 30) and cached (`/app/cache/ai-cache.json`). The AI routes take only team codes and build their prompts from NHL data the server fetches itself.
- **Don't change the in-game notice logic without testing during live games:** `src/hooks/useGameDetail.js`, `src/utils/gameUtils.js` and the notice blocks in `App.jsx`.
- **Favorites:** `nhl_favorite_team` holds a JSON list of up to 5 NHL abbreviations (`src/components/FavBar.jsx`); `favoriteTeam` in `App.jsx` is the one being viewed, which My Team, the AI brief and playoff mode follow.
- `public/` holds the Zamboni images (one pair per team) and the Stanley Cup icon; Vite copies them into `dist/`.

Commands, inside `nhl-dashboard/`: `npm install`, `npm run dev` (proxies `/api` to the server on port 3000: run `npm ci && node server.js` in `api/` first), `npm run build`. The NHL API rate-limits by address: keep local testing to a few page loads.

## Architecture

Two containers, one network:

| Container | Role | Port |
|-----------|------|------|
| `nhl-api` | Express.js proxy server (Node.js) | 3000 (internal) |
| `nhl-scoreboard` | Nginx serving the Vite build | 8081 prod / 8082 test |

The frontend fetches all data via relative `/api/*` URLs. Nginx proxies those to the Express server. The Express server proxies outbound calls to the NHL API, ESPN API, and Google Gemini AI. The frontend never calls external APIs directly.

---

## Key Technical Knowledge

### NHL API Rate Limiting
- NHL API (`api-web.nhle.com`) rate limits by source IP based on total request volume
- Root cause of past errors: multiple browser windows × polling = rate limit triggered
- Self-resolves after ~2.5 minutes idle; the block shows up as an HTML page instead of JSON
- **Shared copies in `api/server.js` (v1.15.3):** every NHL request goes through `nhlGet`, which keeps each answer (live data 10 s, standings / team stats / schedules / bracket 5 min, players 24 h), shares one fetch between requests for the same thing at the same moment, and after an HTML answer stops asking the NHL for 60 s and serves its last good copies. So any number of open pages, phones and TVs cost about the same as one.
- Adaptive polling (v1.13.0k) on top: 15s normal, 30s tab hidden, 30s→60s backoff on errors

### Polling Intervals
| Context | Interval |
|---------|----------|
| Games tab list (only while viewing today's date) | 30s |
| Live game play-by-play (normal) | 15s |
| Live game play-by-play (tab hidden) | 30s |
| Live game play-by-play (error backoff) | 30s → 60s max |

### situationCode Format
`[awayGoalie][awaySkaters][homeSkaters][homeGoalie]`
- `0` in goalie position = goalie pulled
- Example: `0651` = away goalie pulled, 6 away skaters, 5 home skaters, 1 home goalie
- Confirmed format, used in `getGoaliePulledStatus()` in gameUtils.js

### Playoff Season Detection
`isPlayoffSeason(games)` in playoffUtils.js checks if any game in the team schedule has `gameType === 3`. This drives the automatic switch in My Team view from regular-season layout (standings, schedule, AI brief) to playoff layout (PlayoffStatus component).

`isNearOrInPlayoffs(games)` (added 2026-08-27) gates whether the top-level **Playoffs** tab shows at all: true once `isPlayoffSeason` is true, or when today is within 14 days before the team's last regular-season game (`gameType === 2`). Otherwise the tab is hidden entirely (not just disabled) for the ~5 months of the season where it's irrelevant. Both checks read the favorite team's own schedule, so they're per-team, not league-wide — a team that misses the playoffs stops showing the tab once its regular season ends, even while other teams are still playing. `App.jsx` fetches `teamSchedule` unconditionally now (moved out of the My Team-only effect in `useMyTeam.js`) specifically so this gate has data available on first load, before the user ever opens My Team.

### Standings Lag at Season Rollover
The NHL's `standings/now` endpoint doesn't roll over to the new season at the same time `club-schedule-season/{team}/now` does — confirmed 2026-08-27 (both via direct API query and live on prod): the schedule endpoint had already switched to the 2026-27 season while `standings/now` was still returning `seasonId: 20252026`, the just-completed season's final 82-GP standings. This is expected, NHL-API-side behavior, not a bug — the My Team standings section will look "stuck" on last year's numbers for months into the offseason until the NHL flips that endpoint over on their own end, and there's nothing to fix in this codebase. User has seen this live and explicitly decided not to build a "season not started" placeholder for it — don't resurface this as a bug or proactively build the placeholder unless asked again.

### ESPN Data
- Used for: live clock display on game cards, highlight URLs as fallback when NHL highlight URLs are invalid
- Matched to NHL games by team abbreviation via `NHL_TO_ESPN_MAP` in gameUtils.js
- ESPN endpoint returns `{ events: [] }` on failure — always fails silently, never blocks primary data

### Date Handling
Always use noon anchor `T12:00:00` when constructing dates from `YYYY-MM-DD` strings to avoid UTC→local timezone shift. `new Date('2026-04-19')` is midnight UTC which shifts to the previous day in negative-offset timezones (all of North America). Use `new Date('2026-04-19T12:00:00')` instead.

### AI Cache
- Daily briefs: keyed `{team}_{YYYY-MM-DD}`, expire at midnight
- Series briefs: keyed `{team}_{opponent}`, no expiry (H2H regular season record doesn't change mid-series)
- Both backed to `/app/cache/ai-cache.json` for restart survival
- Frontend also caches daily briefs in localStorage as a second layer
- v1.13.0u: keys are only ever real team codes (checked against the standings); matchups cached per game per day in memory; new generations capped per hour (`AI_BRIEFS_PER_HOUR`)

## Zamboni Animation

The intermission animation is a signature feature. Team-specific zamboni PNGs are named:
- `zamboni-{abbrev}-ltr.png` (left-to-right pass)
- `zamboni-{abbrev}-rtl.png` (right-to-left pass)

The home team's abbreviation (lowercased) selects the correct PNG. Falls back to `zamboni-tbl-ltr/rtl.png` on image error. Animation is CSS-only: `zamboni-drive` keyframe moves the vehicle, `zamboni-ltr-vis` and `zamboni-rtl-vis` keyframes swap opacity between the two images at the turnaround point. White strip background simulates ice.

Only renders when `playByPlayData?.clock?.inIntermission === true`.

---
