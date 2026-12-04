# NFL Dashboard V25 Changes

## Summary

Bug fix on top of v24's football icon: the laces were drawn running along the ball's short axis (vertical) instead of its long axis (horizontal), the opposite of how laces actually sit on a real football. Caught by the user right after v24 shipped.

## Changes Made

### `components/HalftimeShow.tsx`
- `drawFootball`: swapped the main lace line and its three cross-rungs from vertical/horizontal to horizontal/vertical — the lace strip now runs along the ball's long (horizontal) axis with short vertical cross-ties, matching real football orientation.

### Mockup (not shipped in the app, kept for reference)
- Same fix applied to the football SVGs in the "Tailgate Break" Artifact mockup for consistency, republished to the same URL.

## Verified

Typecheck and production build clean. Visually re-verified via the same temporary preview harness pattern used for v23/v24 (not shipped) — laces now run horizontally, matching a real ball's orientation when lying with its point ends left/right.

## Rebuild Instructions

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# rsync the extracted source into ./nfl-dashboard/ (see BUILD_INSTRUCTIONS.md)
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open the halftime medallion area and check the football's laces run horizontally (parallel to the ball's long axis), not vertically.
