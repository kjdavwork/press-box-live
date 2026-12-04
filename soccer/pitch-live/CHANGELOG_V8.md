# V8 — ESPN through this app's own server (2026-11-11)

Pitch Live now calls ESPN through its own nginx (`espn/...` → `https://site.api.espn.com/...`), like the other apps (the repo's rule since 2026-11-08); until now the browser called ESPN directly. Nothing changes on screen. Why (user asked, 2026-11-11): it no longer depends on ESPN allowing cross-site browser calls (its CORS header); a 10-second shared cache, so several screens cost ESPN one request; the calls now come from the server, so a firewall rule that lets `site.api.espn.com` bypass a VPN covers them; and every app is set up the same way. Easy to undo: point the address line back at `https://site.api.espn.com` (or `git revert` this version) and redeploy.

## Changed

- **`services/espnService.ts`:** the one ESPN address is now `espn/apis/site/v2/sports/soccer/…`, relative to the page (it also works under Press Box Live's `/soccer/`).
- **`nginx.conf`:** a copy of Hardwood Live's, with the `/espn/` proxy (10s shared cache, one request at a time to ESPN, last copy if ESPN fails, TLS check with depth 3, DNS re-resolved every 5 minutes).
- **`Dockerfile`:** nginx's config goes in as a template (`NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1`) so the proxy gets the container's DNS servers; as in the other apps.
- **`vite.config.ts`:** the same `/espn/` route for `npm run dev`.

## Tested (2026-11-11)

- `tsc --noEmit` and `npm run build` pass.
- The Docker image on a local Docker network: page 200; `espn/apis/site/v2/sports/soccer/usa.1/scoreboard` 200, first `X-Cache-Status: MISS`, then `HIT`, with real data.
- In the user's Chrome (dev server): the board loaded through `/espn/…` only, no direct calls to ESPN.

## Deploy

`deploy/push.sh soccer` from the repo root. After it, `curl -sI http://localhost:3011/espn/apis/site/v2/sports/soccer/usa.1/scoreboard | grep -iE '^HTTP|x-cache'` on the server should say 200.
