# V5 — up to 5 favorite teams (2026-12-03)

My Team keeps up to 5 teams instead of one, as in Gridiron Live V37. The first is your **main team** (★).

- **My Team page:** a row of your teams' logos above the team band (the dropdown in the band is gone). Tap a logo to see that team. The page always opens on the main team.
  - **+ Add a team** (by division, A–Z, leaving out teams you have) adds one and shows it. It disappears at 5.
  - **Edit:** ☆ makes a team the main team (moves it to the front); ✕ removes it. **Done** closes it.
- **Games:** every favorite's games are in the **My Teams** group at the top (still "My Team" with one team), with the clay edge.
- **Rail:** the My Team panel shows the team you're viewing, with small logos to switch when you have more than one. The standings highlight every favorite and open on the main team's league.
- **Your current pick is kept:** the old single id in `diamond-live.fav` is read as a one-team list. The list is saved as JSON (`["10","19"]`), which Press Box Live V7 reads.

New: `components/FavBar.tsx` (`FavBar`, `FavMini`, `readFavList`, `MAX_FAVS`; the same as the other apps' copies). Changed: `App.tsx`, `components/TeamView.tsx` (`favOptions`), `components/SidePanels.tsx`, `index.css` (`.favbar`, `.fb-*`, with Diamond Live's clay and gold).

Tested locally in a local preview: `tsc --noEmit` and `npm run build` pass; an old single pick, adding teams, the switch in the panel, two favorites' games in My Teams, the standings highlights.

Deploy: `deploy/push.sh mlb`.
