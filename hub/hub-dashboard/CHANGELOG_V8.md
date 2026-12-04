# V8 — only the sports the single container serves (2026-12-03)

For the single-container install (`pblive/`): before the page starts it asks for `sports.json`, which that server writes from its `SPORTS=` setting (e.g. `{"sports":["nba","nhl"]}`), and leaves the other sports out (no section, chip or request; golf's feeds only when golf is on).

On the separate containers (port 3016) nothing changes: there's no `sports.json`, nginx answers with the page itself (not JSON), and every sport stays.

Changed: `index.tsx` (reads `sports.json`, then renders), `utils/links.ts` (`applyEnabledSports`, `sportOn`), `App.tsx` (`teamSports()` instead of a list fixed at load; golf only when on).

Tested locally: `tsc --noEmit` and `npm run build` pass; in the `pblive` image with `SPORTS=nba,nhl` the page shows My Teams, NHL and NBA only, and with no `SPORTS` every sport.

Deploy (optional; it changes nothing on 3016): `deploy/push.sh pressbox`.
