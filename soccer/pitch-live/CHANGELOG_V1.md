# V1 — MLS scoreboard (2026-10-04)

First working drop. Replaces the scaffold placeholder with the MLS scoreboard, built to the mockup approved on 2026-10-04.

## Added

- **Scoreboard** (`App.tsx`): sticky bar, Prev Day / Today / Next Day, card grid, daily view only. Polls today's date every 30s while a match is live or at halftime, otherwise every 60s; past and future dates are loaded once.
- **Polling hardening carried over from the NFL app's V28**: a background poll never removes a match already on the board, a failed fetch keeps the previous list, and a response for a date the user has left is discarded.
- **Match card** (`components/MatchCard.tsx`): home team first, status pill, score, goal scorers under each team, and a latest-event footer on live cards.
- **Match detail** (`components/MatchDetail.tsx`): two-sided events timeline (newest first, with halftime / full-time / kickoff markers), eight team-stat comparison bars, starting lineups with formation and "off NN'" markers. Refreshes every 30s while the match is in play. Closes on Escape, the × button, or a click outside.
- **ESPN mapping** (`services/espnService.ts`): `fetchScoreboard` and `fetchMatchDetail`, plus the soccer status table.

## Notes

- The card's scorers and latest-event footer come from the scoreboard feed's `details`, which carries goals and cards but not substitutions. The mockup's footer could also show a substitution; the live card shows the latest goal or card instead, which avoids a summary request per live match on every poll.
- Scorer names are ESPN's `shortName` minus the initial ("de la Torre", not the mockup's "Torre").
- Checked against the finished 09/26/2026 matchday (13 matches) and an upcoming match. **No MLS match was live while this was built**, so the live pill, halftime state, live-card footer and in-play refresh have not been seen against real live data.
- Odds are not included (three-way market, deferred).
