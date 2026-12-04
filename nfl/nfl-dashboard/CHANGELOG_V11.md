# NFL Dashboard V11 Changes

## Summary

V5 through V10 tried to get real-time grounding out of Groq's built-in agentic tools (`groq/compound`, `groq/compound-mini`) or steer a plain chat model into being honest about not having any — five rounds of rate-limit whack-a-mole and prompt patching, documented in the CLAUDE.md history note. This drop replaces all of that with real grounding: the app now calls Tavily's search API directly and feeds actual results into the Groq prompt, rather than relying on Groq's own (rate-limit-fragile, sometimes dishonest) tool judgment.

Tavily was already in use for a sibling NHL predictor project, so this reuses that same API/key rather than introducing a new provider.

## Changes Made:

### New: `services/tavilyService.ts`
- `searchMatchupContext(query): Promise<SearchResult[]>` — calls `POST https://api.tavily.com/search` directly via `fetch` (no SDK), `topic: "news"`, `time_range: "week"`, `max_results: 5`.
- Returns `{ title, url, content }[]` for whatever Tavily actually found.

### `services/groqService.ts`
- Pre-game path now calls `searchMatchupContext` first with a query built from the matchup (`"${away} at ${home} NFL injury report betting odds weather preview"`).
- The Groq prompt embeds the raw search result snippets and instructs the model to answer *only* from what's in them — explicitly forbidding outside knowledge/guesses and forbidding "current"/"recent" framing for anything not actually in the results.
- Still requires a committed `[WINNER: ...]` + numeric `[WIN_PROB: ...]` even if search coverage is thin (never "N/A"/refusal), consistent with V10.
- `insight.sources` is now populated from the real Tavily URLs used in the prompt — no longer relies on the model self-reporting (and potentially fabricating) what it "searched."
- If the Tavily call itself fails, that's caught and logged separately; the Groq call still proceeds with "(no search results found)" in the prompt rather than failing the whole request.

### `components/GameDetail.tsx`
- Restored the "Verified Sources" chip row (removed in V9) — now backed by real citations again.

### Build plumbing
- `vite.config.ts`: added `process.env.TAVILY_API_KEY` alongside the existing Groq key injection.
- `Dockerfile`: added `ARG TAVILY_API_KEY`, appended to `.env.local` at build time.
- `.env.local`, `README.md`, `BUILD_INSTRUCTIONS.md`: updated for the new required env var.

## Rebuild Instructions:

**This one needs a new env var + docker-compose.yml change**, unlike V6–V10:

1. **Get a Tavily API key** (or reuse the one from the NHL dashboard project) at https://tavily.com.
2. **Update the compose folder's `.env`** on the server:
   ```
   GROQ_API_KEY=your_groq_key
   TAVILY_API_KEY=your_tavily_key
   ```
3. **Update `docker-compose.yml`'s build args** for the `nfl-dashboard` service:
   ```yaml
   nfl-dashboard:
     build:
       context: ./nfl-dashboard
       args:
         - GROQ_API_KEY=${GROQ_API_KEY}
         - TAVILY_API_KEY=${TAVILY_API_KEY}
   ```
4. **Stop, sync, rebuild, start:**
   ```bash
   sudo docker compose down nfl-dashboard
   # unzip nfl-dashboard-docker-v11-tavily-grounding.zip and sync into ./nfl-dashboard/
   sudo docker compose build --no-cache nfl-dashboard
   sudo docker compose up -d nfl-dashboard
   ```
5. **Verify:** open a scheduled game — the AI matchup analysis should now cite real "Verified Sources" links again, and the analysis content should reflect what those sources actually say (not generic team-profile commentary like V9/V10, and not fabricated specifics like V8).

## Notes

- Tavily's free tier is 1,000 searches/month. Each scheduled-game pre-game insight (first load or manual refresh, subject to the existing 5-minute cache / 60s cooldown) costs one Tavily search plus one Groq call.
- If a matchup has thin search coverage (e.g. deep preseason), expect the model to say so honestly per the prompt rules, rather than fabricate — this was the whole point of V8/V10's instructions, now backed by an actual "here's what we found" data source instead of the model's own judgment.
