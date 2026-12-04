# NFL Dashboard V15 Changes

## Summary

Found and fixed live during the first 2026 preseason game (Panthers @ Cardinals, 8/6): the game detail modal's "Last Play" section was permanently stuck showing the fallback text "Scheduled", and the offense-possession football icon never appeared, even though the game was live.

Root cause: `fetchSingleGame` (used only by `GameDetail.tsx`, which hits ESPN's `/summary?event=` endpoint) read live-play state off `competition.situation` — a field that only exists on the `/scoreboard` endpoint's response shape, not `/summary`. On `/summary` it's always `undefined`, so `down`/`distance`/`yardLine`/`lastPlay` silently fell back to their defaults and `possession` always evaluated to `false` for both teams. Since `GameDetail.tsx` calls `fetchSingleGame` immediately on open (and every 60s while live), it was overwriting the correct initial data that came from the scoreboard-level fetch with this broken data. The main dashboard grid (`GameCard.tsx`, fed by `fetchNflScoreboard`'s `/scoreboard` call) was unaffected — it already showed the real last play and possession.

Verified against the live Panthers @ Cardinals game: `/summary`'s `header.competitions[0].competitors[i].possession` is a plain boolean per team, and current down/distance/last-play text lives on the most recent play of `drives.current` (falling back to `drives.previous` for the brief window between a drive ending and the next play loading) — not on any `situation` object.

## Changes Made:

### `services/espnService.ts`
- `fetchSingleGame`: removed the dead `competition.situation` read. `possession` now comes directly from each competitor's `possession` boolean. `down`/`distance`/`yardLine`/`lastPlay` now come from the last play's `end` state in `drives.current.plays` (falling back to the last play of the most recent `drives.previous` entry), instead of always being empty/default.
- `fetchNflScoreboard`: fixed a related latent bug in the same area — `yardLine` was reading a nonexistent `situation.yardLineText` field (always `''`); now reads the real `situation.possessionText` field (e.g. `"CAR 41"`).

### `components/GameDetail.tsx`
- Gated the possession football icon to only render while `status` is `LIVE` or `HALFTIME`, matching `GameCard.tsx`'s existing behavior — previously it had no status check, so a team's last-known possession could keep showing after a game went `FINAL`.

## Rebuild Instructions:

No env/compose changes — same ESPN endpoint, just reading the correct fields from it.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v15-live-play-fix.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open any `LIVE` game's detail modal — the "Last Play" section should show real, periodically-updating play text (not "Scheduled"), and the team currently on offense should show a football icon next to its logo.
