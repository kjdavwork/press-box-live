# NFL Dashboard V9 Changes

## Summary

V8 fixed the fabrication problem, but hit a *third* distinct Groq free-tier rate limit almost immediately:

```
Rate limit reached for model `openai/gpt-oss-120b`... on tokens per minute (TPM):
Limit 8000, Used 5813, Requested 6009
```

`groq/compound`/`compound-mini` route requests through several internal models we don't control, each with its own tight, unpredictable free-tier TPM cap (`meta-llama/llama-4-scout-17b-16e-instruct` in V6, an unnamed model behind the 413 in V7, now `openai/gpt-oss-120b` here — already at 5813/8000 tokens used before this request even landed, meaning something else in the org shares this same quota). Chasing each one individually wasn't converging.

## Decision

Dropped Groq's agentic "compound" systems entirely in favor of a plain chat model with no built-in tool-use. Trade-off: no more live web grounding (no real injury reports / odds / weather), in exchange for reliability — plain chat models have far more generous free-tier limits and no unpredictable internal routing.

## Changes Made:

### `services/groqService.ts`
- Both the pre-game and live-game paths now use `llama-3.3-70b-versatile` (previously only the live-game path did; pre-game used `groq/compound-mini`).
- Rewrote the pre-game prompt: explicitly tells the model it has **no real-time data** and must not invent specific injury names, point spreads, or weather conditions — keeps the analysis general (team profile, style matchup, storylines) instead.
- Removed the `executed_tools`/`search_results` → `sources` mapping entirely (dead code now — a plain chat model has no tool results to report).
- Removed the `sources` field from `GameInsightResponse`.

### `components/GameDetail.tsx`
- Removed the "Verified Sources" section (rendered `insight.sources` as link chips) — nothing populates it anymore.

## Rebuild Instructions:

Same as V7/V8 — no env var or docker-compose.yml changes, just swap the code:

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v9-plain-chat.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open a scheduled game, confirm the AI matchup analysis loads without a 429/413, and reads as general team analysis rather than claiming specific real-time facts.

## If real-time grounding is wanted later

Not attempted here — options are: Groq's paid Dev Tier (higher rate limits, no more free-tier whack-a-mole), or calling a dedicated search API directly from the app and feeding results into the prompt ourselves, rather than relying on Groq's built-in (rate-limit-fragile) tool judgment again.
