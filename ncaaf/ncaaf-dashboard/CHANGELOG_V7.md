# V7 — security hardening (2026-11-13)

The same hardening as Press Box Live V3/V4, for NCAAF Live on its own port (the user asked for it on 2026-11-13, after the security review of Press Box Live). No visible change.

- **ESPN route: only this app's sport.** `espn/` now forwards just `espn/apis/site/v2/sports/football/college-football/…`, `espn/apis/v2/sports/football/college-football/…` (standings) and `espn-core/v2/sports/football/leagues/college-football/…` (CFP rankings); any other ESPN address is a 404. Before, it forwarded any address on ESPN's site API.
- **A request limit per visitor address** on the ESPN route (`limit_req_zone … zone=espn_req rate=10r/s`, `burst=100 nodelay`); over it, 429. Behind a tunnel or proxy every visitor shares one address.
- **The security headers on every response** (`security-headers.conf`, copied to `/etc/nginx/snippets/`): nginx drops the server-wide `add_header`s in a location with one of its own, so the ESPN route and the JS/CSS files went out without them. `Referrer-Policy: same-origin` added; `X-XSS-Protection` dropped (browsers ignore it).
- **`server_tokens off`:** no nginx version in headers or error pages.
- **Build:** exact image versions, `node:24.22.3-alpine3.24` (was `node:20-alpine`; Node 20 stopped getting security fixes in April 2026) and `nginx:1.31.8-alpine` (was `nginx:alpine`); `npm ci` instead of `npm install`.

Changed: `nginx.conf`, `Dockerfile`; new `security-headers.conf`.

Tested locally: the image builds (`npm ci` with the existing lock file) and starts; run with the other five apps and Press Box Live on one Docker network: rankings, FBS standings and the core CFP rankings 200; core NBA and `espn/v3/…` 404; in Chrome: the scoreboard and a game (FSU–Pitt). Each response (page, ESPN route, JS) carries `X-Frame-Options`, `X-Content-Type-Options` and `Referrer-Policy` once each, no `X-XSS-Protection`, `Server: nginx` without a version. None of the browser's requests to any of the six apps was refused or rate-limited (container logs).

Deploy: `deploy/push.sh ncaaf` (all six: `deploy/push.sh nfl ncaaf nba golf soccer mlb`).
