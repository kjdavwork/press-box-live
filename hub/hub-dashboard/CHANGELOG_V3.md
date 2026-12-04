# V3 — security fixes in the front door (2026-11-12)

From the security review of Press Box Live the user asked for on 2026-11-12 (items 3 and 4; items 1 and 2 are in NHL v1.13.0u). No visible change.

- **ESPN route: only what the front page reads.** `espn/` now forwards just each sport's scoreboard (`apis/site/v2/sports/<sport>/<league>/scoreboard`) and golf's leaderboard (`apis/site/v2/sports/golf/leaderboard`). Any other ESPN address answers 404, so nobody can use this server as a general ESPN relay. The apps' own ESPN routes (through `/<sport>/` here, or on their own ports) are unchanged.
- **A request limit per visitor address** (`limit_req_zone … zone=pbl rate=10r/s`, `burst=200 nodelay`) on the ESPN route and on every route into an app (including NHL's `api/` and its AI briefs). Over the limit is a 429. A first load of the front page can ask for over 100 scoreboards at once, hence the burst; a refresh is about 15. Behind a tunnel or another proxy all visitors share one address and one allowance.
- **The security headers on every response.** nginx drops the server-wide `add_header`s in any location with an `add_header` of its own, so the ESPN route, the JS/CSS files and `app-down.html` were going out without `X-Frame-Options`, `X-Content-Type-Options` and `X-XSS-Protection`. They are now in `security-headers.conf` (copied to `/etc/nginx/snippets/` by the Dockerfile), included at server level and in each of those locations. Responses from the apps have the apps' own copies of those three headers removed (`proxy_hide_header`), so they aren't doubled.

Changed: `nginx.conf`, `Dockerfile`; new `security-headers.conf`.

Tested locally (image built, run on a user-defined Docker network): `nginx -t` passes; the scoreboards of NBA, NWSL and college football (with `groups=80&limit=300`), golf's scoreboard and leaderboard answer 200; `…/nba/teams`, `…/nba/summary` and `…/scoreboard/../teams` answer 404; 300 requests in a row gave 215 × 200 and 85 × 429; `/`, the ESPN route, `app-down.html`, a JS file and `/nba/` each carry all three headers. The app routes weren't tested end to end locally (the apps' containers weren't running).

Deploy: `deploy/push.sh pressbox`.
