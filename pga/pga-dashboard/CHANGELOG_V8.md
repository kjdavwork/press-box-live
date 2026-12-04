# V8 — My Players holds up to 5 (2026-12-03)

Part of the 5-favorites work across the apps: the team apps now keep up to 5 teams, and Fairway Live's My Players keeps up to 5 players.

- With 5 players in My Players, the empty ☆ on every other row is greyed out (hover: "My Players is full (5). Remove one to add another."). Tap a ★ to remove a player, and the stars come back.
- A longer list saved before V8 is kept as it is; nothing is removed. The stars stay off until it's under 5.
- The note under the leaderboard reads "☆ adds a player to My Players (up to 5)".

Changed: `App.tsx` (`MAX_PLAYERS`), `components/Leaderboard.tsx` (`full`), `index.css` (`.star:disabled`).

Tested locally in a local preview: `tsc --noEmit` and `npm run build` pass; six taps add five players and grey out the other 15 stars.

Deploy: `deploy/push.sh golf`.
