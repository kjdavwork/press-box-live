# V2 — ESPN through the app's own server (2026-11-09)

No visible change. The browser now gets ESPN data from the app's own server instead of from ESPN directly. This is the first version meant for deploy to the server (V1 was never deployed).

## Changed

- **`services/espnService.ts`**: scoreboard, game detail, rankings and standings are fetched from `/espn/...` on the app's own address instead of `https://site.api.espn.com/...`. Team logos still load straight from ESPN's image server (images don't need ESPN's permission header).
- **`nginx.conf`**: new `/espn/` route that forwards to `https://site.api.espn.com/`:
  - **Shared 10-second cache.** Every screen watching the same week or game within 10 seconds gets the same copy, so ESPN sees one request. When several screens ask at once with nothing cached, one request goes out and the rest wait for it.
  - **ESPN down or erroring:** the last copy is served instead of an error. Otherwise an expired copy is always refetched, never served old.
  - Checks ESPN's HTTPS certificate. Looks up ESPN's address again every 5 minutes (ESPN sits behind a CDN whose addresses change).
  - Only GET requests are forwarded, and only to ESPN's site API host. Responses carry an `X-Cache-Status` header (MISS / HIT / EXPIRED / STALE) for troubleshooting.
  - nginx fetches uncompressed and gzips for the browser: the full-week scoreboard is 1.27 MB raw, 157 KB over the wire.
- **`Dockerfile`**: `nginx.conf` is now installed as a template (`/etc/nginx/templates/`). At startup the nginx image fills in the container's own DNS server for the 5-minute address lookups.
- **`vite.config.ts`**: `npm run dev` has the same `/espn` route, so local development works unchanged.

## Why

- The app no longer depends on ESPN's `access-control-allow-origin: *` header. If ESPN dropped it, every browser fetch would fail. Server-to-server calls don't need it.
- Several screens (TV, laptop, phone) cost one ESPN request instead of one each.

## Tested (2026-11-09, Monday night, week 11 upcoming)

- Docker image built with `--no-cache` and run on a Docker network like the one compose creates. All four endpoints answered 200 through the proxy: scoreboard (67 games), rankings, SEC standings (16 rows), game summary.
- Cache: first request MISS, repeat HIT, after 10 s EXPIRED (refetched fresh). Five simultaneous requests on an empty cache: one MISS, four HIT. A POST is refused (403).
- In the browser at the container's address: Top 25 board, rankings panel, a game's detail view, and the SEC view with standings all loaded, every data request went to `/espn/...`, and there were no console errors.
- First time seen on screen: a scheduled game's odds in the detail view (line, O/U, moneyline win probability), which V1 listed as not yet seen.
- `npm run dev` proxy and `tsc --noEmit` checked.
- Not tested live: a Saturday with games in progress through the proxy (nothing was live on Monday night).

## Notes

- ESPN's rankings response currently has no Playoff Committee poll (AP, Coaches, FCS, D-II, D-III only), so the CFP tab falls back to AP as V1 designed. It should appear once the committee releases its rankings.
- Deploy: same compose entry and port (3012) as planned for V1. Verify it landed: `grep -n "const ESPN = '/espn'" <docker>/ncaaf-dashboard/services/espnService.ts` and `grep -c 'location ^~ /espn/' <docker>/ncaaf-dashboard/nginx.conf` (expect 1). After start-up, `curl -sI "http://localhost:3012/espn/apis/site/v2/sports/football/college-football/rankings" | grep -iE '^HTTP|x-cache'`.
