# V9 — hide the leagues you don't follow (2026-12-26)

A **Leagues** button at the right end of the sport buttons opens a list of every sport, with soccer's eight leagues under Soccer. Unchecking one hides it from the front page at once: its section, its button and its games in the counts at the top.

- **Kept in the browser**, like the favorites: `press-box-live.hidden`, a JSON list of what's hidden (a sport's key such as `mlb`, or a soccer league's ESPN slug such as `esp.1`; `soccer` is all of soccer). A league added in a later version therefore shows by itself. Other open tabs follow a change.
- **Favorites still show.** A favorite team's game stays in My Teams even if its league is hidden.
- **Hidden leagues aren't requested** from ESPN, unless the user has a favorite in that sport.
- **Soccer:** hiding every league hides Soccer. With Soccer hidden, checking one league brings back only that one.
- The button says how many are hidden (not on a phone, where there's no room). With everything hidden, the page says so and offers **Choose leagues**.
- The apps themselves don't change, and `SPORTS=` on the single container still decides which sports exist for everyone.

Changed: `utils/leagues.ts` and `components/LeaguePicker.tsx` (new), `App.tsx`, `services/espnService.ts` (a list of soccer leagues to skip), `index.css`.

Tested locally: `tsc --noEmit` and `npm run build` pass; the built page checked in headless Chrome with made-up games and the page's Content-Security-Policy (hiding and showing, reload, two tabs, favorites in a hidden league, everything hidden, a phone-sized screen in dark mode).

Deploy: `deploy/push.sh pressbox`.
