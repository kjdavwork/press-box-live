# V2 — Celebrations for aces, eagles and My Players' birdies (2026-11-10)

Approved by the user from its mockup. Three levels, matched to how rare each score is:

- **Hole-in-one or albatross** (anyone in the field): a card over the board. The ball rolls across a green into the cup, the flag shakes, gold confetti falls. It shows the player's headshot and flag, the round (and "the last hole, for a 66" when it finished the round), the hole, par, yardage, new score and position, and what the position was before. It closes by itself after about 6.5 seconds, or on a tap or Escape. The row then stays gold while its Ace chip shows (20 minutes).
- **Eagle** (anyone in the field): a gold banner slides down for about 5 seconds, with a small ball-into-the-cup animation. Eagles from the same refresh share one banner ("2 EAGLES", up to three names, then "and N more in the Live feed"). **Show** switches to the leaderboard and scrolls to the player. If a refresh brings an ace and eagles together, the ace card goes first and the banner follows when it closes.
- **Birdie by one of My Players**: no popup. The row flashes red and, if that player's scorecard is open, the circle draws itself around the hole.

Every celebration also flashes the player's rows (gold for eagles, red for birdies) and counts the to-par score down one stroke at a time.

## Rules

- Celebrations come from comparing one refresh with the next (once a minute while play is on), so they arrive up to a minute after the putt drops. They never fire on first load, and not while the tab is hidden (the chips and Live feed still record everything).
- **Celebrations On/Off** in the leaderboard header, remembered per browser (`fairway-live.celebrations`). Off keeps the chips and Live feed and drops the motion.
- Reduced motion: no animation; the card shows a still green.

## Changed

- **`components/Celebrations.tsx`** (new): `EagleBanner`, `AceCard` (canvas green), `CountTo`.
- **`utils/golf.ts`**: notices for hole scores carry the round, hole and strokes to par; new `celebrationsFrom` turns a refresh's fresh notices into celebrations.
- **`types.ts`**: `Celebration`; `Notice` gets `round`, `hole`, `diff`.
- **`App.tsx`**: builds celebrations after each refresh, the On/Off switch, row-flash timing, the Show button.
- **`components/Leaderboard.tsx`**: row flashes, the gold ace row, the counting score; field rows get `id="row-<player id>"` for Show.
- **`components/Scorecard.tsx`**: the ring for a just-made birdie or eagle draws itself.
- **`index.css`**: celebration styles. The panel header now wraps on narrow screens.

## Tested (2026-11-10)

- `tsc --noEmit` passes; `npm run build` succeeds.
- No golf was live, so the built app ran against a replayed feed: a local server played the World Wide Technology Championship's final round as two refreshes. Between them, Ben James and Harry Hall eagled the 18th, Michael Kim (a My Player) birdied the 18th, and Tony Finau's par on the 9th was changed to a 1 to make an ace (test data only). Seen in headless Chrome: all four lines in the Live feed; the ace card with Finau's details; once it closed, the "2 EAGLES" banner with James and Hall; gold and red row flashes; Kim's 18th ringed on his open scorecard.
- Not seen: the animations in motion (headless Chrome doesn't draw frames here), and anything during a real live event. Check during the Austin Championship (11/12–11/15) or The RSM Classic (11/19–11/22).

## Deploy

Same steps as V1 (no nginx or Dockerfile changes). Verify it landed: `grep -n 'celebrationsFrom' <docker>/pga-dashboard/utils/golf.ts`.
