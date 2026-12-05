# V9 — the leaderboard's To par is current during a round (2026-12-04)

During round 2 of the Hero World Challenge the board looked out of order: Cameron Young showed T3 at −2, between players at −3 and −5 also listed T3. The positions and order were right; the scores were stale. While a round is under way ESPN's leaderboard `score` holds only the completed rounds (Young: round 1's −2, not −2 plus −3 through 9 = −5), while `status.position` and `sortOrder` are current. 17 of the 20 players were affected.

- **To par** now comes from the player's `statistics` → `scoreToPar`, which ESPN keeps current, falling back to `score` if it's missing (`totalToPar` in `services/espnService.ts`).
- The schedule panel's past winners use the same value.

Changed: `services/espnService.ts`.

Tested locally against the live event: `tsc --noEmit` and `npm run build` pass; the board reads Fitzpatrick −8, Schauffele −6, then Young, Matsuyama and Scheffler at −5 (T3), Brennan, Fowler and Burns at −4 (T6), in order.

Deploy: `deploy/push.sh golf`.
