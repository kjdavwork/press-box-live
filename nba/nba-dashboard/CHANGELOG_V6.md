# V6 — security hardening (2026-11-13)

The same hardening as Press Box Live V3/V4, for Hardwood Live on its own port (the user asked for it on 2026-11-13, after the security review of Press Box Live). No visible change.

- **ESPN route: only this app's sport.** `espn/` now forwards just `apis/site/v2/sports/basketball/nba/…` and `apis/v2/sports/basketball/nba/…` (standings); any other ESPN address is a 404. Before, it forwarded any address on ESPN's site API.
- **A request limit per visitor address** on the ESPN route (`limit_req_zone … zone=espn_req rate=10r/s`, `burst=100 nodelay`); over it, 429. Behind a tunnel or proxy every visitor shares one address.
- **The security headers on every response** (`security-headers.conf`, copied to `/etc/nginx/snippets/`): nginx drops the server-wide `add_header`s in a location with one of its own, so the ESPN route and the JS/CSS files went out without them. `Referrer-Policy: same-origin` added; `X-XSS-Protection` dropped (browsers ignore it).
- **`server_tokens off`:** no nginx version in headers or error pages.
- **Build:** exact image versions, `node:24.22.3-alpine3.24` (was `node:20-alpine`; Node 20 stopped getting security fixes in April 2026) and `nginx:1.31.8-alpine` (was `nginx:alpine`); `npm ci` instead of `npm install`.

Changed: `nginx.conf`, `Dockerfile`; new `security-headers.conf`.

Tested locally: the image builds (`npm ci` with the existing lock file) and starts; run with the other five apps and Press Box Live on one Docker network: scoreboard and standings 200, also through Press Box Live; NFL and NHL addresses 404; 200 requests in a row gave 107 × 200 and 93 × 429; in Chrome: Games, East/West standings, My Team (team picked), the previous day. Each response (page, ESPN route, JS) carries `X-Frame-Options`, `X-Content-Type-Options` and `Referrer-Policy` once each, no `X-XSS-Protection`, `Server: nginx` without a version. None of the browser's requests to any of the six apps was refused or rate-limited (container logs).

Deploy: `deploy/push.sh nba` (all six: `deploy/push.sh nfl ncaaf nba golf soccer mlb`).
