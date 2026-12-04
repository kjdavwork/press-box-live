# CLAUDE.md — Hardwood Live (NBA)

Guidance for Claude Code in `nba/` (repository `press-box-live`; the root `CLAUDE.md` has the repo-wide conventions). Private notes for one installation (server, deploys, status history) go in `CLAUDE.local.md`, which isn't in git.

NBA scoreboard by day: live cards with fouls/bonus notices, game detail (box score, play-by-play), a canvas halftime show, My Team, conference standings with the play-in line. ESPN through the app's own nginx `/espn/` route.

Code map (`nba-dashboard/`): `App.tsx` (shell, day nav, poll, detail cache, groups), `components/GameCard.tsx` (card, `Pips`, `NoticeTag`, `useScoreFlash`), `components/GameDetail.tsx`, `components/HalftimeShow.tsx` (canvas), `components/TeamView.tsx` (My Team page), `components/SidePanels.tsx` (standings, My Team summary), `components/StatusPill.tsx`, `components/TeamLogo.tsx`, `services/espnService.ts`, `utils/games.ts` (notice rules `noticesAt`, bonus/fouls-to-give, clutch, `liveState`), `utils/date.ts`, `utils/teamPalette.ts`, `types.ts`. Styles in `index.css`.

My Team keeps up to 5 favorites in the browser (`components/FavBar.tsx`, the same copy in each app): the first is the main team; Press Box Live reads the same storage key when the apps share its address.

Commands, inside `nba-dashboard/`: `npm install`, `npm run dev`, `npm run build`, `npx tsc --noEmit -p tsconfig.json`. Each folder builds on its own as a Docker context (`Dockerfile` + `nginx.conf`, serving on port 3000 in the container); the single-container install in `../pblive/` builds it too.

## Agreed V1 scope

- Day-by-day scoreboard (Pitch Live is the model for day navigation, not the football week apps). Groups: My Team, Live, Upcoming, Final.
- In-game notices, ported from the NHL app's ideas (`../../nhlscoreboard/nhl-dashboard/src/utils/gameUtils.js`: `getMeaningfulStoppage`, `getPenaltyDisplay`, `getPowerPlayStatus`; timing in `hooks/useGameDetail.js`). The NHL app is JavaScript with an Express proxy, so port the rules, not the files.
  - Stoppages (timeout, coach's challenge pending): shown until play resumes. Hockey clears on the faceoff; here any play other than a substitution, timeout, challenge, review, technical, flagrant or ejection counts as resumed. 3-minute safety cap.
  - Results and fouls (challenge result, ref review, technical, flagrant 1/2, ejection): 45-second window, like the NHL penalty banner.
  - Bonus: a "BONUS" chip on the team shooting free throws, plus team fouls and fouls to give in the detail view.
  - Timeouts remaining as pips.
  - "CLUTCH" tag: Q4 or OT, 5:00 or less, margin of 5 or less (the NBA's own clutch definition).
  - End of quarter / halftime / OT / 2OT labels; playoff OT styling (the NHL app's 🔥) once the playoffs arrive.
  - Pulsing border on live cards; score flash when a score changes on refresh (both were on the NHL backlog, never built there).
- Halftime show (V1–V2; replaced in V3 by the dunk and half-court shot acts): canvas, the basketball version of the NHL Zamboni and Gridiron Live's `HalftimeShow`. A dust-mop crew sweeps the home team's court (keys and center circle in the team's colors, logo at center court). The home team's logo is the centerpiece (user, 2026-11-08): a large medallion at center court (logo on a white disc, rings in the team's two colors, abbreviation until the image loads) that the middle sweeper crosses, and each moving sweeper is itself a logo medallion (the user asked for the logo on the moving piece), on both the full show and the card strip. Compact strip on the card; full version in the detail view, tap to swap to first-half stats (Gridiron Live V17 behavior). Static frame for reduced motion.
- My Team: favorite team kept in localStorage; team band in the team's colors, record, seed, streak, last 10, home/road, today's game, last 10 results, next games. The favorite's game is pinned first on the Games view.
- Standings rail: East/West, seeds 1–6, Play-In 7–10, rest.
- Game detail: board with timeouts, fouls and bonus; notice banner; on-the-floor last play and win probability; line score; play-by-play (All / Scoring / Stoppages & fouls, by quarter); box score (starters, bench, DNP reasons, ejected marker); leaders; pre-game spread, O/U, projected winner (moneyline with the vig removed, Gridiron Live's `fetchGameOdds`) and injury report.
- Carry over from Gridiron Live / NCAAF: merge-on-refresh hardening, skeleton only on real navigation, 30s/60s self-rescheduling poll, local tip-off times with zone label, `mm/dd/yyyy`. From the NHL app: slower polling when the tab is hidden, backoff on errors.

## ESPN NBA API — verified 2026-11-08 (live Sunday slate)

Base `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/{scoreboard,summary}`. No auth. CORS `*`, `cache-control: max-age=8`.

- **Scoreboard**: `?dates=YYYYMMDD` for a day (no param = ESPN's current day, `data.day.date`). Per competition: `situation.lastPlay` only (text, type, team, `probability.homeWinPercentage`). No timeouts or fouls on the scoreboard.
- **Summary** (`/summary?event=<id>`): `header.competitions[0].competitors[]` has `timeoutsRemaining`, `timeoutsUsed`, `fouls { teamFouls, teamFoulsCurrent, foulsToGive, bonusState }`, `possession`. Also `plays` (full play-by-play, with `type.text`, `team.id`, `awayScore`/`homeScore`, `scoringPlay`, `wallclock`), `winprobability` (by `playId`), `boxscore.players` (labels `MIN PTS FG 3PT FT REB AST TO STL BLK OREB DREB PF +/-`; per athlete `starter`, `didNotPlay`, `reason`, `ejected`), `pickcenter`, `injuries`, `leaders`, `format.regulation.clock` 720 / `format.overtime.clock` 300.
- **Play types seen** (for the notice rules): `Full Timeout`, `Challenge`, `Coach's Challenge (Overturned)` / `(Stands)` (text says "retain their timeout" / "charged with a timeout", team in `[brackets]`), `Ref-Initiated Review (Supported)` / `(Overturned)`, `Technical Foul`, `Flagrant Foul Type 1`, `End Period`, `End Game`, `Substitution`, plus fouls, shots, turnovers, violations.
- **Unverified:** `bonusState` values (`NONE`, `DOUBLE` seen; the NBA has no double bonus, so treat anything but `NONE` as "in the penalty", and confirm which team it describes). `foulsToGive` looked like `4 - fouls` even inside the last 2:00 of a quarter (MIL: 0 fouls, 4 to give at 1:55 Q2), where the rule allows only one; decide whether to trust it or compute. Timeouts remaining: Utah showed 2 left with 2 used in Q3 (7-per-game rule would say 5), so ESPN applies limits we haven't pinned down. No halftime countdown clock seen. Ejection play text not seen yet (the box score has the `ejected` flag). NBA Cup games (`notes[].headline`) and playoff/play-in status strings not seen yet.
- **Standings**: `https://site.api.espn.com/apis/v2/sports/basketball/nba/standings` (note `apis/v2`). `children[]` = Eastern / Western Conference; each entry's `stats[]` keyed by `type`: `playoffseed`, `wins`, `losses`, `winpercent`, `gamesbehind`, `lasttengames`, `streak`, `home`, `road`, `vsconf`, `vsdiv`.
- **Team schedule**: `/teams/<id>/schedule` (82 games; competitor `score` is an object with `displayValue`).
- **Logos**: `https://a.espncdn.com/i/teamlogos/nba/500/<abbr>.png`; `500-dark` exists only for TOR, PHI, UTAH, OKC.
- **Season**: ESPN calls 2026-27 season year `2027`.
