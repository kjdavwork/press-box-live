# V6 — Ready for Press Box Live (2026-11-11)

Prepares Pitch Live to run under Press Box Live's front door (port 3016, `/soccer/`) as well as on its own port (3011), where it works exactly as before. No visible change.

## Changed

- **`vite.config.ts`: `base: './'`.** The build loads its files relative to the page (`./assets/…`) instead of from the root (`/assets/…`), so one build works at `:3011/` and at `:3016/soccer/`.
- Data calls unchanged: this app still calls ESPN directly.
- **A link Press Box Live's tiles open:** `#game-<league>-<id>` (e.g. `#game-usa.1-761903`) switches to that league, then opens the match once it's on the board. Checked in the browser: the league switches (the league part has digits; the first pattern missed them and was fixed). The link is cleared from the address once used, so a reload doesn't reopen it.

## Tested (2026-11-11)

- `tsc --noEmit` passes and `npm run build` succeeds; the built `index.html` references `./assets/…`.
- Press Box Live's front door was run locally with Hardwood Live and Diamond Live containers on one Docker network: `/nba/` and `/mlb/` served their apps, their files and their `espn/` proxies through the front door.

## Deploy

Same steps as the last version (no nginx or Dockerfile changes). Verify it landed: `grep -n "base: './'" <docker>/pitch-live/vite.config.ts`. Then open `http://your-server:3011/` and check it works as before (bookmarks to this port keep working).
