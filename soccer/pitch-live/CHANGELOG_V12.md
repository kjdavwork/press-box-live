# V12 — the halftime show (2026-12-01)

Pitch Live's halftime show, the cousin of NHL's Zamboni and the NBA and NFL shows, from the mockup the user approved on 2026-12-01 (`soccer/mockup/halftime_template.html`). Builds on V11 (the family look); if V11 isn't deployed yet, this deploy brings both.

- **A penalty challenge in the home team's stadium**, seen from behind the spot. The kicker wears the home kit (ESPN's `color` for the shirt, `alternateColor` for trim and shorts, "10" and the abbreviation on the back). The goalkeeper wears a keeper colour picked to stand out from both club colours, with the crest on the chest. The stands, crowd, banner and scrolling boards are in the club's colours, with its crest; a scoreboard keeps the tally.
- **Five kicks, 5.6 s each, then again:** low left with the keeper the wrong way (goal), a save, top corner, off the post, a Panenka.
- **Where:** a 38 px strip at the foot of a halftime card (in place of the latest-event line), and the full 2:1 scene under the scoreboard in the match sheet. Tapping the scene folds it to "◀ Back to the halftime show" so the events and stats below are in view. Both run off the page clock, so a card and the sheet stay in step. On a narrow card the crest steps aside while the call ("TOP CORNER!") shows.
- **Reduced motion:** a still of the top-corner goal.
- **Data:** `alternateColor` added to the scoreboard mapping (`Team.altColor`). No new request.

New: `components/HalftimeShow.tsx` (the mockup's drawing code, ported as-is). Changed: `components/MatchCard.tsx`, `components/MatchDetail.tsx`, `index.css`, `services/espnService.ts`, `types.ts`.

Tested locally (`vite preview`, headless Chrome) with two Premier League matches made to read halftime in the browser (nothing was at halftime): the strips on the cards in each club's colours at desktop and 500 px, the sheet's scene (Nottingham Forest v Chelsea), the tap to fold it and back. **Not yet seen at a real halftime.**

Deploy: `deploy/push.sh soccer`.
