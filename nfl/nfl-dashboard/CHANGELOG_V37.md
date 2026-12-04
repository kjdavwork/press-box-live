# V37 — up to 5 favorite teams (2026-12-03)

My Team keeps up to 5 teams instead of one. The first is your **main team** (★).

- **My Team page:** the old "Your team" list is replaced by a row of your teams' logos. Tap a logo to see that team's page. The page always opens on the main team.
  - **+ Add a team** adds one (the list leaves out teams you already have). It disappears at 5.
  - **Edit** shows ☆ on each other team (makes it the main team and moves it to the front) and ✕ (removes it). **Done** closes it.
- **Games page:** every favorite's games are in the **My Teams** group at the top (still "My Team" with one team), with ★ beside each favorite's name.
- **Rail:** the My Team panel shows the team you're viewing, with small logos to switch when you have more than one. The standings highlight every favorite and open on the main team's conference.
- **Header:** the My Team button shows the main team's logo.
- **Your current pick is kept:** the old single team (`gridiron-live.fav` = an id) is read as a one-team list and becomes the main team. The list is saved as JSON (`["8","21"]`), which Press Box Live V7 reads.

Changed: `App.tsx` (`readFavs`, `favIds`, the viewed team), `components/TeamView.tsx` (`FavBar` replaces `TeamPicker`; `MAX_FAVS`; `MyTeamPanel`, `StandingsPanel` and `TeamView` take the list), `components/GameCard.tsx` (`favIds`), `index.css` (`.favbar`, `.fb-*`).

Tested locally in a local preview (light 1280 wide, dark 500 wide): `tsc --noEmit` and `npm run build` pass; an old single pick, adding up to 5 (+ Add then disappears), removing, making a team main, a reload (opens on the main team), and today's game of a favorite in My Teams.

Deploy: `deploy/push.sh nfl`.
