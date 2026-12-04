# NFL Dashboard V14 Changes

## Summary

The win-probability percentage shown in V12/V13's "Projected Winner" UI was purely an LLM guess — Groq isn't running a real statistical model, it's just pattern-completing a plausible-looking number. Turns out ESPN's own `summary` endpoint (already used by `espnService.ts` for box scores) includes a real sportsbook line via a `pickcenter` field — no new API or key required. This drop switches the win-probability display to use that real data when available, falling back to the AI's own estimate only when no line has been posted yet.

Verified against the live Panthers @ Cardinals (8/6) game: ESPN returned DraftKings' actual line (CAR -1.5, Panthers moneyline -125 / Cardinals +105, O/U 36.5), which converts (moneyline → implied probability, devigged) to Panthers 53% / Cardinals 47% — matching the real spread.

## Changes Made:

### `types.ts`
- Added `GameOdds` interface: `provider`, `spread`, `favoriteTeamId`, `overUnder`, `homeMoneyline`, `awayMoneyline`, `homeWinProbability`, `awayWinProbability`.

### `services/espnService.ts`
- Added `fetchGameOdds(gameId): Promise<GameOdds | null>` — hits the same `/summary?event=` endpoint already used elsewhere, reads `pickcenter[0]`, and converts both teams' moneylines to implied win probability with the standard formula, then normalizes (devigs) them to sum to 100%. Returns `null` if no line has been posted yet (e.g. very early preseason scheduling) rather than guessing.

### `services/groqService.ts`
- `getGameInsights` now accepts an optional `odds?: GameOdds | null` parameter.
- When present, the real line (spread, moneyline, over/under) is included in the prompt as grounding context, and the model is explicitly told its prediction MUST match the real favorite — the AI's narrative should agree with reality now, not just search-result vibes.

### `components/GameDetail.tsx`
- Fetches `fetchGameOdds` alongside the AI insight fetch for scheduled games (odds fetched first, then passed into `getGameInsights` so the prompt has it from the first load, not just on manual refresh).
- The "Projected Winner" UI now prefers real odds (`gameOdds`) over the AI's own `insight.projectedWinner`/`homeWinProbability`, falling back to the AI estimate only when ESPN has no line yet.
- Added a small source label ("Projected Winner · DraftKings Line" vs "· AI Estimate") so it's honest about where the number came from, plus a "Spread X · O/U Y" line when real odds are shown.

## Rebuild Instructions:

No env/compose changes — no new API/key, just reuses the existing ESPN calls:

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v14-real-odds.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open a scheduled game with a posted line — the Projected Winner card should say "· DraftKings Line" (or whatever book ESPN has) and show a real spread/O/U, with the probability bar matching that book's moneyline. For a game with no posted line yet, it should say "· AI Estimate" instead, same as before.
