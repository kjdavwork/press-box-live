# NFL Dashboard V23 Changes

## Summary

Halftime show redesign, replacing the generic confetti/light-beam animation with a tailgate/stadium-vendor themed one: string lights, pennant bunting, a team medallion built around the home team's real logo, an unbranded cooler and frosty mug, rising steam bubbles, and a bottom marquee ticker — all in `<canvas>`, matching how the old component rendered. Colors come from a hand-researched official-brand-color table for all 32 teams, not ESPN's own `color`/`alternateColor` fields (which are sometimes a muddy or auto-derived shade rather than the team's real color).

Design direction was pitched and approved as a mockup first (Artifact, "Tailgate Break") before this build — see that conversation for the full design rationale.

## Changes Made

### `utils/teamPalette.ts` (new)
- `TEAM_PALETTE`: all 32 teams' `{ primary, secondary, tertiary? }` official hex colors, researched from teamcolorcodes.com and cross-checked against profootballnetwork.com for the trickiest teams (rebranded/ambiguous ones: TB, WSH, ARI, LV, LAR, LAC).
- `getTeamColors(team)`: looks up by `team.abbreviation` (ESPN's own format, e.g. `WSH`/`LV`/`LAR`); falls back to `team.color`/`team.alternateColor` for any abbreviation not in the table (shouldn't happen for the 32 real teams, but keeps the component from breaking on an unexpected one).
- Where a team's two core colors are one saturated + one neutral (black/navy/gray), `primary` was deliberately set to the saturated color and `secondary` to the neutral — e.g. Steelers gold-primary/black-secondary, not the reverse — since this table drives a glow/accent effect, and a black `primary` glows as dull gray instead of reading as "team colors."

### `utils/color.ts` (new)
- `mixHex(a, b, t)` / `hexToRgba(hex, alpha)` — canvas has no `color-mix()`, so these stand in for it: the medallion's glow/depth shading and the background's brand-tinted radial glow are both derived from a single `primary` hex at draw time rather than needing a second hardcoded shade per team.

### `components/HalftimeShow.tsx` (rewritten)
- Same public shape as before (`<canvas>`-filled, `ResizeObserver`-driven, `requestAnimationFrame` loop with a static-frame fallback for `prefers-reduced-motion`) but now takes a `homeTeam: Team` prop alongside `variant`.
- **Fixed across every matchup:** dusk-charcoal ground, cream/amber string lights (twinkling, per-bulb phase offset), skyline silhouette, wood-tone cooler + amber mug (no branding — a plain silhouette with a foam cap, not a can or label), rising steam-bubble particles, "HALFTIME" wordmark.
- **Dynamic per home team:** medallion fill/glow (from `primary`), pennant bunting alternating `primary`/`secondary`, ticker subtitle color, the medallion's clipped-circle team logo (`homeTeam.logo` — the same PNG the rest of the app already uses; falls back to the team abbreviation as text if the image hasn't loaded yet), and the ticker subtitle text (`"<Team Name> Tailgate"`).
- Loaded logo images are cached in a module-level map keyed by URL so switching games / reopening the modal doesn't re-fetch or flash blank.

### `components/GameDetail.tsx` / `components/GameCard.tsx`
- Both `<HalftimeShow>` call sites now pass `homeTeam={liveGame.homeTeam}` / `homeTeam={game.homeTeam}`.

## Verified

Typecheck and production build both clean. Visually verified in-browser via a temporary preview harness (not shipped — removed before this build) cycling 5 teams with real ESPN logo URLs (Steelers, Eagles, Bills, 49ers, Cowboys): medallion glow, pennant colors, and ticker subtitle all re-themed correctly per team, including dark team colors (Eagles midnight green, Bills navy) which still read clearly thanks to the `mixHex` glow tint. Both `full` (16:9 modal) and `compact` (GameCard strip) variants confirmed legible.

**Not yet confirmed against a real live halftime game** — preseason/regular-season halftime windows are brief and hard to catch on demand; the temporary harness was the only way to verify pre-deploy. Worth a quick real-world check the next time a game actually hits halftime after this deploys.

## Rebuild Instructions

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# rsync the extracted source into ./nfl-dashboard/ (see BUILD_INSTRUCTIONS.md)
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: `grep -n "TEAM_PALETTE" <docker>/nfl-dashboard/utils/teamPalette.ts` should show the 32-team table. Real confirmation needs a live game to actually reach halftime — open its card/modal and check the medallion shows the real home team logo with that team's colors in the glow/pennants, not the old confetti animation.
