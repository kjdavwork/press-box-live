# V36: the family look (built and deployed 2026-11-30)

Gridiron Live restyled to match Hardwood Live, NCAAF, Diamond Live, golf and Press Box Live, from the
approved mockup (`../mockup/`).

- **Look:** light or dark from the device; colour tokens in `index.css`; Oswald + Barlow / Barlow Condensed;
  indigo stays the accent. Sticky header (Games / My Team, day row, Daily/Weekly) with a turf strip of
  chalked yard lines. Tailwind removed (`tailwind.config.js`, `postcss.config.js`, three dev packages).
- **Games:** groups: My Team, Live, Later today (Upcoming on other days), Final; Weekly groups by day. Cards
  show the team record, TV, the possession football, timeout dots, down & distance and the last play.
- **Rail:** My Team panel and AFC/NFC standings by division with playoff seeds (opens on the favorite's conference).
- **Game detail:** a sheet: week, stadium, TV; situation with the **ball-position bar** (kept at the user's
  request; first-down line in yellow); scoring plays + the NFL.com highlights link; projected winner from
  the line; player performance (Offense/Defense, collapsed while live, open when final); halftime show
  unchanged (`HalftimeShow.tsx` not edited). Escape or a tap outside closes it.
- **My Team page:** picker, team band, eight tiles, This week / Results / Schedule.
- **Data:** the scoreboard mapping (`espnService.ts`) also reads each team's record and short name and the
  game's TV networks and stadium. Polling, the merge-don't-replace refresh, `#game-<id>` links and the
  favorites keys (`gridiron-live.fav`, `gridiron-live.view`) are unchanged.
- Dark-mode logos: ESPN's `500-dark` image for DAL, DEN, GB, LV, LAR, MIN, NYG, NYJ (`components/TeamLogo.tsx`).

Checked locally (2026-11-30) against ESPN: today, a past week, a final's sheet, My Team, light and dark,
desktop and phone width. Not yet seen: a live game and halftime in the new look.
