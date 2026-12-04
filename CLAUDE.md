# CLAUDE.md

Guidance for Claude Code in this repository, **press-box-live**: self-hosted live sports scoreboards, one app per sport plus Press Box Live, the front page across all of them. Read the sport's own `CLAUDE.md` before working in its folder.

Private notes for one installation (its server, network, deploy history and decisions) go in `CLAUDE.local.md` files, which aren't in git; Claude Code reads them alongside these.

## The apps

| Folder | App | Port (separate containers) |
|---|---|---|
| `hub/hub-dashboard` | Press Box Live: today across every sport, and the front door to every app | 3016 |
| `nfl/nfl-dashboard` | Gridiron Live (NFL) | 3010 |
| `soccer/pitch-live` | Pitch Live (eight soccer leagues) | 3011 |
| `ncaaf/ncaaf-dashboard` | NCAAF Live (college football) | 3012 |
| `nba/nba-dashboard` | Hardwood Live (NBA) | 3013 |
| `pga/pga-dashboard` | Fairway Live (PGA Tour golf) | 3014 |
| `mlb/mlb-dashboard` | Diamond Live (MLB) | 3015 |
| `nhl/nhl-dashboard` (+ `api/`) | NHL Live, with a Node API server and optional AI pieces | 8081 |
| `pblive/` | All of the above in one container (Node server, built from the repo root) | 8080 |

Each app is React + TypeScript (NHL: JavaScript) built with Vite, served by nginx in its own container; NHL adds a Node/Express server (`api/server.js`). Every app also runs under Press Box Live at `/<sport>/` (`nfl ncaaf nba golf soccer mlb nhl`).

## Running

- **One container (simplest):** `docker build -f pblive/Dockerfile -t press-box-live .` then `docker run -d -p 8080:8080 press-box-live`. `SPORTS=nba,nhl` picks sports; `GOOGLE_AI_API_KEY` turns on NHL Live's AI pieces. See `pblive/README.md`.
- **Separate containers:** each sport folder builds on its own as a Docker context; Press Box Live's `nginx.conf` routes `/<sport>/` to each app's container by compose service name (see `hub/CLAUDE.md`). `deploy/push.sh` deploys to a server over SSH and rsync; it reads the server's address and folders from `deploy/config.local` (copy `deploy/config.example`).
- **Developing one app:** inside its folder, `npm install` and `npm run dev` (Vite proxies `/espn/` to ESPN like nginx does; NHL's dev server proxies `/api` to its Node server on port 3000).

## Conventions

- **Don't share code between sports.** Copy what you need (e.g. each app has its own `FavBar`, `TeamLogo`, ESPN proxy config). Each sport folder must keep building on its own as a Docker context.
- **ESPN goes through each app's own server:** the browser calls `espn/…` relative to the page, never ESPN directly, and nginx (or `pblive/server.mjs`) forwards only that sport's paths, with a short shared cache and a request limit. ESPN's API is unofficial and undocumented: data-shape changes are fixed in that app's `services/espnService.ts`, the only file that reads raw ESPN JSON.
- **Paths are relative** (Vite `base: './'`, `espn/…` not `/espn/…`, NHL's `api/…`), so one build works at the root of its own port and under `/<sport>/`.
- **The family look:** light/dark from the device (colour tokens on `:root`, redefined for dark), Barlow / Barlow Condensed with a display face per app, a sticky header with Games / My Team and a day row, a game grid with a side rail, game detail as a sheet (NHL keeps a full page and its TV sizing tiers).
- **Favorites** live in the browser (`localStorage`), per device and per address. Each app keeps up to 5 (a JSON list; the first is the main team): `gridiron-live.fav`, `ncaaf-live.fav`, `hardwood-live.fav`, `diamond-live.fav`, `pitch-live.fav`, `nhl_favorite_team`, and golf's `fairway-live.my-players`. Press Box Live reads them all when the apps share its address.
- **Versions:** each app keeps a `CHANGELOG_V<N>.md` per version (NHL: `VERSION` and its `CLAUDE.md`).
- **Not in git:** `node_modules`, `dist`, zips, `.env` files, `*.local` files (including `deploy/config.local`), `CLAUDE.local.md`, and mockup outputs (`data.json`, `logos.json`, `mockup.html`, …), which embed copies of team logos and raw ESPN data.
- **Outside hosts the servers contact** (for firewall or VPN rules): `site.api.espn.com` (every app), `sports.core.api.espn.com` (NCAAF's CFP rankings), `api-web.nhle.com` (NHL), `generativelanguage.googleapis.com` (NHL's AI pieces, only with a key). Logos and headshots are fetched by the browser from `a.espncdn.com`. ESPN's API is on Akamai: if requests leaving through a VPN get 403 "Access Denied", route Akamai's ranges (AS20940) around the VPN.
- **Testing:** headless browsers need a normal `--user-agent` (ESPN answers 403 to `HeadlessChrome`); NHL's API rate-limits by address, so keep NHL test runs to a few page loads.

## License

PolyForm Noncommercial 1.0.0 (`LICENSE.md`): free for personal and other noncommercial use. It covers this code only, not ESPN's or the NHL's data, or team names and logos, which belong to their owners. This project isn't affiliated with ESPN, the NHL or any league or team.
