# V2 — My Teams for every team sport (2026-11-11)

Gridiron Live, NCAAF Live and Pitch Live now have a My Team (their V34, V6 and V9), so Press Box Live's My Teams reads them too: `gridiron-live.fav` and `ncaaf-live.fav` (ESPN team ids) and `pitch-live.fav` (one team per league: `{ league slug: team id }`, matched on the tile's league). The note that those three were coming later is gone.

Changed: `utils/links.ts` (`Favorites`, `readFavorites`, `isFavorite`), `App.tsx` (`hasFavorites`, the note). `tsc --noEmit` and `npm run build` pass.

Deploy: `deploy/push.sh pressbox` (with the others: `deploy/push.sh nfl ncaaf soccer pressbox`).
