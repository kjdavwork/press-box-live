# V1 — Press Box Live (2026-11-11)

Today across every sport, and the front door to every app, on one address: **port 3016**. Built to the mockup the user approved on 2026-11-11. Hosting option 2 from the repo's `CLAUDE.md`, with the front door and the front page in one container.

## What's in it

- **The front page** (`/`): today's games for the NFL, college football (FBS), NBA, NHL, MLB, soccer (Pitch Live's eight leagues) and this week's PGA Tour event.
  - Header: the date and counts of live / later / final games. Sticky chips per sport with live counts, jumping to that sport; **Live now** filter.
  - **My Teams:** today's game for the favorite in Hardwood Live, Diamond Live and NHL Live, read from those apps' own storage on this address; Fairway Live's My Players are starred on the golf leaderboard. (My Team for NFL, college football and soccer comes to those apps later.) Favorites are re-read when you come back to the tab.
  - One section per sport, busiest first; compact tiles (status, logos, scores, college rankings, notes like "World Series - Game 2"). Soccer lists the home side first, with league filters. College football and soccer show 12 tiles, then **Show all**. Golf is a top-5 leaderboard.
  - A sport with no games: one line with its next day of games ("next: Thu 11/12, 1 game from 8:15 PM"), or "none in the next week".
  - Each tile is a link into its app: `nfl/#game-<id>`, `ncaaf/#game-<id>`, `nba/#game-<id>`, `mlb/#game-<id>`, `soccer/#game-<league>-<id>`, `nhl/#game-<AWAY>-<HOME>` (NHL abbreviations), `golf/`.
  - Before 6 AM, yesterday's games still going (late West Coast games) stay on the page.
  - Refresh every 30s while anything is live, 3 minutes otherwise; twice as slow in a hidden tab; backoff on errors; a failed fetch keeps what's on screen.
- **The front door** (`nginx.conf`): `/nfl/`, `/ncaaf/`, `/nba/`, `/golf/`, `/soccer/`, `/mlb/`, `/nhl/` pass to each app's container by compose service name (`nfl-dashboard:3000` … `nhl-scoreboard:80`) with the prefix removed, so each app's own nginx (and its `espn/` proxy) sees the same requests as on its own port. Names are looked up per request, so Press Box Live starts even if an app isn't running; that app's path shows `app-down.html` ("This app isn't running"). `/nba` redirects to `/nba/` (a path-only redirect).
- Its own `espn/` proxy for the front page (a copy of the apps').

## Needs the app versions from 2026-11-11

Each app loads its files and data relative to the page now (Vite `base: './'`, `espn/` instead of `/espn/`) and opens a game from a `#game-…` link: Gridiron Live V31, NCAAF Live V4, Hardwood Live V4, Fairway Live V5, Pitch Live V6, Diamond Live V2, NHL v1.13.0s. An app still on its old version loads its page under `/<sport>/` but not its files.

## Tested (2026-11-11)

- `tsc --noEmit` and `npm run build` pass (Press Box Live and all seven apps).
- Press Box Live's ESPN code against real data: today (10 NBA, 6 NHL, 3 college games; NFL next Thursday; MLB none in the next week; soccer next Saturday; golf: the Austin Championship before round 1) and 10/24/2026 (44 college, 8 NBA, 12 NHL, the World Series, 38 soccer), with the tile links.
- Locally in Docker, Press Box Live with the Hardwood Live and Diamond Live containers on one network: `/` 200; `/nba/` and `/mlb/` served their apps; `/nba/assets/…` 200; `/nba/espn/…` and `/espn/…` 200 (ESPN reachable from a Docker network even on the build machine); `/nfl/` (no container) showed `app-down.html`. Fixed during testing: `/nba` redirected to the container's own port 3000 (`absolute_redirect off`).
- In the user's Chrome (dev servers): the front page with today's games; Hardwood Live opened a game from `#game-<id>`; Pitch Live switched league from `#game-eng.1-…`.
- Not yet seen: the whole thing on the server (every app through 3016, NHL's `api/` behind the front door), live games on the page, My Teams with real favorites.

## Deploy

First deploy, after the app versions. Port **3016**. Compose service `press-box-live`, build context `<docker>/press-box-live`, staging `<staging>/press-box-live`. The front door reaches the apps by service name on the shared compose network; NHL's `nhl-scoreboard` must be on that network too (check with `docker inspect nhl-scoreboard --format '{{json .NetworkSettings.Networks}}'`). Verify it landed: `grep -n "absolute_redirect off" <docker>/press-box-live/nginx.conf`.
