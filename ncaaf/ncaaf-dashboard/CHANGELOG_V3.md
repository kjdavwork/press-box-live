# V3 — CFP rankings all week (2026-11-09)

Fixes the rankings panel disagreeing with the ranks on the game cards (reported by the user on the V2 deploy, Monday 11/09).

## The problem

The game cards show ESPN's ranking for each team, which follows the College Football Playoff committee once it has released rankings. The panel took the committee's list from ESPN's rankings data, but ESPN drops it from that data every Sunday when the new AP and Coaches polls come out, until the committee's next release on Tuesday night. In between, the panel fell back to AP, so from Sunday to Tuesday night the panel (AP: Georgia #1) and the cards (committee: Miami #1) disagreed.

## Changed

- **Rankings panel** (`services/espnService.ts` `fetchRankings`, `components/SidePanels.tsx`): when ESPN's rankings data has no committee list, the app fetches the committee's most recent release from ESPN's second API server (`sports.core.api.espn.com`, ranking 21). The panel shows the CFP list all week, so it matches the cards, and its note says which release it is ("Committee rankings released 11/03/2026"). AP is still one click away. The panel still shows AP only before the committee's first release of a season.
  - That list gives only team IDs. Names and current records come from the AP and Coaches top 25s already loaded. Any other team is looked up on ESPN's team page (2 small requests on 11/09: Missouri, Florida). The "also receiving votes" and "dropped out" lists are not used for records: ESPN fills them with placeholders or last week's records (Missouri "0-0", Florida "5-3").
- **Rankings refresh every 15 minutes** (`App.tsx`). Before, they loaded only once, when the page opened, so a screen left open never saw a new poll. A failed refresh keeps what's on screen.
- **`nginx.conf`**: the ESPN proxy now serves two routes from one block. `/espn/` goes to `site.api.espn.com` (unchanged) and `/espn-core/` goes to `sports.core.api.espn.com`, with the same 10-second cache, GET only. Certificate check depth raised from 3 to 4: the core server's chain is 4 certificates deep (Sectigo, cross-signed).
- **`vite.config.ts`**: matching `/espn-core/` route for `npm run dev`. The routes now end in `/`, because Vite matches by prefix and `/espn` would also catch `/espn-core/...`.

## Tested (2026-11-09, Monday night)

- Docker image built with `--no-cache` and run on a compose-like network. Both routes returned 200 with caching (MISS, then HIT). POST refused (403).
- In the browser: the CFP button is active and selected by default, and all 25 panel ranks and records match the Top 25 cards (Miami #1 … Boise State #25). The AP button still works (Georgia #1). No console errors.
- `tsc --noEmit` passes.
- Not yet seen: Tuesday night, when the committee's new release appears in ESPN's main rankings data and the panel switches back to it (that path is V1's, unchanged). The 15-minute refresh should pick it up without a reload.

## Deploy

Same three steps as V2: rsync from the build machine to staging, rsync into `<docker>/ncaaf-dashboard`, scoped `build --no-cache` + `up -d ncaaf-dashboard`. Verify it landed: `grep -n "CFP_RANKING_ID = '21'" <docker>/ncaaf-dashboard/services/espnService.ts`. After start-up, run `curl -sI http://localhost:3012/espn-core/v2/sports/football/leagues/college-football/rankings/21 | grep -iE '^HTTP|x-cache'` (expect 200).
