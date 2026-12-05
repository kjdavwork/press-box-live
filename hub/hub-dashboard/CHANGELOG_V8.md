# V8 — only the sports the single container serves; golf scores current during a round (2026-12-03/04)

For the single-container install (`pblive/`): before the page starts it asks for `sports.json`, which that server writes from its `SPORTS=` setting (e.g. `{"sports":["nba","nhl"]}`), and leaves the other sports out (no section, chip or request; golf's feeds only when golf is on).

On the separate containers (port 3016) nothing changes: there's no `sports.json`, nginx answers with the page itself (not JSON), and every sport stays.

**Golf's to-par fix (added 2026-12-04, before V8 was deployed):** the golf tile showed stale totals during a round, the same problem as Fairway Live V9: ESPN's leaderboard `score` holds only completed rounds while the positions are current (Cameron Young T3 at −2 instead of −5). It now reads `statistics` → `scoreToPar`, falling back to `score` (`golfToPar` in `services/espnService.ts`).

Changed: `services/espnService.ts` (golf), `index.tsx` (reads `sports.json`, then renders), `utils/links.ts` (`applyEnabledSports`, `sportOn`), `App.tsx` (`teamSports()` instead of a list fixed at load; golf only when on).

Tested locally: `tsc --noEmit` and `npm run build` pass; in the `pblive` image with `SPORTS=nba,nhl` the page shows My Teams, NHL and NBA only, and with no `SPORTS` every sport. Golf fix: checked against the live event (Young, Matsuyama and Scheffler all −5 at T3).

Deploy: `deploy/push.sh pressbox` (on 3016 the `sports.json` part changes nothing; the golf fix does).
