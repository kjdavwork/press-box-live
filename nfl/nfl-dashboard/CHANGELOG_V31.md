# V31 — Ready for Press Box Live (2026-11-11)

Prepares Gridiron Live to run under Press Box Live's front door (port 3016, `/nfl/`) as well as on its own port (3010), where it works exactly as before. No visible change.

## Changed

- **`vite.config.ts`: `base: './'`.** The build loads its files relative to the page (`./assets/…`) instead of from the root (`/assets/…`), so one build works at `:3010/` and at `:3016/nfl/`.
- Data calls unchanged: this app still calls ESPN directly (moving it to its own `/espn/` proxy is still planned for later).
- **A link Press Box Live's tiles open:** `#game-<id>` opens that game once it's on the board (today's games). The link is cleared from the address once used, so a reload doesn't reopen it.

## Tested (2026-11-11)

- `tsc --noEmit` passes and `npm run build` succeeds; the built `index.html` references `./assets/…`.
- Press Box Live's front door was run locally with Hardwood Live and Diamond Live containers on one Docker network: `/nba/` and `/mlb/` served their apps, their files and their `espn/` proxies through the front door.

## Deploy

Same steps as the last version (no nginx or Dockerfile changes). Verify it landed: `grep -n "base: './'" <docker>/nfl-dashboard/vite.config.ts`. Then open `http://your-server:3010/` and check it works as before (bookmarks to this port keep working).
