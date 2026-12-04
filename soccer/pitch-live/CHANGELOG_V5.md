# V5 — Week navigation (2026-10-17)

The date bar now reads: « Prev Week, ‹ Prev Day, Today, Next Day ›, Next Week ».

## Added

- **Week view.** Prev Week / Next Week move seven days and show the whole week. Prev Day / Next Day go back to a single day, and Today goes back to today's single day.
- **Weeks run Tuesday to Monday**, so a weekend round (Friday to Monday night) and a midweek round (Tuesday to Thursday) each fall inside one week (`getWeekStart` / `getWeekDays` in `utils/date.ts`).
- **RANGE shows both ends in mm/dd/yyyy**, e.g. `RANGE: 10/13/2026 - 10/19/2026`. The heading reads "This Week's Matches" for the current week and "Week of mm/dd/yyyy" for any other.
- In the week view, cards are grouped under a heading for each day (e.g. "Saturday, 10/10/2026"), because a card shows only the kickoff time. The grouping uses the viewer's own date, the same as the kickoff time on the card.
- `fetchScoreboardRange` in `services/espnService.ts`: ESPN rejects dash ranges for soccer, so it makes seven single-date requests in parallel and merges them. It returns `null` only if all seven fail. A partial result is safe because a background poll never removes a match that is already on the board.

## Notes

- Polling runs while the board includes today: today's single day, or the current week. A week-view poll makes seven requests.
- Next Week from Today goes to the following week, not the current one (Today → Prev Week → Next Week reaches the current week). The NFL app works the same way.
- Checked in the browser on MLS: Prev Week from 10/17/2026 showed 10/06–10/12 with day headings, and Next Week then showed this week (10/13–10/19).
