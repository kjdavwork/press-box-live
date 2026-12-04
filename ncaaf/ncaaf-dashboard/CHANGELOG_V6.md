# V6 — My Team (2026-11-11)

Hardwood Live's and Diamond Live's My Team, in NCAAF Live's style (the user asked for it, building straight to the existing pattern without a mockup).

- **Games / My Team** switch in the header (`ncaaf-live.view`).
- **Pick an FBS team** (`ncaaf-live.fav`, ESPN team id): picker grouped by conference (all 138 FBS teams, 11 conferences).
- **On the board:** a "My Team" group on top whatever the conference filter (the game also stays in its usual group), with a gold ring; a **My Team panel** at the top of the side rail (ranking, record, standing, next game).
- **My Team page:** a band in the school's color with record, conference record, standing ("4th in SEC"), AP rank, CFP rank, streak; this week's game (the card); results with opponents' rankings; the rest of the schedule.
- Press Box Live's My Teams reads `ncaaf-live.fav` (its V2).

## Changed

- `services/espnService.ts`: `fetchFbsTeams` — the standings with `group=80&level=2` (FBS conferences and their teams in one request; `teams?groups=80` doesn't filter and returns all 300 Division I teams), `fetchTeamSchedule` (`teams/<id>/schedule`: record, standing, color, games, opponents' `curatedRank`). Both refresh every 10 minutes.
- `components/TeamView.tsx` (new): `TeamView`, `MyTeamMini`, `TeamPicker`. `components/GameCard.tsx`: `mine`. `App.tsx`: view, favorite, loading, the My Team group. `types.ts`: `FbsTeam`, `TeamSchedule`, `TeamScheduleEntry`. `index.css`: the My Team styles.

## Tested (2026-11-11)

- `tsc --noEmit` and `npm run build` pass.
- The data code against ESPN: 138 teams in 11 conferences; Texas 7-2, 4-2 SEC, 4th in SEC, next #21 LSU.
- In the user's Chrome (dev server): picked Texas; the My Team page (AP #8, CFP #6, this week's game at LSU as its card, results, schedule).

## Deploy

`deploy/push.sh ncaaf` (with the others: `deploy/push.sh nfl ncaaf soccer pressbox`).
