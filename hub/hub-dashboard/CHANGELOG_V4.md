# V4 — the rest of the security review (2026-11-13)

Items 5–10 of the 2026-11-12 security review (V3 had 3 and 4; NHL v1.13.0u had 1 and 2, v1.13.0v has its part of 9). No visible change.

- **Content-Security-Policy on the front page** (`csp.conf`, copied to `/etc/nginx/snippets/`): scripts, styles and fonts from this server only, team logos from `*.espncdn.com`, data only from this server, no plugins, no framing by other sites. Only on the front page's own files (`/`, its assets, `app-down.html`), never on the apps under `/<sport>/`, which load from other hosts. `app-down.html`'s inline `<style>` moved to `public/app-down.css` so the policy can forbid inline styles.
- **Headers:** `Referrer-Policy: same-origin` (other sites, such as ESPN's logo server, aren't told this server's address) added to `security-headers.conf`; `X-XSS-Protection` dropped (browsers ignore it). The apps' own `Referrer-Policy` and `Server` headers are hidden through here, like their other security headers.
- **`server_tokens off`:** no nginx version in headers or error pages.
- **The apps are read-only through here:** `map "$request_method:$uri" $pbl_method_ok` allows GET (and HEAD) everywhere, POST only to NHL's `api/ai-brief`, `api/ai-series-brief` and `api/ai-matchup`; anything else is a 405. No other app sends anything but GET.
- **Build:** exact image versions, `node:24.22.3-alpine3.24` (Node 20 stopped getting security fixes in April 2026) and `nginx:1.31.8-alpine`; `npm ci` instead of `npm install`, so the build installs exactly what `package-lock.json` lists.
- **Fonts ship with the app:** Archivo (400–700) and Archivo Narrow (600, 700) from `@fontsource/archivo` and `@fontsource/archivo-narrow` 5.3.0 (exact versions), imported in `index.tsx`; the Google Fonts links are gone from `index.html`. Each covers Latin, Latin Extended (é, ñ, ü…) and Vietnamese; the browser downloads only what a page uses.

Changed: `nginx.conf`, `security-headers.conf`, `Dockerfile`, `index.html`, `index.tsx`, `package.json`, `package-lock.json`, `public/app-down.html`; new `csp.conf`, `public/app-down.css`.

Tested locally: `tsc --noEmit` and `npm run build` pass; the image builds and `nginx -t` passes. With two stand-in apps (nginx answering any method, sending their own `X-Frame-Options`, `X-XSS-Protection` and `Referrer-Policy`): GET `/nba/` 200; POST and DELETE to `/nba/` 405; POST `nhl/api/ai-brief` 200, POST `nhl/api/scores` and PUT `nhl/api/ai-brief` 405; HEAD 200. Headers: the front page, its JS and a missing page carry the CSP; the ESPN route and the app routes don't; every response has `X-Frame-Options`, `nosniff` and `Referrer-Policy: same-origin` once each and no `X-XSS-Protection`; `Server: nginx` without a version. In Chrome: the front page loaded every section with all 28 logos, the five font weights in use came from this server, no request went to Google, and no CSP violations; `app-down.html` (`/golf/` with no golf app) styled from `app-down.css`.

Deploy: `deploy/push.sh pressbox`.
