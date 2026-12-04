# NFL Dashboard V27 Changes

## Summary

Fixed weekly-view scoreboard fetch returning blank. ESPN's `site.api.espn.com` scoreboard endpoint stopped accepting the dash-range `dates=START-END` query format (confirmed 2026-09-18: 400/403 for any multi-day range, even a 2-day span, while a single bare `dates=YYYYMMDD` still returns 200). Only weekly view was affected — daily view always used a bare date and kept working.

## Changes Made

### `services/espnService.ts`
- Extracted the per-event scoreboard mapping into a new internal `fetchScoreboardForSingleDate(date?: string)` helper that issues one request for a single bare date (or the default scoreboard with no date).
- `fetchNflScoreboard(dateRange?: string)` (the exported function, signature unchanged) now detects a dash-range and, instead of issuing one request for the whole range, loops one `fetchScoreboardForSingleDate` request per day in the range (Thursday through Wednesday = 7 requests for weekly view), with a 150ms delay between calls, merging results and de-duping by game id into a `Map`. A bare single date still takes the fast single-request path.

## Verified

- `npx tsc --noEmit` clean.
- Confirmed live via `curl` that `dates=20260917-20260923` still 400s while each of the 7 individual bare dates in that range returns 200.
- Ran the dev server and exercised the actual UI: Weekly view (Week of Sep 17–23) now renders the full game slate (DET @ BUF final, Sunday 1pm games, etc.) instead of "No Games Scheduled". Daily view unaffected.

## Rebuild Instructions

No env/compose changes.

```bash
sudo docker compose down nfl-dashboard
# rsync the extracted source into ./nfl-dashboard/ (see BUILD_INSTRUCTIONS.md)
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: switch to Weekly view and confirm games for the current week actually render instead of the "No Games Scheduled" empty state.
