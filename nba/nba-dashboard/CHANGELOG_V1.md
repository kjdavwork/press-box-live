# V1 — NBA scoreboard (2026-11-08)

First working drop of **Hardwood Live** (working name), built to the mockup approved on 2026-11-08 (`../mockup/`).

## Added

- **Scoreboard** (`App.tsx`): one day at a time. "Today" is the day ESPN's scoreboard calls current, so the late-night rollover is ESPN's call. ◀ previous day / Today / next day ▶. Groups: My Team (the favorite's game, pinned first), Live, Upcoming, Final. Tip-off times in the viewer's own timezone with its zone label; dates `mm/dd/yyyy`.
- **Game card** (`components/GameCard.tsx`): logo, record, score, status pill (Q3 6:31 / End Q1 / Halftime / Final, Final/OT / tip-off time), TV. While live:
  - timeout pips under each team (7 dots, filled = left);
  - a **BONUS** chip on the team shooting free throws on every foul;
  - a **CLUTCH** tag (4th quarter or OT, 5:00 or less, within 5 points: the NBA's definition);
  - the footer shows the current notice if there is one, otherwise the last play or "End of the 1st Quarter";
  - a pulsing border, and the score flashes when it changes on a refresh;
  - at halftime the footer becomes the compact halftime show.
  Upcoming cards show the spread and over/under; finals show the points leader.
- **In-game notices** (`utils/games.ts`), ported from the NHL app's stoppage and penalty rules to ESPN's NBA play-by-play:
  - **TIMEOUT** (team or official) and **CHALLENGE** pending: shown until play resumes. Substitutions during a break don't count as play. Never longer than 3 minutes.
  - **CHALLENGE** result (succeeds: call overturned, timeout kept / fails: call stands, timeout charged), **REVIEW** (call stands / overturned), **TECHNICAL** / **DOUBLE TECHNICAL**, **FLAGRANT 1**, **FLAGRANT 2**, **EJECTED**: 45 seconds each, like the NHL penalty banner.
- **Halftime show** (`components/HalftimeShow.tsx`): canvas. A dust-mop crew sweeps the home team's court and back every 9 seconds, leaving a sheen. Keys in the home team's color, its logo large at center court, and each sweeper carries the logo. Full size in the detail view (tap for first-half stats, tap again to go back); compact strip on the card. A still frame for viewers who turn off motion.
- **Game detail** (`components/GameDetail.tsx`): board with timeouts, team fouls, fouls to give or "in penalty", and the BONUS chip; the notice banner; On the floor (last play, ESPN win probability); line score; play-by-play by quarter, filterable to Scoring or Stoppages & fouls; box score (starters, bench, DNP reasons, EJ marker, team totals); leaders. Before tip-off: spread and over/under with the sportsbook named, projected winner from the moneyline with the vig removed (Gridiron Live's method), and the injury report. Closes on Escape, ×, or a click outside.
- **My Team** (`components/TeamView.tsx`, `SidePanels.tsx`): pick a favorite (kept in this browser). Team band in the team's colors with record, conference seed, streak, last 10, home and road; today's game card; last 10 results; next six games with time and TV. The favorite's game is pinned first on the scoreboard and summarized in the side rail; the standings open on its conference with its row highlighted.
- **Standings** (side rail): East / West, seeds 1–6, a Play-In (7–10) divider, and an "Outside the play-in" divider. Refreshed every 10 minutes.
- **Polling**: today's board refreshes itself every 30s while any game is live, 60s otherwise (Gridiron Live's self-rescheduling timer). From the NHL app: twice as slow while the tab is hidden, a refresh two seconds after it comes back, and backoff after errors (30s → 60s → 120s). A refresh never removes a game already on the board, a failed fetch keeps the board as it was, and a response for a day the user has left is discarded (Gridiron Live V28). Other days load once.

## How live data is fetched

ESPN's scoreboard has no timeouts, fouls or play-by-play, so every live game's `summary` (about 40KB compressed) is fetched along with each board refresh, at most four at a time. Upcoming games' summaries (for the line on the card) are fetched once and refreshed at most every 10 minutes. Finals use the scoreboard's own leaders; a final's summary (box score) is fetched when it is opened.

## Rules applied on top of ESPN's numbers

- **Bonus**: a team is "in penalty" when ESPN's `bonusState` is anything but `NONE`, or when it already has a team foul in the last 2:00 of the period (NBA rule: the second foul there is a penalty foul). The BONUS chip goes on the other team.
- **Fouls to give** is capped at 1 inside the last 2:00. ESPN's own number looked like a flat 4 − fouls there (MIL, 0 fouls, "4 to give" at 1:55 of Q2 on 2026-11-08).

## Checked (2026-11-08, live Sunday slate, in Chrome)

- Board with five live games, two finals, standings, dark mode; polling every 30s ("Updated" time advanced on schedule).
- Live detail (Nets at Mavericks, Q3): timeouts, fouls, in penalty, BONUS on both sides, last play, win probability, line score, play-by-play.
- An End Q4 card (Jazz at Timberwolves) before ESPN marked it Final.
- My Team with the Timberwolves: band, today's card, last 10, coming up, West standings with the row highlighted.
- Next day (Mon 11/09): lines on the cards where ESPN had posted one; pre-game detail with injury report.
- A final's detail (76ers at Bulls): line score, play-by-play, box score, leaders.
- 412px phone width: no horizontal scroll on the board or the detail view; the box score scrolls inside its own box.
- Notice rules replayed against the 2026-11-08 capture's real plays: TIMEOUT, CHALLENGE pending and result, REVIEW, TECHNICAL and FLAGRANT 1 each fired on the right play; a timeout notice cleared on the next live play.

## Not yet seen on screen

- A live notice as it happens (none was showing while the board was being watched; the rules were checked against recorded plays instead).
- An ejection, a Flagrant 2, a double technical, an overtime game, a postponed game, NBA Cup or Play-In notes, playoff games.
- No halftime countdown: ESPN's feed has no halftime clock.

## Fixed while checking

- Teams with a dark-mode logo (76ers, Raptors) sat higher than the others in table rows: the `<source>` element shifted the baseline.
- The Nets' and Spurs' logos were blank on the big detail board: the light disc behind them used percentage padding, which is measured against the parent, not the logo.
- Cards on other days said "No line posted" before their lines had been fetched. Lines now load for upcoming games on any day, and the card stays blank until they arrive.
