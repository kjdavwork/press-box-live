# NFL Dashboard V8 Changes

## Summary

V7 fixed the 413/429 errors — the AI matchup analysis now loads successfully — but the actual content for a preseason matchup (8 days out) was clearly fabricated rather than grounded:

> "...the Panthers enjoy a short-week rest advantage **(if coming off a Monday night game)**..."

That conditional "if" is the tell: a real search result wouldn't need to be hedged like that. Checked the "Verified Sources" section in the UI — it was empty, confirming `compound-mini` never actually ran a search for this request and just pattern-completed a plausible-sounding answer from training data instead.

Groq's compound systems decide autonomously whether to invoke their built-in search tool per request; there's no documented parameter to force it. So the fix is prompt-level: push the model harder toward actually searching, and explicitly forbid inventing specifics when it doesn't have real data.

## Changes Made:

### `services/groqService.ts` — pre-game prompt rewrite
- Opens with an explicit instruction to use the web search tool now, rather than answering from memory.
- Added a "CRITICAL RULES" block: only state facts the search actually returned; never invent specifics; never hedge with "if"/"assuming" to paper over unknowns; if search comes up thin (common for preseason/far-future games), say so plainly and give a shorter, more general answer instead of fabricating.

## Rebuild Instructions:

Same as V7 — no env var or docker-compose.yml changes, just swap the code:

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v8-grounding-prompt.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open a scheduled game (ideally one closer to kickoff / with real media coverage, e.g. a regular-season game rather than deep preseason) and check whether "Verified Sources" now shows linked citations. For very low-coverage games, expect a shorter, more hedged-honest response ("limited information available...") rather than confident-sounding fabricated details — that's the intended tradeoff.

## Known limitation

There's no way to force `compound-mini` to search — this prompt only makes it more likely to, not guaranteed. If fabrication persists, next options are: switching back to full `groq/compound` (more likely to search, but reintroduces the V6 TPM rate-limit risk) or moving to a plain chat model with an explicit search API call we control ourselves instead of relying on Groq's built-in tool-use judgment.
