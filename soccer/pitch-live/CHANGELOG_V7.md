# V7 — A way back to Press Box Live (2026-11-11)

Opened through Press Box Live (`:3016/soccer/`), Pitch Live now has a thin dark strip above its header: **◀ Press Box Live**, linking back to the front page (`../`). On its own port (`:3011/`) the strip doesn't show and nothing changes. The user asked for it after Press Box Live went live: from an app, the only way back was the browser's Back button.

## Changed

- `App.tsx`: `UNDER_PRESS_BOX` (the address starts with `/soccer/` or another sport's path) and the strip, the first thing on the page.
- `index.css`: `.pbl-bar` — the same strip and colors in all seven apps (Press Box Live's ink, `#141821`), copied per the repo's no-shared-code rule.

## Tested (2026-11-11)

- `tsc --noEmit` and `npm run build` pass; the built bundle has the strip.
- Diamond Live's build served under `/mlb/` showed the strip in the browser.

## Deploy

With `deploy/push.sh` from the build machine (all apps in one command; see the repo root `CLAUDE.md`). It checks every address at the end.
