# V4 — LaLiga, Bundesliga, Serie A, Ligue 1 (2026-10-11)

Four more leagues in the picker, which now reads: MLS, Premier League, LaLiga, Bundesliga, Serie A, Ligue 1, Liga MX, NWSL.

## Added

- `esp.1`, `ger.1`, `ita.1` and `fra.1` in `LEAGUES` (`services/espnService.ts`). No other code was needed; all four get the "2026–27" season label from their season dates.
- `STATUS_ABANDONED` in the status table. Seen on a LaLiga match stopped at 33' on 10/10/2026. It was already landing in the right place through the fallback (an "Abandoned" pill with the score at the stoppage); it is now listed explicitly.

## Notes

- Date bucketing was measured for all four before adding them (72 single-date requests each, ten weeks, 351 matches): every match sat in exactly one date bucket, its US Eastern date — the same rule as the other four leagues.
- Checked in the browser: each league loads for today and for 10/10/2026, a finished match in each opens with events, stats, lineups and play-by-play, and the eight picker buttons fit on one row at desktop width (they wrap on narrower screens).
- **The live card footer is now confirmed on screen**: with matches in play in LaLiga, Serie A and the Premier League, the cards showed the live pill and clock, the scorer line under the scoring team, and the latest-event footer for both a goal and a yellow card. The halftime state has still not been seen on screen.
