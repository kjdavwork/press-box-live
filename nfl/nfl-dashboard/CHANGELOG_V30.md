# NFL Dashboard V30 Changes

## Summary

Two timezone fixes for viewers outside US Eastern (prompted by a Pacific-time user).

## Changes Made

### `utils/nflDate.ts`
- `getNflToday()` now returns the **earlier of** the Eastern calendar day and the browser's own calendar day (was Eastern only, V28). Eastern-only fixed browsers running ahead of Eastern but rolled a Pacific viewer over to Monday at 9pm their time — after that, a fresh page load or the "Today" button showed Monday's game instead of the Sunday slate. A day's games now stay up until midnight Eastern *and* midnight local, whichever comes later. No change for a browser on Eastern time.
- New `formatKickoffTime(isoStartTime)` — kickoff time in the viewer's own timezone with that zone's label, e.g. `1:00 PM EDT` / `10:00 AM PDT`.

### `components/GameCard.tsx`, `components/GameDetail.tsx`
- Scheduled-game kickoff times use `formatKickoffTime`. The card previously formatted the time in the browser's local zone but appended a hardcoded `ET`, so a 1:00 PM ET game read "10:00 AM ET" in Pacific. The modal showed local time with no zone label at all.

## Verified

- `npx tsc --noEmit` clean; `npm run build` clean.
- `getNflToday()` and `formatKickoffTime()` exercised under `TZ=UTC`, `America/New_York`, `America/Los_Angeles` and `Pacific/Honolulu` at 8:30pm ET Sunday, 12:30am ET Monday, and either side of Pacific midnight: UTC and Eastern roll to Monday at midnight Eastern; Pacific holds Sunday until its own midnight; Honolulu still on Sunday at 3am ET.
- Not checked in a browser.

## Rebuild Instructions

No env/compose changes. Standard flow in `BUILD_INSTRUCTIONS.md`.

Verify the deploy landed: `grep -rn 'formatKickoffTime' <docker>/nfl-dashboard/components/` (4 hits).
