# NFL Dashboard V29 Changes

## Summary

Every date shown in the UI is now `mm/dd/yyyy`.

## Changes Made

### `utils/nflDate.ts`
- New `formatDisplayDate(date)` — the single display format, `mm/dd/yyyy`.

### `App.tsx`
- `RANGE:` badge shows `10/04/2026` in daily view and `10/01/2026 - 10/07/2026` in weekly view (was the raw ESPN query value, `20261004` / `20261001-20261007`). Driven by a new display-only `displayRange`; `apiDateParam`/`formatDate` are untouched, since ESPN's `dates=` param still requires `YYYYMMDD`.
- Daily heading for a day other than today: `Sunday, 10/04/2026` (was `Sunday, October 4`). The weekday name is kept. Today still reads "Today's Games".
- Weekly heading: `Week of 10/01/2026 - 10/07/2026` (was `Week of Oct 1 - Oct 7`).

Not changed: kickoff times on game cards and the "Last sync" clocks — those are times, not dates. No other dates are rendered anywhere in the app.

## Verified

- `npx tsc --noEmit` clean; `npm run build` clean.
- Not checked in a browser.

## Rebuild Instructions

No env/compose changes. Standard flow in `BUILD_INSTRUCTIONS.md`.

Verify the deploy landed: `grep -n 'formatDisplayDate' <docker>/nfl-dashboard/App.tsx`.
