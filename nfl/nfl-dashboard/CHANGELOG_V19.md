# NFL Dashboard V19 Changes

## Summary

Fixed a bug in the v18 live-timeouts feature: the game detail modal's "TO" count would briefly show the correct live value, then reset back to "3 TO" for both teams within about a minute. Found live during v18 verification (CLE @ CHI, 8/15) after the user reported it still showing 3-3.

## Root Cause

`components/GameDetail.tsx` had two effects both writing to `liveGame`'s `timeoutsLeft`:
- The v18 overlay effect, which copies the real value down from the `game` prop (kept fresh by `App.tsx`'s 60s `/scoreboard` poll).
- `loadDetailedStats`, which re-fetches `/summary` (via `fetchSingleGame`) every 60s on its own independent interval and rebuilt `homeTeam`/`awayTeam` from that response — but `/summary` has no real timeout data at all, so `fetchSingleGame` always reports the static fallback of 3 (documented in `espnService.ts`).

Because the two 60s intervals aren't synchronized, `loadDetailedStats` would periodically overwrite the correct value the overlay effect had just set, with its own hardcoded 3/3 fallback. This was intermittent rather than constant, which is why it read as "briefly correct, then stuck at 3" rather than never working at all.

## Fix

`components/GameDetail.tsx`: `loadDetailedStats`'s `setLiveGame` call now preserves the existing `timeoutsLeft` (via the functional state-update form, reading `prev.homeTeam.timeoutsLeft` / `prev.awayTeam.timeoutsLeft`) instead of taking it from `freshGame`. `/summary`-sourced data never had real timeout numbers to begin with, so this endpoint's poll should never have been touching that field — only the scoreboard-overlay effect should own it now.

Verified live against CLE @ CHI (8/15, home team's `situation.homeTimeouts` was 2): the modal correctly showed "CHI • 2 TO" on open, and held at 2 (not reset to 3) after the modal's own 60s poll fired again — confirmed via the "Last sync" timestamp advancing.

## Rebuild Instructions:

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v19-timeouts-race-fix.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify:
- Open a `LIVE` game's detail modal where at least one team has used a timeout (check `situation.homeTimeouts`/`awayTimeouts` via ESPN's `/scoreboard` directly if unsure which game). Confirm the TO count is correct on open, and — this is the part that broke before — still correct a minute or two later, after "Last sync" has advanced at least once from the modal's own auto-refresh.
