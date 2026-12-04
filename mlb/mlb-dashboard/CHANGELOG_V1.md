# V1 — Diamond Live (2026-11-11)

The MLB scoreboard, built to the mockup the user approved on 2026-11-11. React + TypeScript + Vite, nginx with this app's own ESPN proxy (`/espn/`, copied from Hardwood Live), its own Docker context.

## What's in it

- **Scoreboard by day** with ◀ / Today / ▶, grouped My Team, Live, Upcoming, Final. `#day-YYYYMMDD` in the address opens a given day.
  - Live cards: inning (▲/▼ 7th, Mid/End 7th), a small diamond with runners, balls-strikes, outs, pitcher and batter, last play.
  - Upcoming: probable pitchers (W-L, ERA); "Delayed · was 1:40 PM" once a game is past its first-pitch time without starting (or ESPN says delayed); Postponed / Suspended / Canceled.
  - Final: winning, losing and saving pitchers, R/H/E; "Final/10" for extra innings.
- **Seventh-inning stretch** (canvas): ballpark at dusk in the home team's colors, lit scoreboard with the logo, fans doing the wave, organ notes. On the card (strip) and the detail view, during the middle of the 7th. Still frame for reduced motion.
- **Game detail** (sheet; full screen on phones):
  - **Live / Summary:** the field with runners' names, batter (today's H-for-AB) and pitcher (pitch count) with headshots, count dots, each pitch of the at-bat (type, speed) in a strike zone; decisions and attendance once final; line score; win-probability chart; balls in play; scoring plays.
  - **Play-by-play** by half-inning, newest first, with a Scoring filter.
  - **Box score:** batting and pitching for both teams.
  - **Preview:** probable pitchers, odds (moneyline turned into win chances with the margin taken out, line, over/under), first pitch, ballpark, TV, records.
- **Standings:** AL / NL, by division or wild card (the third wild card's cut line), with ESPN's clinch marks.
- **My Team:** a favorite kept in the browser; its games pinned on the board; a page with record, wild-card position, streak, last 10, home/road, run differential, today's game, last 10 results and next games. Panel in the rail on the Games view.
- **Today:** ESPN's current day, except once every game on it is over and the browser's date is later, the browser's date (ESPN keeps the previous day until about midday Eastern; found on Hardwood Live 2026-11-11).
- **Polling:** board every 30s while anything is live, 60s otherwise; an open live game every 15s; twice as slow in a hidden tab; backoff on errors; a refresh never drops a game from the board.

## Files

`App.tsx`, `types.ts`, `services/espnService.ts` (the only file reading raw ESPN JSON), `utils/baseball.ts` (play-by-play state, wild card, odds), `utils/date.ts`, `components/GameCard.tsx`, `GameDetail.tsx`, `Charts.tsx` (logo, diamonds, field, strike zone, win probability, balls in play, line score), `Stretch.tsx`, `SidePanels.tsx` (standings, My Team panel), `TeamView.tsx`, `index.css` (the mockup's styles minus its replay bar), `nginx.conf`, `Dockerfile`, `vite.config.ts`.

## Tested (2026-11-11, offseason)

- `tsc --noEmit` passes; `npm run build` succeeds.
- The app's ESPN code run against real data: the 09/20/2026 slate (15 games, final scores, R/H/E, decisions, probables, TV), one game's summary (614 plays, box score, odds, attendance, win probability), the play-by-play state partway through (count, outs, runners, pitcher and pitch count, batter) and at the middle of the 7th (stretch), standings (clinch marks), a team schedule, and World Series Game 5. Today resolved to 11/11 with no games.
- In the user's Chrome (dev server): 09/20/2026 via `#day-20260920`, the Mets as favorite, the board, the game summary and play-by-play, desktop and 412 px phone width, dark theme. Fixed while testing: team logos on white discs (detail header, My Team) used ESPN's white dark-mode logo and disappeared; the balls-in-play chart's height is capped.
- Docker: the image builds and serves the app. Locally the `/espn/` proxy returned 502 because the container's first DNS server (the local network's DNS server) refuses its lookups; the NBA image (same nginx config, working on the server) fails the same way here, so check the proxy on the server after deploying.

## Not seen yet (no games until spring training, late February 2027)

- A game in progress: ESPN's scoreboard `situation` (count, outs, runners, batter, pitcher) and the live status wording ("Top 7th", "Mid 7th") are read defensively; the open game's at-bat view uses the play-by-play rules verified on finished games. Check: live cards, the at-bat view, the stretch, a rain delay, a postponement, extra innings, a doubleheader note, the Today rollover in the morning.
- Pitchers' season stats on finished days are ESPN's current numbers, not as of that day.

## Deploy

**Deployed 2026-11-11 and confirmed working by the user** (the `/espn/` proxy works on the server). First deploy. Host port **3015** (confirmed free by the user 2026-11-11). Same pattern as the other apps: compose service `mlb-dashboard`, build context `<docker>/mlb-dashboard`, staging `<staging>/mlb-dashboard`. Verify it landed: `grep -n "Diamond Live" <docker>/mlb-dashboard/index.html`; then `curl -sI http://localhost:3015/espn/apis/site/v2/sports/baseball/mlb/scoreboard | grep -iE '^HTTP|x-cache'`.
