# NFL Dashboard V18 Changes

## Summary

Two fixes bundled per user request: timeouts-remaining never updated during a live game (always stuck at "3 TO"), and the dark theme was hard to read from a few feet away on a 14" laptop screen — most secondary text used low-contrast grays at very small font sizes.

## Changes Made:

### `services/espnService.ts` / `components/GameDetail.tsx` — live timeouts tracking (partially confirmed, see `BACKLOG.md`)
- Root cause: `timeoutsLeft` was read from a flat `comp.timeouts` field that doesn't exist on ESPN's competitor objects — confirmed absent by curling the real `/scoreboard` and `/summary` endpoints directly. It was always silently hitting its `?? 3` fallback.
- `fetchNflScoreboard` now reads timeouts from `situation` (the same object down/distance/`possessionText` already come from, confirmed real per `CHANGELOG_V15.md`), trying the most plausible ESPN key-naming conventions (`homeTimeouts`/`awayTimeouts`/`homeTeamTimeouts`/`awayTeamTimeouts`), falling back to 3 if none match — no regression risk even if the guess is wrong. Also logs the raw `situation` object to the console for `LIVE`/`HALFTIME` games so the real key can be confirmed next time a game is actually live (none was in progress at the time of this change).
- `fetchSingleGame` (`/summary`, used by the game detail modal) has no `situation` object and no timeout data at all — confirmed by checking every top-level key of a real response. It was previously guessing the same nonexistent `comp.timeouts` field, silently resetting to 3 on every 60s poll even after a correct value had been shown. `GameDetail.tsx` now overlays the scoreboard-sourced timeout counts (kept fresh by `App.tsx`'s existing 60s poll, passed down via the `game` prop) on top of whatever `/summary` returns, instead of letting `/summary` clobber it.
- Removed two stray `console.log` debug statements in `fetchSingleGame` left over from an earlier, abandoned attempt at this same fix (same wrong `comp.timeouts` guess).
- **Not fully verified** — see `BACKLOG.md` for what's confirmed vs. still-guessed, and how to verify once a game is live.

### Dark theme contrast/legibility pass
Computed actual WCAG contrast ratios for the app's slate-on-slate palette: `text-slate-500` measures ~3.75–4.2:1 against the app's dark backgrounds (fails the 4.5:1 normal-text minimum), and `text-slate-600`/`text-slate-700` measure ~2–2.7:1 (badly fails) — yet both were used throughout for labels, timestamps, table headers, and section headings, often at 8–10px font sizes on top of the low contrast. That combination is what reads as illegible from a few feet away.

- `App.tsx`, `components/GameCard.tsx`, `components/GameDetail.tsx`, `components/PlayerStatsTable.tsx`: every `text-slate-500`/`-600` used for actual text content bumped to `text-slate-400` (~7:1, comfortably passes AA) or `text-slate-300` where it was already a primary-ish value. The one intentionally decorative use (the "VS" divider between scores) went from `slate-700` to `slate-500` — still clearly de-emphasized, no longer invisible.
- Every fixed-pixel font size under 12px (`text-[8px]`, `text-[9px]`, `text-[10px]`, `text-[11px]`) — 22+ instances across labels, badges, timestamps, and table sub-labels — bumped to Tailwind's `text-xs` (12px), consistently.
- `components/GameDetail.tsx`: the live score digits were unconditionally styled `text-slate-500 opacity-60` unless the game was `FINAL` and that team was winning — meaning during an actual `LIVE` game, both score numbers (the single most important piece of information on that screen) were rendered in a low-contrast, 60%-opacity gray. Now: not-yet-final games render both scores at full brightness (`text-slate-100`); only once a game is `FINAL` does the losing team's score step down to a still-readable `text-slate-300` while the winner stays `text-white`.

## Rebuild Instructions:

No env/compose changes — same ESPN endpoints, same styling framework.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v18-timeouts-contrast.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify:
- Open a `LIVE` game's detail modal and dashboard card; confirm "TO" counts are no longer stuck at 3 (compare against the broadcast) once a game is actually live — see `BACKLOG.md` if the count still doesn't move.
- From a few feet away on a laptop screen, confirm labels, timestamps, and table headers throughout the dashboard and game detail modal are legible, and that live score digits are bright/readable during a `LIVE` game (not dim gray).
