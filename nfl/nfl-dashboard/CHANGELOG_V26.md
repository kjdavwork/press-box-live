# NFL Dashboard V26 Changes

## Summary

Final polish pass on the football icon, closing out the halftime show redesign: removed the two curved seam lines flanking the laces, per user feedback that they were unnecessary clutter next to the fix in v25.

## Changes Made

### `components/HalftimeShow.tsx`
- `drawFootball`: removed the two bezier-curve seam strokes on either side of the laces. The icon now draws just the leather-brown lens shape, the horizontal lace line, and its three vertical cross-ties.

### Mockup (not shipped in the app, kept for reference)
- Same removal applied to the full-variant football SVG in the "Tailgate Break" Artifact mockup (the compact-variant SVG never had these seam paths to begin with). Republished to the same URL.

## Verified

Typecheck and production build clean. Visually re-verified via the same temporary preview harness pattern used for v23–v25 (not shipped) — football now reads as a clean lens shape with laces only, no stray arcs.

## Rebuild Instructions

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# rsync the extracted source into ./nfl-dashboard/ (see BUILD_INSTRUCTIONS.md)
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open the halftime medallion area and check the football icon has no curved lines flanking the laces — just the ball outline and the horizontal lace pattern.
