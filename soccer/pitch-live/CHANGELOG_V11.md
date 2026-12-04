# V11 — the family look (2026-12-01)

Pitch Live restyled to the look NBA, NCAAF, MLB, golf, NFL (V36) and Press Box Live share, from the mockup the user approved on 2026-12-01 (`soccer/mockup/`). Same data and the same ESPN requests as V10; no new data source.

- **Look:** light or dark from the device (was dark only); colour tokens; Sofia Sans Condensed for headings with Barlow / Barlow Condensed; pitch green kept as the accent; a mown-pitch strip under the header.
- **Header (sticky):** wordmark with the season and league, last sync, Matches / My Team (with the favorite's crest), the eight leagues as a row (★ where you've picked a team), the day row and a Daily / Weekly switch with the dates.
- **Matches:** grouped as My Team, Live, Later today (Upcoming on another day), Full time, Called off; in Weekly one group per day with the favorite's matches first in theirs. Cards: home team first, scorer lines, red-card marks, table position before kickoff, shootout scores, the latest goal or card while live, broadcasters.
- **Beside the matches:** My Team for the league (position, points, record, form, next match) and the league table with its zone marks and key; MLS has an East/West switch (opens on the favorite's conference). The table is the request My Team already made (`fetchTable`).
- **Match detail is a sheet:** venue, broadcaster or attendance on top; the scoreboard with table positions and scorers; the events timeline (assists and substitutions on a second line), team stats with More stats, lineups with crests, play-by-play; before kickoff the odds, recent form and recent meetings. Escape or a tap outside closes it.
- **My Team page:** the team picker, the team band, six tiles, then Today/Next, Results and Fixtures. The league is the header's league (the page's own league tabs are gone).
- **Crests:** a `<picture>` with ESPN's dark crest (`500-dark`) in dark mode for the 36 clubs that have one, and a team-colour tile if a crest fails to load (`components/TeamLogo.tsx`).
- **Data additions** (scoreboard mapping only): broadcasters (`tv`), red cards per team, team colour, and the table's abbreviations. The card's latest-event line shows the surname.
- **Tailwind removed** (it was only loading its reset): `tailwind.config.js`, `postcss.config.js` and the `tailwindcss` / `autoprefixer` / `postcss` packages.

Unchanged: favorites (`pitch-live.fav`, one per league), the remembered league and view, polling (30 s while a match is live, 60 s otherwise, today only), the background-poll safeguards, `#game-<league>-<id>` links from Press Box Live, the back link under `:3016/soccer/`, nginx and the Dockerfile.

Changed: `index.css` (rewritten), `index.html` (fonts, `color-scheme`, `viewport-fit`), `App.tsx`, `components/MatchCard.tsx`, `components/MatchDetail.tsx`, `components/StatusPill.tsx`, `components/TeamView.tsx`, `services/espnService.ts`, `types.ts`, `package.json`, `package-lock.json`; new `components/TeamLogo.tsx`; removed `tailwind.config.js`, `postcss.config.js`.

Tested locally (`vite preview`, ESPN through its proxy, headless Chrome) on 2026-12-01 with nothing live: light and dark; Premier League today, Monday (no matches), this week and last week; the Brentford–Arsenal sheet before kickoff (odds, form, meetings); Arsenal–Man City at full time (timeline, stats, lineups, play-by-play); MLS last week including Portland–Dallas on penalties (3–5), the East table; My Team (Inter Miami) at 500 px wide with no sideways scrolling. **Not yet seen with a match in play.**

Deploy: `deploy/push.sh soccer`.
