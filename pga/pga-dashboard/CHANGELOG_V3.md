# V3 — Past events from the Schedule panel (2026-11-10)

## Fixed

- **Opening a finished event showed this week's event instead.** Once an event is over, ESPN's scoreboard ignores `?event=<id>` and answers with the current week's event. `fetchBoard` then took that event's leaderboard as well, so `#event-<id>` for, say, the World Wide Technology Championship showed the Austin Championship. Now, when the scoreboard doesn't return the event asked for, the app reads that event's leaderboard, takes its start day, and asks the scoreboard for that day (`?dates=20261105`), which still returns the old event with every hole. Checked 2026-11-10 against ESPN for the WWT, Bermuda, Bank of Utah and Biltmore events. If even that fails, the leaderboard shows without hole-by-hole scores.

## Added

- **Schedule panel links.** Each "Recent winners" event opens that event's leaderboard. A new "All events this season" list (folded by default) links every event that has started. Upcoming events stay plain text (their fields are empty).
- **A way back.** While another event is open, a note above the leaderboard reads "A past event, opened from the schedule", and both it and the Schedule panel offer "Back to this week".
- Opening an event clears the player search, closes any scorecard, switches phones to the Leaderboard tab and scrolls to the top.

The Presidents Cup is in ESPN's calendar and gets a link too; it's a team match-play event, so its leaderboard won't look like a stroke-play one.

## Changed files

`services/espnService.ts` (`fetchBoard`), `components/Panels.tsx` (`SchedulePanel`), `App.tsx` (event switching, the note), `index.css`.

## Tested (2026-11-10)

- `tsc --noEmit` passes; `npm run build` succeeds.
- The built app against real ESPN data through a local proxy (standing in for nginx's `/espn/`), in headless Chrome:
  - `#event-401850979` showed the World Wide Technology Championship with all 120 players, the playoff banner, the past-event note, and Blades Brown's round 4 scorecard filled in hole by hole (plus his Playoff tab). Requests: scoreboard by event (answered with Austin), the WWT leaderboard, then the scoreboard by date.
  - The current page showed the Austin Championship with the Recent winners as links.
- Not clicked through by hand: following a link and "Back to this week" (both just change the address, which the app already followed in V1).

## Deploy

Same steps as V1. Verify it landed: `grep -n 'dates=' <docker>/pga-dashboard/services/espnService.ts`.
