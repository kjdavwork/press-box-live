# V7 — up to 5 favorite teams (2026-12-03)

My Team keeps up to 5 teams instead of one, as in Gridiron Live V37. The first is your **main team** (★).

- **My Team page:** the "My team" dropdown is replaced by a row of your teams' logos. Tap a logo to see that team. The page always opens on the main team.
  - **+ Add a team** (by conference, A–Z, leaving out teams you have) adds one and shows it. It disappears at 5.
  - **Edit:** ☆ makes a team the main team (moves it to the front); ✕ removes it. **Done** closes it.
- **Games:** every favorite's games are in the **My Teams** group at the top (still "My Team" with one team), with ★ beside each favorite, also in the game sheet.
- **Rail:** the My Team panel shows the team you're viewing, with small logos to switch when you have more than one. The standings highlight every favorite and open on the main team's conference. The header's My Team button shows the main team's logo.
- **Your current pick is kept:** the old single id in `hardwood-live.fav` is read as a one-team list. The list is saved as JSON (`["13","2"]`), which Press Box Live V7 reads.

New: `components/FavBar.tsx` (`FavBar`, `FavMini`, `readFavList`, `MAX_FAVS`; the same as the other apps' copies). Changed: `App.tsx`, `components/TeamView.tsx` (`favOptions`), `components/SidePanels.tsx`, `components/GameCard.tsx` and `components/GameDetail.tsx` (`favIds`), `index.css` (`.favbar`, `.fb-*`).

Tested locally in a local preview (dark, 500 wide): `tsc --noEmit` and `npm run build` pass; an old single pick, adding teams, switching, the standings highlights.

Deploy: `deploy/push.sh nba`.
