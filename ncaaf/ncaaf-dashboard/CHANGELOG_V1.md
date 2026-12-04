# V1 — FBS scoreboard (2026-11-07)

First working drop, built to the mockup approved on 2026-11-07 (`../mockup/`), with Top 25 as the default view.

## Added

- **Scoreboard** (`App.tsx`): one FBS week at a time, using ESPN's own week numbers (Week 9 / Week 10 / Week 11 / This Week). With no week chosen, ESPN decides which week is current. Games are grouped by day within the week, in the viewer's own timezone. The RANGE badge shows the first and last kickoff dates of the week (`mm/dd/yyyy`).
- **Conference rail**: ★ Top 25 (default), All FBS, and the 11 FBS conferences, each with its game count and a red dot when a game is live. The last choice is remembered in the browser.
  - Top 25: games with a ranked team, live first, then upcoming, then final, best rank first.
  - All FBS: one section per conference for its conference games, then a Non-conference section.
  - One conference: its conference games, then its teams' non-conference games.
- **Game card** (`components/GameCard.tsx`): school logo, rank, overall and conference record, score, possession dot, status pill (quarter and clock / Half / Final, Final/OT / kickoff time in the viewer's zone), TV network, conference or "Non-conf" tag. The footer shows down and distance plus a red-zone flag on live games, the passing leader on finals, and the game note or venue on upcoming games.
- **Team logos** (`components/TeamLogo.tsx`): ESPN logo images, with ESPN's dark-background variant in dark mode, and a colour tile as fallback.
- **Game detail** (`components/GameDetail.tsx`): scoreboard header, down and distance with last play and ESPN's win probability (live), line, O/U and moneyline-implied odds (scheduled), line score, scoring plays (newest first), team stats, and a Player Performance section (offense/defense, per team; collapsed until the game is final). Re-fetches every 30s while live. Closes on Escape, ×, or a click outside.
- **Side panel** (`components/SidePanels.tsx`): CFP and AP rankings, each team with its result this week (CFP falls back to AP before the committee's first release). In a conference view it switches to that conference's real ESPN standings (conference record, overall, streak).
- **Polling** carried over from Gridiron Live: a self-rescheduling poll (30s while anything is live, 60s otherwise), only for the current week. Background polls never remove a game, a failed fetch keeps the board as it was, and a response for a week the user has left is discarded.

## Notes

- Checked in the browser on 2026-11-07 during the late Saturday window, with live games on the board: live cards, down and distance, a red zone, the detail view of a live game (scoring plays, line score, win probability), SEC view with standings, Week 9, and a 412px-wide phone layout (no horizontal scroll). No console errors.
- Not yet seen on screen: halftime, an overtime final, a postponed game, a scheduled game's odds in the detail view (only two games were still scheduled), and a week with no games.
- The detail view takes score, clock and situation from the board's copy of the game (refreshed by the board's poll) and only fetches scoring plays, stats and odds itself, so those two can be up to 30s apart.
- FCS and the postseason (bowls, CFP) are not included — v2 and v3. The week buttons stop at weeks 1 and 15.
