# V3 — New halftime show (2026-11-10)

The dust-mop crew is replaced by two halftime acts that take turns, approved by the user from the "Halftime acts" mockup. Nothing else changes.

## Changed

- **`components/HalftimeShow.tsx`** (rewritten). A side view of the arena in the home team's colors: crowd, a scrolling board with the team's name, the key, the basket support pad, and the home logo painted at center court. One cycle (about 47 seconds) runs:
  1. **Mascot trampoline dunk**, three loops. The mascot, with the home logo as its head, runs at a mini-trampoline, flies to the rim and dunks. The rim bends, the board flashes "SLAM DUNK!" and confetti in the team's two colors falls. The trick changes each loop: front flip, 360 spin, windmill.
  2. **Half-court shot contest**, three attempts. A fan in a home-team shirt with the logo on the chest dribbles at center court and heaves the ball, which slows down at the top of its arc. The results: swish (the banner pays out $10,000, confetti), off the front rim, airball.
  - The people are cartoon figures: shaped torso, sleeves and shorts, hands, shoes, a face for the fan, and the far-side arm and leg drawn darker for depth.
  - **Card strip** (38 px): a smaller version of the same acts, with the logo beside the HALFTIME label. The result word ("SWISH!") appears beside the backboard.
  - Every frame is worked out from the page clock, so a card strip and the open detail view show the same moment.
  - **Reduced motion:** one still frame, the mascot at the rim.
- **`components/GameDetail.tsx`**: the caption under the show no longer says "Dust mops are out"; it reads "Tap for first-half stats".

## Tested (2026-11-10)

- `tsc --noEmit` passes and `npm run build` succeeds.
- The component rendered in a test page (Raptors colors and logo, 700 px detail size and a 360 px card strip) at points through both acts: the run, flight, hang on the rim with confetti, the dribble, the ball in flight with its trail, and the swish banner.
- **Not seen yet in the real app during a live halftime.** Check it at the next game that reaches halftime, on both the card strip and the detail view.

## Deploy

Same steps as V2 (no nginx or Dockerfile changes). Verify it landed: `grep -n "Mascot trampoline dunk" <docker>/nba-dashboard/components/HalftimeShow.tsx`.
