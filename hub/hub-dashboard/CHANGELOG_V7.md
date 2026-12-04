# V7 — My Teams reads up to 5 favorites per app (2026-12-02)

The first step of the 5-favorites work: each app will keep a list of up to 5 teams instead of one. Press Box Live goes first, so its My Teams keeps working while the apps change one deploy at a time.

- **Both forms are read.** The new list (a JSON array, e.g. `["12","5"]`) and the old single value (a bare ESPN id, or NHL's abbreviation such as `TBL`), which counts as a one-team list. No pick is lost.
- **Pitch Live:** the new list covers all leagues (`[{ "league": "eng.1", "id": "359" }]`, or plain ids); the old one-per-league object (`{ "eng.1": "359" }`) is still read. A soccer favorite now matches by team id in any league.
- At most 5 per app are read, and repeats are dropped.
- My Teams shows a game when any of an app's favorites plays in it.
- New empty-state text: "Pick teams in any app's My Team, or players in Fairway Live, and they show up here."

No visible change until the apps keep lists.

Changed: `utils/links.ts` (`Favorites` holds lists, `readList`, `readSoccer`, `hasAnyFavorite`, `MAX_FAVORITES`), `App.tsx`.

Tested locally: `tsc --noEmit` and `npm run build` pass; the reader checked with old values, new lists, a list over 5 with a repeat, the old soccer object and the new soccer list.

Deploy: `deploy/push.sh pressbox`.
