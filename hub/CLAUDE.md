# CLAUDE.md — Press Box Live (front page and front door)

Guidance for Claude Code in `hub/` (repository `press-box-live`; the root `CLAUDE.md` has the repo-wide conventions). Private notes for one installation (server, deploys, status history) go in `CLAUDE.local.md`, which isn't in git.

Today across every sport, and the front door to every app: tiles for each sport's games (your teams first, from each app's My Team), each linking into its app at `#game-…`.

Code map (`hub-dashboard/`): `App.tsx` (load and poll every sport, sections, My Teams, chips), `components/GameTile.tsx` (`GameTile`, `GolfTile`), `components/LeaguePicker.tsx` (the Leagues dialog), `services/espnService.ts` (`FEEDS`, `fetchSportDay`, `fetchNextDay`, `fetchGolf`), `utils/links.ts` (`SPORTS`, tile links, ESPN↔NHL abbreviations, favorites read from each app's storage key, `applyEnabledSports` for the single container's `sports.json`), `utils/leagues.ts` (the leagues hidden on this page), `types.ts`, `index.css`, `nginx.conf` (front door + ESPN proxy), `csp.conf`, `security-headers.conf`, `public/app-down.html`.

Commands, inside `hub-dashboard/`: `npm install`, `npm run dev`, `npm run build`, `npx tsc --noEmit -p tsconfig.json`. Each folder builds on its own as a Docker context (`Dockerfile` + `nginx.conf`, serving on port 3000 in the container); the single-container install in `../pblive/` builds it too. `npm run dev` serves the front page only; the app paths need the apps running.

## How the front door works (separate containers)

- `nginx.conf` routes `/<sport>/…` to each app's container (`map $app $app_upstream`, compose service names), removing the prefix, so each app's nginx sees the same requests as on its own port; the apps load files relative to the page (Vite `base: './'`, `espn/…` not `/espn/…`).
- Names are resolved per request through Docker's DNS, so the container starts even with an app missing; that path shows `app-down.html`.
- Browser storage is per address, so under one address the front page reads each app's favorites: `gridiron-live.fav`, `ncaaf-live.fav`, `hardwood-live.fav`, `diamond-live.fav` (ESPN team ids), `pitch-live.fav` (soccer team ids across leagues), `nhl_favorite_team` (NHL abbreviations), each a JSON list of up to 5 (old single values still read), and `fairway-live.my-players`.
- The page's own setting is `press-box-live.hidden`: a JSON list of hidden sports (`mlb`) and soccer leagues (`esp.1`). Hidden leagues aren't requested unless the user has a favorite in that sport, whose games still show in My Teams.
- Tile links: `nfl/#game-<id>`, `ncaaf/#game-<id>`, `nba/#game-<id>`, `mlb/#game-<id>`, `soccer/#game-<league slug>-<id>`, `nhl/#game-<AWAY>-<HOME>` (ESPN SJ/TB/NJ/LA → SJS/TBL/NJD/LAK), `golf/`.
- The front page's own ESPN route forwards only scoreboards and golf's leaderboard; a Content-Security-Policy applies to the front page's own files only.


