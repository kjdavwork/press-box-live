# NFL Dashboard V13 Changes

## Summary

Testing V12's new "Projected Winner" UI on a TB @ NYJ matchup surfaced a real bug: the model picked `[WINNER: Buccaneers]` (away team) but returned `[WIN_PROB: 55%]` — which, per the prompt's own definition of that tag as "win probability for the home team," means the *Jets* were favored at 55%. The two tags are generated independently by the LLM in the same response and aren't guaranteed to agree with each other; nothing previously checked or enforced that.

## Changes Made:

### `services/groqService.ts`
- **Prompt**: added an explicit consistency rule — if the home team is picked to win, `WIN_PROB` must be above 50; if the away team is picked, it must be below 50 — and told the model to double-check this before answering.
- **Code-level safety net**: after parsing both tags, checks whether the stated `projectedWinner` matches the home or away team (by name or abbreviation) and flips `homeWinProbability` to `100 - x` if it contradicts the stated winner. Prompt instructions alone aren't reliable enough to trust blindly, so this guarantees the displayed number always agrees with the displayed winner regardless of what the model actually output.

## Rebuild Instructions:

No env/compose changes — same as V9/V10/V12:

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v13-winprob-consistency.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open a few scheduled games and confirm the win-probability bar always agrees with the stated Projected Winner (winner's team should always show >50%).
