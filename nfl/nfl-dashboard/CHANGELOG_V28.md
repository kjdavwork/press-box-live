# NFL Dashboard V28 Changes

## Summary

Keeps the full Sunday slate on the board until midnight Eastern. Reported: early Sunday games "fall off" the dashboard later in the day.

**Root cause not reproduced.** ESPN's `/scoreboard?dates=YYYYMMDD` was checked after the fact for Sunday 2026-09-27 and returns all 14 games for that date, Sunday Night Football included (it buckets by Eastern calendar day), and there is no client-side filter on the games list. Whether ESPN ever omits games from a same-day response *while* games are in progress could not be checked on a non-game day. So this drop closes every path in the dashboard's own code by which a game could leave the board before midnight, rather than fixing one confirmed cause.

## Changes Made

### `utils/nflDate.ts` (new)
- `getNflToday()` — the current **US Eastern** calendar day, as a local-midnight `Date`. Replaces every `new Date()` used to mean "today" in `App.tsx`. Previously "today" was the browser's own local date, so a browser whose clock/timezone runs ahead of Eastern (e.g. one reporting UTC) rolled over to Monday at 8pm ET — a reload or the "Today" button then showed Monday's single game and none of Sunday's. No behavior change for a browser already on Eastern time.

### `App.tsx`
- Initial `currentDate`, `resetToToday()`, the "Today's Games" label check, and the poll's `isToday` check all use `getNflToday()`.
- Background polls can now only update or add games, never remove one. `loadGames(true)` merges the new response over the previous list (`gamesRef`): a game missing from the new response keeps its last known state (logged as `[Dashboard] Keeping games missing from refresh: [...]`), re-sorted by kickoff time. An initial load or a date/week change still replaces the list outright.
- A failed background poll no longer blanks the grid — the previous games stay up and "Last sync" keeps its old time, instead of flashing "No Games Scheduled" until the next successful poll.
- A fetch that resolves after the user has already moved to a different day/week is discarded (`latestDateParamRef`) instead of overwriting the new view.

### `services/espnService.ts`
- `fetchNflScoreboard` returns `null` on a failed fetch (was `[]`), so the caller can tell "fetch failed" from "ESPN answered: no games".

## Verified

- `npx tsc --noEmit` clean; `npm run build` clean.
- `getNflToday()` exercised under `TZ=UTC`, `America/New_York` and `America/Los_Angeles` at 8:30pm / 11:59pm / 12:01am Eastern on a Sunday (EDT and EST): returns Sunday until Eastern midnight in all three, where the browser-local date under UTC had already moved to Monday.
- **Not verified:** the merge/keep path against a real live Sunday — no NFL games on the day this was built. On the next Sunday, the browser console line `Keeping games missing from refresh` appearing would confirm ESPN does drop games mid-day.

## Rebuild Instructions

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# rsync the extracted source into ./nfl-dashboard/ (see BUILD_INSTRUCTIONS.md)
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify the deploy landed: `grep -n 'getNflToday' <docker>/nfl-dashboard/App.tsx`.
