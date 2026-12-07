# V9 — no border around the page (2026-12-07)

The page had a thin strip of background colour on every side: `body` kept the browser's default 8-pixel margin. It's now `margin: 0`, as in the other apps.

Changed: `index.css` (`body`).

Deploy: `deploy/push.sh ncaaf`.
