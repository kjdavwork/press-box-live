# NFL Dashboard V6 Changes

## Summary

V5's Groq integration hit a rate limit immediately in production:

```
Rate limit reached for model `meta-llama/llama-4-scout-17b-16e-instruct`... on tokens per minute (TPM):
Limit 30000, Used 25508, Requested 17167
```

`groq/compound` (the full agentic model) can issue multiple internal search/tool calls per single request. The pre-game prompt asks it to research 5 separate variables (injuries, weather, betting lines, history, travel), so one request could burn a large chunk of the free tier's 30k TPM budget — worse combined with the in-memory `insightCache` resetting on every page reload during testing.

## Changes Made:

### `services/groqService.ts`
- `SEARCH_MODEL` changed from `groq/compound` to `groq/compound-mini` — same built-in web search grounding, but capped to a single tool call per request, which keeps per-request token usage well under the TPM limit at the cost of shallower research (it may not search all 5 prompted variables individually anymore).
- No other logic changed — same prompts, same tag parsing, same `sources` mapping from `executed_tools[*].search_results`.

## Rebuild Instructions:

Same as V5 — no env var or docker-compose.yml changes needed this time, just swap the code:

1. **Stop current container:**
   ```bash
   sudo docker compose down nfl-dashboard
   ```
2. **Extract new version and sync in** (see repo `CLAUDE.md` for the scp/rsync flow):
   ```bash
   unzip nfl-dashboard-docker-v6-compound-mini.zip
   ```
3. **Rebuild and start:**
   ```bash
   sudo docker compose build --no-cache nfl-dashboard
   sudo docker compose up -d nfl-dashboard
   ```
4. **Verify:** hard-refresh, open a scheduled game, confirm AI matchup analysis loads without a 429.

## If this still isn't enough

Options if `compound-mini` still hits rate limits under real usage:
- Upgrade to Groq's paid Dev Tier for higher TPM limits.
- Trim the pre-game prompt to research fewer variables per call.
- Add explicit retry/backoff in `groqService.ts` for `429` responses instead of immediately falling back to the generic "unavailable" message.
