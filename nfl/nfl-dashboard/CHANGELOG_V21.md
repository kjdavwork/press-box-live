# NFL Dashboard V21 Changes

## Summary

One-line fix per user request: the main dashboard already defaults to today's date, but the Daily/Weekly toggle next to it was defaulting to "Weekly" — showing the whole NFL week's slate instead of just today's games on first load. Now defaults to "Daily", matching the "Today's Slate" heading it loads into.

## Changes Made

### `App.tsx`
- `viewMode` initial state changed from `'weekly'` to `'daily'`. Only the initial default changed — the "Past Week"/"Future Week" nav buttons and the "Today" button's own behavior (which explicitly sets weekly mode) are unchanged.

## Rebuild Instructions

No env/compose changes. This zip includes everything from v20 (NFL.com highlights links, timeouts-label cleanup) plus this fix — deploy this instead of v20 if v20 hasn't been deployed yet.

```bash
sudo docker compose down nfl-dashboard
# unzip nfl-dashboard-docker-v21-daily-default.zip and sync into ./nfl-dashboard/
sudo docker compose build --no-cache nfl-dashboard
sudo docker compose up -d nfl-dashboard
```

Verify: load the dashboard fresh (hard refresh) — it should land on "Today's Slate" with the "DAILY" toggle already selected, not "WEEKLY".
