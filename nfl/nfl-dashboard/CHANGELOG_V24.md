# NFL Dashboard V24 Changes

## Summary

Two icon revisions to the v23 tailgate halftime show, based on visual feedback against the "Tailgate Break" mockup: the left vendor icon (a cooler that read as an unclear brown box at this size) is now a football, and the right icon (mug) got a full redraw for a more convincing glass — plus removing the small "kickoff"/"fresh" caption words that sat under each icon in the mockup (the real canvas component never had these, so no code change there beyond the icon swap itself).

## Changes Made

### `components/HalftimeShow.tsx`
- **`drawCooler` → `drawFootball`**: lens-shaped football (leather-brown, two bezier-curve seams, laced center), replacing the cooler icon that was hard to identify at the size it renders. Same call-site slots (`drawFull`/`drawCompact`) as before.
- **`drawMug` rewritten**: tapered glass body with a 3-stop amber gradient (light-to-dark) instead of a flat fill, a two-tone glass-colored handle (drawn as a double stroke for a tube-shaded look, replacing the old single wood-colored stroke), a scalloped cloud-shaped foam cap with a few bubble accents, a diagonal glass-shine streak, and two small condensation marks. Still no can/label/wordmark — stays generic per the "no branded beer" constraint.
- Added `AMBER_DEEP` and `LEATHER` to the fixed color tokens; removed `WOOD`/`WOOD_DARK`, which were only used by the old cooler/mug-handle drawing.

## Verified

Typecheck and production build both clean. Visually verified in-browser via the same temporary preview harness used for v23 (not shipped — removed before this build), cycling Steelers/Eagles/Bills/49ers: both icons read clearly at full (16:9 modal) size and hold up at the small compact-strip size too. Confirmed dynamic team recoloring (medallion, pennants) still works unaffected — the football/mug are fixed-color props, untouched by the team switch.

## Rebuild Instructions

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# rsync the extracted source into ./nfl-dashboard/ (see BUILD_INSTRUCTIONS.md)
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: `grep -n "drawFootball" <docker>/nfl-dashboard/components/HalftimeShow.tsx` should show the new function. Real confirmation still needs a live game to reach halftime.
