# NFL Dashboard V12 Changes

## Summary

`groqService.ts` has always parsed `[WINNER: ...]` and `[WIN_PROB: XX%]` out of the model's response into `projectedWinner` / `homeWinProbability`, but the UI never displayed them — the tags were stripped from the text and the parsed values silently discarded. This was true even in the original Gemini version. Added a small UI element to actually surface this data now that V11 has it grounded in real search results.

## Changes Made:

### `components/GameDetail.tsx`
- Added a "Projected Winner" row in the AI Insights section, between the analysis text and the "Verified Sources" list: shows the projected winner's name plus a two-team win-probability bar (away team % vs. home team %, derived from `insight.homeWinProbability`).
- Only renders when both `projectedWinner` and `homeWinProbability` are present on the response (naturally hidden during the initial "Awaiting analysis..." state or if parsing ever fails).

## Rebuild Instructions:

No env/compose changes — same as V9-V10:

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v12-winner-ui.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open a scheduled game, confirm a "Projected Winner" row with a win-probability bar appears below the analysis text.
