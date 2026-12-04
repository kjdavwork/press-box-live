# V4 — Ryder Cup and Presidents Cup (2026-11-11)

Team match-play events get their own view, approved by the user from its mockup. Before this, opening the Presidents Cup from the schedule showed an empty leaderboard: ESPN sends match play in a different shape. Stroke-play events are unchanged.

## Added

- **`components/CupView.tsx`**
  - **Cup score:** both teams' points and the points needed to win (14½ of 28 for the Ryder Cup, 15½ of 30 for the Presidents Cup). One block per point; light blocks are matches that team leads right now. While matches are on the course: a projected final score. A banner when the cup is won, or retained by the holder on a tie (Ryder Cup).
  - **Session tabs** (Fri AM Foursomes, …), each with its score and a live dot; the session being played is picked on its own.
  - **Match rows:** players with headshots and flags on both sides; status in the middle ("2 UP · Thru 11", "AS", "Dormie", "3 & 2", "Halved", or the tee time); an 18-hole strip colored by the team that won each hole (gray = halved, hatched = not needed). Tap for the hole-by-hole card: par, who won each hole, the match score after it.
  - **Points by session** and **How match play scores** panels.
- **`utils/cup.ts`:** match status, points, projection, cup won/retained, session names, team names, points per event (28 / 30), and **who holds the Ryder Cup by year** (`RYDER_HOLDER`: Europe for 2025 and 2027; add the next year after each Ryder Cup). Live-feed notices: each finished match, each finished session, the cup won or retained. On first load, results already in are listed without times, newest session first.

## Changed

- **`services/espnService.ts`:** a match-play event (its `competitions[0]` is a list) is read into `Tournament.cup` (sessions, matches, hole-by-hole); `players` stays empty. ESPN's home/away flips by match; sides are always put in the cup's team order. The schedule shows a cup winner as "EUR 15–13". When ESPN lists a team event with another event in the same week, the team event opens first.
- **`App.tsx`:** the cup view replaces the leaderboard for match play; facts row shows format, matches, to win, holder, TV; phone tab "Matches". Celebrations (eagles, aces) don't apply to match play and are off for it.
- **`components/Panels.tsx`:** Live panel wording for cups; Recent winners shows no "to par" for a cup.
- **`index.css`:** cup styles. Team colors are the mockup's choice: USA red, Europe and International blue.
- **`types.ts`:** `Cup`, `CupTeam`, `CupSession`, `CupMatch`, `CupSide`, `CupPlayer`; `Tournament.cup`; notice kinds `match`, `session`, `cup`.

## Tested (2026-11-11)

- `tsc --noEmit` passes and `npm run build` succeeds.
- The app's own ESPN code run against the finished **2025 Ryder Cup** and **2026 Presidents Cup**: totals match ESPN's (EUR 15–13, USA 17–13), every session score adds up, the Hovland–English match shows as halved without being played, the feed ends with "Europe wins the Ryder Cup with 15 points".
- In the user's Chrome (dev server): both cups opened from `#event-<id>`, desktop and 412 px phone width, dark theme; a match's hole-by-hole card opens. Fixed during testing: class names that clashed with the eagle banner and the scorecard (`.banner`, `.cup`, `.sc`, `.who`), and "International" overlapping the score on phones (abbreviations there now).
- This week's Austin Championship still loads as a normal leaderboard.
- Live rules checked with made-up in-progress matches (n UP, AS, projected points, a finished match's feed line).
- **Not seen live:** the next Ryder Cup is September 2027 (Adare Manor) and the next Presidents Cup 2028. ESPN's live fields for a match in progress (`status.thru`, per-hole values before a match ends) are assumed from the finished data; check them then.

## Deploy

Same steps as V3 (no nginx or Dockerfile changes). Verify it landed: `grep -n "RYDER_HOLDER" <docker>/pga-dashboard/utils/cup.ts`.
