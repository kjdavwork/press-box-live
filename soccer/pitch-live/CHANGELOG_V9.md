# V9 — My Team, one team per league (2026-11-11)

Hardwood Live's and Diamond Live's My Team in Pitch Live's style, with **one favorite per league** (the user's choice: a local club and a European one, say).

- **Matches / My Team** switch in the top bar (`pitch-live.view`).
- **Favorites** (`pitch-live.fav`): `{ league slug: ESPN team id }`; a league can have none.
- **On the board** (the league being shown): its favorite's matches first, with a yellow ring; a **My Team panel** above the matches (position, points, form, next match), or a prompt to pick that league's team.
- **My Team page:** league tabs (★ where you have a team; picking a tab also switches the board's league); a band in the club's color with position, points, played, W-D-L, goals, goal difference and form (last five); next match (the card when it's on the board) and fixtures; results; the full league table with your team highlighted and ESPN's qualification/relegation marks (MLS: both conferences).
- Press Box Live's My Teams reads `pitch-live.fav` (its V2).

## Changed

- `services/espnService.ts`: `fetchLeagueTeams` (`<league>/teams`), `fetchTable` (`apis/v2/sports/soccer/<league>/standings`; a heading only when there's more than one table), `fetchTeamMatches` (results from `teams/<id>/schedule`, fixtures from the same with `fixture=true`). Refresh every 10 minutes.
- `components/TeamView.tsx` (new): `TeamView`, `MyTeamStrip`, `Form`. `components/MatchCard.tsx`: `mine`. `App.tsx`: view, favorites, loading, the board order. `types.ts`: `LeagueTeam`, `TableRow`, `TableGroup`, `TeamMatch`. `index.css`: the My Team styles.

## Tested (2026-11-11)

- `tsc --noEmit` and `npm run build` pass.
- The data code against ESPN: Premier League 20 teams, one table, Arsenal 1st, 27 pts, 9-0-1, Champions League place, 38 matches (10 played); MLS two conference tables, Chicago Fire 4th, 55 pts.
- In the user's Chrome (dev server): picked Chicago Fire (MLS) and Arsenal (Premier League); both tabs starred; Arsenal's page with form, fixtures, results and the table.

## Deploy

`deploy/push.sh soccer` (with the others: `deploy/push.sh nfl ncaaf soccer pressbox`).
