# V10 — the schedule carries on between seasons (2026-12-28)

After the season's last event (Q-School, 12/10–12/13) the Schedule panel lost its "Coming up" list. ESPN's calendar holds one season at a time and stays on the finished one for weeks, so nothing came after the current event, although ESPN already has the 2027 schedule.

- **Coming up** runs on into next season: with fewer than three events left, the app also gets next year's calendar (`?dates=<year>`).
- **Recent winners** reaches back into last season for the first three events of a new one. It would have stayed on "Loading…" until the season's first event finished.
- A past event from last season, opened from Recent winners early in the year, gets both lists too.

The extra calendar (about 80 KB) is asked for only near either end of a season, and kept for 6 hours. If it can't be fetched, the board shows as before and the next refresh tries again.

Changed: `services/espnService.ts` (`fetchSeason`, `fetchNeighbors`), `App.tsx`, `components/Panels.tsx`, `types.ts`.

Tested locally in Chrome with ESPN's real data: `tsc --noEmit` and `npm run build` pass. Today's page lists The American Express, The Sentry and AT&T Pebble Beach Pro-Am. With ESPN's default simulated as already on 2027, Recent winners lists Q-School, Hero World Challenge and The RSM Classic, and an event from 2026 opens with both lists. A mid-season event (the Masters) makes no extra request, and with the extra request failing the rest of the page still loads. ESPN's real switch to 2027 hasn't been seen yet.
