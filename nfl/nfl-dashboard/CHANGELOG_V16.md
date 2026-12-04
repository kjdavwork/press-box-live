# NFL Dashboard V16 Changes

## Summary

Found and fixed live during the first night of 2026 preseason (6 games on 8/13): the last-play snippet on grid cards was too low-contrast to read, and every 60s auto-refresh (both grid and single-game views) flashed the UI to a loading/skeleton state and back, which read as a blink. Also added a new feature: clickable video links for scoring plays, sourced from ESPN's public API (the same free `/summary` endpoint already used for odds and box scores) — mirroring the goal-video links already built for the sibling NHL dashboard, adapted to NFL's data and its quirks (see below).

## Changes Made:

### `components/GameCard.tsx`
- Grid-card last-play snippet changed from `text-slate-500` to `text-slate-300` — the darker shade was hard to read against the card's translucent background at 10px.

### `App.tsx`
- `loadGames()` now takes an `isBackgroundRefresh` flag. The 60s auto-refresh interval passes `true`, which skips `setIsLoading(true)` — previously *every* refresh (not just the initial load) flipped the whole grid to skeleton placeholders and back, which was the source of the "blink" on both the grid view and, less directly, the game-detail modal (the skeleton swap was happening behind its blurred backdrop). Skeletons still show on initial mount and when the user changes date/week — those are the cases where showing "loading" is actually useful.

### `types.ts`
- New `ScoringPlay` type: team, human-readable play text (as given by ESPN), quarter, clock, resulting score, and a `videoUrl | null`.

### `services/espnService.ts`
- `fetchGameSummary` now also returns `scoringPlays: ScoringPlay[]`, built from two fields already present in the same `/summary` response it was already fetching (`data.scoringPlays` and `data.videos`) — no additional network call.
- ESPN's `/summary` endpoint has no direct ID linking a scoring play to a video clip (verified against a live game, checked both the site API and the core playbyplay API — neither carries a media/play cross-reference). Matches are inferred by keyword overlap: player last names extracted from the play's description are checked against each video's headline/description, and the highest-scoring, not-yet-used video wins. A play with no keyword overlap against any video gets `videoUrl: null` and is rendered without a link rather than treated as an error.
- Confirmed live: coverage is inherently partial. In a real game, a 56-yard field goal never got a produced clip while the touchdown on the same drive-sequence did — this isn't a bug in the matching, ESPN simply doesn't always produce a highlight for every scoring play (field goals especially).

### `components/GameDetail.tsx`
- New "Scoring Plays" section, inserted between the existing "Last Play" card and "Player Performance", shown for `LIVE`/`FINAL` games (same gating as Last Play). Rows are newest-first, each showing the score type, quarter/clock, ESPN's play description, and the score after that play. Rows with a matched video are a link (`target="_blank"`) to ESPN's clip page; rows without one render as plain, slightly dimmed text so the scoring history stays complete even where no clip exists.
- **Found during testing, and fixed the same session:** ESPN's `videos` array turned out to be a rotating "recent highlights" window, not a stable per-game archive — a clip that was present in the API response at one poll was gone from it entirely about 20 minutes later. Since `GameDetail` re-fetches and re-matches every 60s while a game is live, a previously-matched video link could otherwise silently disappear on a later refresh. Fixed by merging each fetch's `scoringPlays` against the previous state and keeping an already-found `videoUrl` even when the current fetch's `videos` list no longer contains it. Separately verified that the clip page URL itself keeps working (`200`, correct content) long after the video has rotated out of the `videos` list — only the listing is time-limited, not the underlying page — so this merge is a real fix, not a workaround for a dead link. The one gap it can't cover: if a clip rotates out of ESPN's list before our app polls while it's still listed, no match is ever captured for that play in the first place.
- `Player Performance` (the box score / stat tables) is now collapsed by default behind a clickable header with a rotating chevron, to make room for the Scoring Plays section without pushing everything else down the page. Auto-expands once the game reaches `FINAL` (via an effect watching `liveGame.status`, not just on initial open), since the full box score is the more likely thing you want once the game's over.

## Rebuild Instructions:

No env/compose changes — same ESPN endpoints, all public and unauthenticated.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v16-scoring-plays.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: open a `LIVE` or `FINAL` game's detail modal — a "Scoring Plays" section should appear below "Last Play" with newest scores first; some rows will show a "▶ Watch" link (opens ESPN's clip page in a new tab), others won't (expected — not every score gets a produced clip). "Player Performance" should load collapsed with a "Tap to view live stats" hint, expanding on click or automatically once the game is `FINAL`. Watch two consecutive 60s auto-refreshes on both the grid and a modal — neither should visibly flash/blink.
