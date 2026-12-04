# V13 — up to 5 favorite teams, across all leagues (2026-12-03)

My Team kept one team per league. It now keeps **up to 5 teams from any league** in one list, as in Gridiron Live V37. The first is your **main team** (★).

- **My Team page:** a row of all your teams' logos, whatever league is shown. Tap a logo to see that team; a team in another league switches the app to that league. Opening My Team on a league with none of your teams switches to the main team's league.
  - **+ Add a … team** lists the shown league's teams (pick another league in the league row to add from it). It disappears at 5.
  - **Edit:** ☆ makes a team the main team (moves it to the front); ✕ removes it. **Done** closes it.
  - A league with none of your teams shows "No … team yet", your logos, and + Add.
- **Matches:** every favorite's matches are in the **My Teams** group at the top (still "My Team" with one team), with ★ beside each favorite's name. Leagues with one of your teams are starred in the league row.
- **Rail:** the My Team panel shows the team you're viewing, with small logos to switch. The league table highlights every favorite in it.
- **Header:** the My Team button shows the main team's logo.
- **Your current picks are kept:** the old `{ league: id }` object is read as a list in the order it was saved (all kept, even past 5; adding stops at 5). Each team's name and logo are filled in the first time its league loads.
- **Stored as** `pitch-live.fav` = `[{ "league": "eng.1", "id": "359", "name": "Arsenal", "abbr": "ARS", "logo": "…", "color": "#e20520" }, …]` (the name and logo let the chips show teams from leagues that aren't loaded). Press Box Live V7 reads it by id.

Pitch Live's copy of `components/FavBar.tsx` takes `known` (favorites from other leagues, for the chips) and `addLabel`. Changed: `App.tsx` (`Fav`, `readFavorites`, `setFavIds`, `viewFav`, `known`), `components/TeamView.tsx` (`MyTeamPanel`, `TablePanel` and `TeamView` take the list; `aTeam`), `components/MatchCard.tsx` (`favIds`), `index.css` (`.favbar`, `.fb-*`).

Tested locally in a local preview: `tsc --noEmit` and `npm run build` pass; the old object (LaLiga + Premier League) opening My Team on the main team's league, its names and logos filled in, a tap on another league's logo, adding a team, a league with none of your teams.

Deploy: `deploy/push.sh soccer`.
