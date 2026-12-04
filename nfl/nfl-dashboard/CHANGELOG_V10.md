# NFL Dashboard V10 Changes

## Summary

V9 dropped Groq's agentic search tools in favor of a plain chat model, but the model still produced output framed as if it had done a live search:

> "The recent searches returned only sparse preseason injury listings (e.g., Cardinals' TE Tip Reiman (foot) OUT...)... a reliable prediction cannot be made at this time."

`llama-3.3-70b-versatile` has no search tool at all under V9 — there were no "recent searches." The model was narrating specific-sounding injury details from training-time memory (possibly stale, possibly wrong) using search-results phrasing, exactly the honesty problem V8 tried to fix, just recurring on a different model. It also skipped the `[WINNER: ...]` tag and returned `[WIN_PROB: N/A]`, breaking the format `groqService.ts` parses.

## Changes Made:

### `services/groqService.ts` — pre-game prompt, second pass
- Explicitly states the model has no tools and has performed no search; forbids phrasing like "recent searches" / "current reports" / "as of today."
- If the model recalls a specific fact from training, it must caveat it as possibly-outdated recalled knowledge, never present it as verified/current.
- Explicitly forbids refusing to predict — requires a best-guess winner and a numeric win probability (1-99) even under uncertainty, never "N/A" or a refusal.

## Rebuild Instructions:

Same as V9 — no env var or docker-compose.yml changes, just swap the code:

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v10-no-fake-search.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open a scheduled game, confirm the response never claims to have searched, always includes a `[WINNER: ...]` tag and a numeric win probability, and reads as general team analysis (not a fake "search summary").

## Known limitation

This is still prompt-level steering on a model with no actual grounding — it can't be made 100% reliable this way. If the "claims to have searched" behavior recurs, the more robust fix is calling a real search API directly and feeding verified snippets into the prompt ourselves, rather than continuing to patch instructions (see the V5→V9 history note in the repo's `CLAUDE.md`).
