# V1 — Fairway Live, PGA Tour leaderboard (2026-11-09)

First working drop, built to the mockup approved on 2026-11-09 (`../mockup/`). It goes through the app's own ESPN proxy from the start, like NCAAF Live and Hardwood Live.

## Added

- **Leaderboard** (`components/Leaderboard.tsx`): ESPN's current PGA Tour event, in ESPN's order. Columns: position, places gained or lost this round, ★, player (flag, amateur mark), to par (red under par), thru (tee time before a player starts, `*` for a 10th-tee start, F, PO in a playoff), today, R1–R4, total strokes. Find a player by name.
  - **Cut line:** the projected cut (top 65 and ties) from the end of round 1 until ESPN posts the real cut, then the real cut, with missed-cut, withdrawn and disqualified players listed below it.
  - **Playoff:** a banner with each playoff hole as it's played, and a Playoff chip on the players in it.
- **My Players:** ☆ on any row pins that player in a section at the top of the leaderboard. Kept in the browser (localStorage); nothing is pinned to start with.
- **Scorecard** (`components/Scorecard.tsx`): tap a name. Headshot, status line (tee time, thru, finished with earnings, missed cut), each round hole by hole with yards and par, circles for birdies and squares for bogeys, eagles to doubles counted, playoff holes, position after each round. Closes with ×, Escape or a click outside.
- **Live notices** (`utils/golf.ts`, `components/Panels.tsx`): ESPN has no event feed, so the app compares each refresh with the one before. It reports eagles and aces, 4+ birdies in a row, −7 or better for the day (and each new low), lead changes (quiet on Thursday until someone reaches −4), projected-cut moves, the cut, a new round under way, the playoff (start and each hole), and the winner. My Players also get their own birdie and bogey lines. A notice puts a chip on the player's row for 20 minutes. On first load, the current round's eagles are listed under "Earlier this round".
- **Course panel:** par, yards, the field's scoring average on each hole with a difficulty rank and a bar above or below par, the hardest and easiest holes, and ESPN's stat leaders (driving distance, accuracy, greens, putting).
- **Schedule panel:** this week's event, the next three, and the winners of the last three.
- **Events:** when ESPN lists two events in one week (an opposite-field event), buttons switch between them. `#event-<id>` in the address opens a specific event, including past ones.
- **Phones:** below 960px the side panels become tabs (Leaderboard, Live, Course, Schedule).
- **Refresh:** every minute while play is on, every 5 minutes otherwise; half as often in a hidden tab; backs off on errors. A failed refresh keeps the board as it was, and a refresh never takes a player off the board.
- **Proxy:** `nginx.conf` forwards `/espn/` to `site.api.espn.com` with the 10-second shared cache (copied from NCAAF Live and Hardwood Live). `vite.config.ts` has the same route for `npm run dev`.

## Tested (2026-11-09, Monday night, no golf live)

- `tsc --noEmit` and the production build pass. The Docker image builds and serves the app; both ESPN addresses answer through the proxy, and the leaderboard compresses from 233 KB to 30 KB for the browser.
- In the user's Chrome with last week's final event (World Wide Technology Championship): the playoff banner (Brown 4–4, James 4 and no second score, as ESPN recorded it), final positions, movement, the cut (75 made, 45 below the line), course stats, the three previous winners, ★ My Players, and Ben James's scorecard. All data requests went through `/espn/`, and there were no console errors.
- The notice rules ran against real data in a test script that replayed rounds 2 and 4 as 5-minute refreshes. The projected cut ended at −5, and Sunday's notices followed Brown's charge to the tie at −23.
- **Not seen yet:** a live round (thru, tee times, chips appearing, the projected cut in the leaderboard), a weather suspension, a withdrawal or disqualification, an opposite-field week, the Tuesday-to-Wednesday gap when ESPN's next event has no field, and the phone layout in a real browser (it uses the mockup's CSS, which was laid out for phones).

## Notes

- Per-player statuses other than finished and missed cut (`STATUS_FINISH`, `STATUS_CUT`) are guesses at ESPN's names, with fallbacks; check them during the first live round.
- No-cut events (the Hero World Challenge's 20-player field) never show a cut line: the projection needs more than 65 players.
- The feed is kept in memory, so it starts over when the page reloads.
