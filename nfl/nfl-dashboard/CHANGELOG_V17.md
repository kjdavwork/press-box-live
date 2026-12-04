# NFL Dashboard V17 Changes

## Summary

Three fixes bundled into one drop per user request: the halftime window was a dead end with no way to check scores/stats, the whole app was hard to use on a phone (tested against a Pixel 9 Pro), and the AI pre-game analysis was talking about the betting line instead of the actual matchup.

## Changes Made:

### `components/GameDetail.tsx` — halftime clickable toggle
- The halftime animation is now clickable, with a "Tap to view Scoring Plays & Stats" hint. Clicking swaps it out for the Scoring Plays list and the collapsible Player Performance box (same components used for `LIVE`/`FINAL`), with a compact "HALFTIME · Tap to return to Halftime Show" strip to toggle back. Previously, Scoring Plays and Player Performance were completely unreachable for the entire halftime window — the animation just replaced them outright with no way back.
- New `isHalftimeStatsView` state and a `showGameDetails` flag (`!isScheduled && (!isHalftime || isHalftimeStatsView)`) gate the Scoring Plays / Player Performance sections consistently whether the game is actually live/final or halftime-with-the-toggle-on.

### Mobile responsiveness pass (Pixel 9 Pro, ~412px viewport)
Diagnosed and fixed by rendering the live dev app inside a fixed-width same-origin iframe (the test environment's real browser window wouldn't resize), confirming each fix visually before and after.

- **`App.tsx`**: the Daily/Weekly toggle and the "RANGE: ..." date badge were `hidden md:flex` — completely inaccessible below 768px, not just cramped. Now always visible; the row stacks under the date title on mobile (`flex-col md:flex-row`) instead of squeezing beside it.
- **`App.tsx`**: the Past Week / Prev Day / Today / Next Day / Future Week button row used to wrap into 3 stacked rows on a phone, pushing real content down. Now scrolls horizontally on mobile (`flex-nowrap overflow-x-auto`, edge-bled to the header's padding) and still wraps normally on desktop.
- **`components/GameDetail.tsx`**: the scoreboard section (team logos, score digits, quarter/clock box) used fixed desktop sizes (112px logos, 96px score digits) that on a phone meant barely fitting one team's logo per screen. Now scales down via responsive Tailwind classes (e.g. `w-16 h-16 md:w-28 md:h-28`, `text-5xl md:text-8xl`) — the whole scoreboard, Last Play, and the start of Scoring Plays now fit together on one mobile screen.
- **`components/GameDetail.tsx`**: Scoring Plays row descriptions were `truncate`d to a single line, which on a narrow phone cut play text down to near-uselessness (e.g. "Evan McPherso..."). Now wraps fully across multiple lines; the row's flex alignment changed from `items-center` to `items-start` so the team logo/badge/score column stays pinned to the top instead of vertically centering against the now-taller text block.
- Stat tables and the collapsible Player Performance section already reflowed correctly on mobile before this pass — left untouched.

### `services/groqService.ts` — AI analysis: less betting talk, more team/player substance
- The pre-game Tavily search query dropped "betting odds" as a search term. Confirmed live (TB @ NYJ preseason) that including it was pulling in betting-pick-farm content — one real response included the phrase "experts have locked in their best bets in favor of the Jets," lifted straight from that kind of site — which crowded out real injury/roster coverage in the 5 result slots. The query now targets injury report, roster news, depth chart, and game preview specifically.
- The real ESPN betting line passed into the prompt is now explicitly framed as "only for picking the correct winner, not something to write about," and a new rule forbids the model from leading with, dwelling on, or restating spread/moneyline/betting-market framing in its written analysis — including not repeating what betting "experts" are picking, even if a search result mentions that. If the search results themselves turn out to be mostly betting content with little real team/player news, the model is told to say that plainly instead of substituting betting talk for analysis.
- **Not live-tested against real Groq/Tavily output** — this dev environment's `.env.local` only has placeholder keys (the real ones are server-only). Verify the actual generated text once deployed.

## Rebuild Instructions:

No env/compose changes — same ESPN/Groq/Tavily endpoints, all already configured.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v17-mobile-halftime-ai.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify:
- Open the app on a phone (or a narrow browser window): the Daily/Weekly toggle and date range should be visible, the day/week nav buttons should scroll horizontally instead of wrapping into 3 rows, and a game-detail modal's scoreboard should fit comfortably without excessive scrolling.
- Open a `HALFTIME` game's detail modal, tap the animation, and confirm Scoring Plays + a collapsed Player Performance box appear, with a way to tap back to the animation.
- Open a `SCHEDULED` game's AI insight and confirm the written analysis reads as team/player-focused (injuries, matchups, storylines) rather than centered on the spread/moneyline or "betting experts."
