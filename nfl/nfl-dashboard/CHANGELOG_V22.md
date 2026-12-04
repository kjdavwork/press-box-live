# NFL Dashboard V22 Changes

## Summary

First batch of a larger list of user-requested changes (pre-game AI removal, halftime redesign, etc. — see BACKLOG-adjacent conversation). This drop covers the fully-scoped, low-risk items: dynamic season year, faster live polling, one consolidated highlights link instead of one per scoring play, ordinal down & distance, removal of the Groq/Tavily pre-game AI feature entirely, two text tweaks, and a real bug fix in the "Today" button. The halftime show redesign (tailgate/stadium-vendor theme, home team colors) is intentionally not in this drop — planned as its own follow-up since it needs visual iteration.

## Changes Made

### `App.tsx`
- **Dynamic season year**: the hardcoded "NFL SEASON 2024" banner now reads `games[0]?.seasonYear`, falling back to the client's current calendar year when no games are loaded for the selected period (e.g. an empty day).
- **Live polling speeds up to 30s**: the dashboard-wide scoreboard poll was a fixed 60s `setInterval`. Rewrote it as a self-rescheduling `setTimeout` chain that reads each fetch's own result to decide the next delay — 30s if any game in the new data is `LIVE`/`HALFTIME`, 60s otherwise. Avoids the closure-staleness trap of trying to read state from inside a long-lived `setInterval` callback.
- **"Today's Slate" → "Today's Games"**.
- **Removed** the "Official NFL schedule and gameday stats" subtext under the date heading.
- **Fixed the "Today" button**: `resetToToday()` was calling `setViewMode('weekly')` — the opposite of what "Today" should do — so clicking it landed on the current week's grid, not today's daily slate. Now sets `'daily'`. The separate "Jump to Current Week" empty-state link is unchanged (still weekly, as originally labeled).

### `components/GameDetail.tsx`
- **Modal polling speeds up to 30s**: the live/halftime-only `setInterval` (already gated to those statuses) dropped from 60000ms to 30000ms.
- **Ordinal down & distance**: "2 & 7" → "2nd & 7" (new shared `utils/ordinal.ts` helper).
- **One highlights link instead of N**: every scoring-play row was individually wrapped as a link to the same game-level NFL.com highlights page (there's no real per-play URL — see the `buildNflComGameUrl` comment). Removed the per-row `<a>`/▶ badge; added a single "▶ Watch Game Highlights" action next to the "Scoring Plays" section heading.
- **Removed the pre-game AI section entirely** ("Deep AI Matchup Projection" — the Groq-generated analysis text, "Update AI" button/cooldown, in-memory insight cache, and "Verified Sources" chips). The real sportsbook line (`fetchGameOdds`, independent of the AI) is kept — the "Projected Winner" card now always sources from `gameOdds` directly with no AI fallback, and simply doesn't render if ESPN has no line posted yet.

### `components/GameCard.tsx`
- Ordinal down & distance on the card's live badge too ("2&7" → "2nd & 7"), using the same `utils/ordinal.ts` helper.

### `utils/ordinal.ts` (new)
- Small `ordinal(n)` helper (1st/2nd/3rd/4th/11th/12th/13th/...), shared by `GameCard.tsx` and `GameDetail.tsx`.

### Removed
- `services/groqService.ts`, `services/tavilyService.ts` — no longer called from anywhere.
- `GROQ_API_KEY`/`TAVILY_API_KEY` build args from `Dockerfile`, and the corresponding `define` block from `vite.config.ts` (the app no longer reads any API key at build or runtime).
- Setup steps for those two keys from `README.md` and `BUILD_INSTRUCTIONS.md`.

## Not in this drop

Local LLM (a local model via Open WebUI) integration to replace the removed pre-game AI, and the halftime show redesign, are deliberately deferred to later drops per explicit user direction.

## Rebuild Instructions

No env/compose changes needed for this drop specifically, but note `docker-compose.yml`'s `nfl-dashboard` service block should drop its `args: [GROQ_API_KEY, TAVILY_API_KEY]` — they're no longer read by the `Dockerfile` and passing them is now a harmless no-op, not a requirement.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v22-*.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: load the dashboard — season badge should show the current year (or 2026 on an empty day), "Today's Games" heading with no subtext under it, clicking "Today" after navigating to a future/past week should land back on daily mode. Open a scheduled game — no "Deep AI Matchup Projection" card, but a "Projected Winner · <Provider> Line" card when ESPN has a real line posted. Open a live/final game with scoring plays — a single "▶ Watch Game Highlights" link next to the section heading, not one per play, and any down & distance shown as "2nd & 7" style.
