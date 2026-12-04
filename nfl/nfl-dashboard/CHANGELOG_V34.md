# V34 — My Team (2026-11-11)

Hardwood Live's and Diamond Live's My Team, in Gridiron Live's style (the user asked for it, building straight to the existing pattern without a mockup).

- **Games / My Team** switch in the top bar (remembered: `gridiron-live.view`).
- **Pick a team** (`gridiron-live.fav`, ESPN team id): picker grouped by division.
- **On the board:** the team's game first, with an amber ring and a "★ My Team" tag; a **My Team panel** above the games (record, standing, the next game or the one being played).
- **My Team page:** a band in the team's color with record, division place and division record, conference playoff seed (#1–7, or "Out"), streak, home, road, points for–against, point differential; this week's game (the card when it's on the board); results (newest first, W/L/T); the rest of the schedule.
- Press Box Live's My Teams reads `gridiron-live.fav` (its V2).

## Changed

- `services/espnService.ts`: `fetchStandings` (`apis/v2/.../standings?level=3`: AFC/NFC → divisions), `fetchTeamSchedule` (`teams/<id>/schedule`: record, standing, color, games). Both refresh every 10 minutes.
- `components/TeamView.tsx` (new): `TeamView`, `MyTeamStrip`, `TeamPicker`. `components/GameCard.tsx`: `mine`. `App.tsx`: view, favorite, loading, the board order. `types.ts`: `StandingRow`, `Division`, `ScheduleEntry`, `TeamSchedule`.

## Tested (2026-11-11)

- `tsc --noEmit` and `npm run build` pass.
- The data code against ESPN: 8 divisions; Kansas City 6-2, 2nd in the AFC West, seed 5, schedule 17 games.
- In the user's Chrome (dev server): picked the Chiefs; the My Team page, then the week board with the Chiefs' game pinned and ringed. Fixed: the band was grey because the standings carry no team colors; it now takes the color from the team's schedule.

## Deploy

`deploy/push.sh nfl` (with the others: `deploy/push.sh nfl ncaaf soccer pressbox`).
