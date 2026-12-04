# V2 — ESPN through the app's own server (2026-11-09)

No visible change. The browser now gets ESPN data from the app's own server instead of from ESPN directly. This is the first version meant for deploy to the server (V1 was never deployed). The proxy is a copy of NCAAF Live's, which was tested and deployed earlier the same day (the repo shares no code between sports).

## Changed

- **`services/espnService.ts`**: scoreboard, game detail, standings and team schedules are fetched from `/espn/...` on the app's own address instead of `https://site.api.espn.com/...`. Team logos still load straight from ESPN's image server (images don't need ESPN's permission header).
- **`nginx.conf`**: new `/espn/` route that forwards to `https://site.api.espn.com/`:
  - **Shared 10-second cache.** This app fetches the full detail for every live game on each 30-second poll, so on a busy night several screens save many ESPN requests. When several screens ask at once with nothing cached, one request goes out and the rest wait for it.
  - **ESPN down or erroring:** the last copy is served instead of an error. Otherwise an expired copy is always refetched, never served old.
  - Checks ESPN's HTTPS certificate (check depth 3 for ESPN's Let's Encrypt chain; nginx's default of 1 fails). Looks up ESPN's address again every 5 minutes (ESPN sits behind a CDN whose addresses change).
  - Only GET requests are forwarded. Responses carry an `X-Cache-Status` header (MISS / HIT / EXPIRED / STALE) for troubleshooting.
- **`Dockerfile`**: `nginx.conf` is installed as a template (`/etc/nginx/templates/`). At startup the nginx image fills in the container's own DNS server.
- **`vite.config.ts`**: `npm run dev` has the same `/espn/` route.

## Why

- The app no longer depends on ESPN's `access-control-allow-origin: *` header.
- Several screens (TV, laptop, phone) share ESPN requests instead of each making their own.

## Tested (2026-11-09, Monday night, 8 games live)

- Docker image built with `--no-cache` and run on a compose-like network. Scoreboard, game summary, standings and a team schedule all answered 200 through the proxy. Repeat requests hit the cache. A POST is refused (403).
- In the browser at the container's address, during live games: the board with live cards, BONUS chips, a TIMEOUT notice and the halftime strip; the detail view of a game at halftime; standings. Every data request went to `/espn/...`, and there were no console errors.
- **First live look at the halftime show** (Grizzlies at Raptors): the strip on the card and the full show in the detail view, with the Raptors' court colors, logo at center court and logo sweepers. V1 had only seen it in the mockup.
- `tsc --noEmit` passes.

## Deploy

Port 3013 confirmed free by the user 2026-11-09. First deploy: create `<staging>/nba-dashboard` and `<docker>/nba-dashboard` (`chown you:you`), add the compose entry, rsync, then scoped build and `up -d`. Verify it landed: `grep -n "const ESPN = '/espn'" <docker>/nba-dashboard/services/espnService.ts`. After start-up, run `curl -sI http://localhost:3013/espn/apis/site/v2/sports/basketball/nba/scoreboard | grep -iE '^HTTP|x-cache'`.
