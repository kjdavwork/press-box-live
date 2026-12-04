# NFL Dashboard V5 Changes

## Summary

Replaced the Gemini AI backend with Groq (free tier) after the Gemini project's quota was exhausted (`gemini-3-flash-preview`, a preview model with tight free-tier limits, was returning `429 RESOURCE_EXHAUSTED`).

## Changes Made:

### 1. New AI service (`services/groqService.ts` replaces `services/geminiService.ts`)
- Same `getGameInsights(game): Promise<GameInsightResponse>` interface — no changes needed in `GameDetail.tsx` beyond the import path.
- Same `[WINNER: ...]` / `[WIN_PROB: XX%]` tag format and parsing regexes.
- Calls Groq's OpenAI-compatible REST endpoint directly via `fetch` — no SDK dependency, so `@google/genai` was dropped from `package.json` entirely (smaller bundle: ~239 kB vs. previous build with the Gemini SDK).
- **Pre-game (`SCHEDULED`) analysis** uses `groq/compound`, Groq's agentic model with built-in web search tool-use — the closest replacement for Gemini's Google Search grounding (injury reports, weather, betting lines, etc.). Search results surface via `message.executed_tools[*].search_results` and are mapped into the same `sources` field the UI already renders.
- **Live-game analysis** (currently unreachable — `GameDetail.tsx` still only calls this for `SCHEDULED` games, per the V3 token-savings decision) uses a plain fast model (`llama-3.3-70b-versatile`, no search) rather than the search-capable model, mirroring the original Gemini code's two-prompt structure.

### 2. Env var / build plumbing renamed `GEMINI_API_KEY` → `GROQ_API_KEY`
- `vite.config.ts`: `define` now injects `process.env.GROQ_API_KEY` only (dropped the redundant `process.env.API_KEY` alias the Gemini SDK needed).
- `Dockerfile`: `ARG GROQ_API_KEY`, written to `.env.local` at build time.
- `.env.local`, `README.md`, `BUILD_INSTRUCTIONS.md`: updated references and placeholder.

## Rebuild Instructions:

1. **Update your `.env` next to `docker-compose.yml`** with a Groq API key (get one free at https://console.groq.com/keys):
   ```
   GROQ_API_KEY=your_groq_api_key_here
   ```
2. **Update `docker-compose.yml`'s build args** for the `nfl-dashboard` service from `GEMINI_API_KEY` to `GROQ_API_KEY`.
3. **Stop current container:**
   ```bash
   sudo docker compose down nfl-dashboard
   ```
4. **Extract new version:**
   ```bash
   unzip nfl-dashboard-docker-v5-groq.zip
   # sync contents into ./nfl-dashboard/ (see repo CLAUDE.md deploy notes)
   ```
5. **Rebuild and start:**
   ```bash
   sudo docker compose build --no-cache nfl-dashboard
   sudo docker compose up -d nfl-dashboard
   ```
6. **Verify:** open a scheduled game and confirm the AI matchup projection loads with sources listed.

## Not changed

- AI insights are still restricted to `SCHEDULED` games only (unchanged from V3's token-saving decision).
- 5-minute in-memory insight cache and 60s manual-refresh cooldown in `GameDetail.tsx` are unchanged.
