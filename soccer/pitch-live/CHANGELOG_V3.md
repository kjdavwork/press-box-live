# V3 — league picker (2026-10-11)

The first leagues beyond MLS: **Premier League, Liga MX and NWSL**. The fetch and mapping code is unchanged — every ESPN soccer league has the same response shape — so everything in V2's match detail works for all four.

## Added

- **League picker** in the hero, above the date buttons. The choice is remembered in the browser between visits; MLS is the default.
- **Season label per league**: "2026" for MLS and NWSL, "2026–27" for the Premier League and Liga MX. It comes from the season's start and end dates in ESPN's scoreboard response, which is there even on a day with no matches (the old label fell back to the calendar year on empty days).

## Changed

- `LEAGUE_SLUG` / `LEAGUE_NAME` / `BASE_URL` are gone. `services/espnService.ts` exports a `LEAGUES` list (slug + name) and `fetchScoreboard` / `fetchMatchDetail` take the league slug. Adding a league is one line in that list.
- `fetchScoreboard` returns `{ matches, seasonLabel }` instead of a bare match list.
- The stale-response guard in `App.tsx` now covers the league as well as the date, so a response for the league just left can't land on the new league's board. Switching league closes any open match.

## Notes

- **The European date question is settled.** Ten weeks of each league were measured on 2026-10-11 (72 single-date requests per league): every match sat in exactly one date bucket, and it was always the match's US Eastern date — the same rule as MLS, so "today" needed no per-league logic. The two empty Premier League Saturdays that prompted the question (09/26 and 10/03) were simply a gap in the fixture list: the league had no matches between 09/20 and 10/10.
- No kickoff in the sample fell between midnight Eastern and midnight Pacific, so those two can't be told apart from this data. Not a concern for these leagues; re-measure before adding one that plays in that window.
- Checked in the browser: all four leagues load for today and for 10/10/2026, a finished Premier League match opens with events, stats, lineups and play-by-play, and the picked league survives a reload.
- Seen in play for the first time: with two Premier League matches a few minutes old (10/11/2026), the cards showed the live pill and clock, and the detail view showed the live pill, live team stats, lineups and the broadcaster. No goal, card or halftime happened during that check, so the footer and halftime state are still unconfirmed on screen.
- Still unhandled, and Liga MX's playoffs will reach them: in-play extra time and shootouts fall back to a generic live pill.
