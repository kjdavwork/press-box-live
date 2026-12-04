# NFL Dashboard V20 Changes

## Summary

Replaced ESPN's per-play scoring video matching (confirmed to essentially never work for preseason games — see `CHANGELOG_V16.md`/`project_scoring_play_videos` history) with links to NFL.com's own game-highlights page, which was checked live and confirmed to have real scoring-play clips during the game itself, not just after. Also: removed the redundant team abbreviation from the timeouts line in the game detail modal, and matched its color to the team name above it. Removed an unused, now-broken mock-data file (`constants.tsx`) uncovered while updating the `Team`/`Game` types for this change.

## Changes Made

### Scoring-play video links now point to NFL.com, not ESPN
- **`services/espnService.ts`**: removed the entire keyword-matching system (`NON_NAME_WORDS`, `extractNameTokens`, `findMatchingVideoUrl`) that tried to pair a scoring play's text with one of ESPN's `videos` entries. `extractScoringPlays` no longer reads `data.videos` or sets a `videoUrl` at all — confirmed over the whole 2026 preseason that ESPN just doesn't produce clips for these games, so the matching logic had nothing to match against.
- **`types.ts`**: `ScoringPlay.videoUrl` removed. `Team` gained `nickname` (e.g. "Bears", no city — ESPN's `team.name` field). `Game` gained `seasonYear`, `seasonType` (ESPN's 1=pre/2=reg/3=post), and `week` (ESPN's own week number) — all needed to build an NFL.com game-page URL.
- **`components/GameDetail.tsx`**: new `buildNflComGameUrl(game)` builds `nfl.com/games/{away-nickname}-at-{home-nickname}-{year}-{pre|reg}-{week}?tab=highlights` (or `?tab=replays-highlights` once the game is `FINAL`). Checked live (2026-08-15) against an in-progress game (Browns @ Bears) — NFL.com's "Highlights" tab already had short clips for real scoring plays (a 49-yard TD, a 51-yard FG) with no login or subscription required, confirmed via a real click that it plays inline with no paywall interruption. The separate "Streams" tab is a pure NFL+ subscription gate and isn't used for anything.
- **Every scoring play links to the same game-level URL**, not a specific play — NFL.com's individual highlight clips are JS-triggered inline players (`<button>`, not `<a href>`), not individual pages, so there's no stable per-clip URL to deep-link the way ESPN's clip pages allowed. The "▶ Highlights" label reflects this (was "▶ Watch").
- **One real gotcha found and handled**: ESPN's own week number is off by one from NFL.com's preseason week numbering for the same game (ESPN called Browns @ Bears "week 2"; NFL.com's URL is `pre-1`) — confirmed by checking that `pre-1` loads the right game and `pre-2` 404s. `buildNflComGameUrl` subtracts 1 for preseason games. **This offset is a single confirmed data point, not verified across other weeks, and the regular-season case (assumed 0 offset) is completely unverified** since the season hasn't started yet — see `BACKLOG.md`. Postseason is deliberately unsupported (returns no link) since NFL.com's postseason URLs don't follow the same `{type}-{week}` numbering at all.

### `components/GameDetail.tsx` — timeouts label cleanup
- The team abbreviation is redundant directly under the full team name (e.g. "BEARS" above "CHI • 2 TO") — removed, now just "2 TO".
- Color changed to match the team name above it (was a dim `text-slate-400`, now inherits the same bright default text color as the `<h3>`).

### Removed dead code
- `constants.tsx` (unused mock `MOCK_GAMES` data, never imported anywhere in the app) started failing to typecheck once `Team` gained a required field — confirmed via grep that nothing in the codebase references it, so deleted outright rather than patched.

## Rebuild Instructions

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v20-nflcom-highlights.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify:
- Open any `LIVE` or `FINAL` game with scoring plays. Each row should show "▶ HIGHLIGHTS" and open `nfl.com/games/...` in a new tab, landing on that exact game's highlights.
- Confirm the game detail modal's timeout line reads just "N TO" (no team abbreviation) in the same bright color as the team name above it.
- If a scoring play row has no "▶ HIGHLIGHTS" link, that's expected for postseason games (unsupported — see above) or if `seasonYear`/`week`/team nickname data is missing.
