# V4 — Ready for Press Box Live (2026-11-11)

Prepares NCAAF Live to run under Press Box Live's front door (port 3016, `/ncaaf/`) as well as on its own port (3012), where it works exactly as before. No visible change.

## Changed

- **`vite.config.ts`: `base: './'`.** The build loads its files relative to the page (`./assets/…`) instead of from the root (`/assets/…`), so one build works at `:3012/` and at `:3016/ncaaf/`.
- `services/espnService.ts`: `ESPN = 'espn'` instead of `'/espn'`, so both proxy routes (`espn/` and `espn-core/`) are relative to the page.
- **A link Press Box Live's tiles open:** `#game-<id>` opens that game once it's on the board (the week shown). The link is cleared from the address once used, so a reload doesn't reopen it.

## Tested (2026-11-11)

- `tsc --noEmit` passes and `npm run build` succeeds; the built `index.html` references `./assets/…`.
- Press Box Live's front door was run locally with Hardwood Live and Diamond Live containers on one Docker network: `/nba/` and `/mlb/` served their apps, their files and their `espn/` proxies through the front door.

## Deploy

Same steps as the last version (no nginx or Dockerfile changes). Verify it landed: `grep -n "const ESPN = 'espn';" <docker>/ncaaf-dashboard/services/espnService.ts`. Then open `http://your-server:3012/` and check it works as before (bookmarks to this port keep working).
