# V5 — My Teams games aren't repeated below (2026-11-16)

A game shown in **My Teams** at the top is no longer shown again in its sport's section further down.

- Each sport's section lists only the games not already in My Teams. Soccer's league buttons count only the games shown.
- If every game a sport has today is in My Teams, its section becomes one line, like a sport with no games: "Today's game is in My Teams above" (or "All N games today are…"), with the link to the app. With **Live now** on, that line shows only while one of those games is live.
- The counts in the section heading, the sport chips and the top band still count all of a sport's games today.
- Golf is unchanged (My Teams doesn't show golf; your players are marked in the golf tile).

Changed: `App.tsx`.

Tested locally: `tsc --noEmit` and `npm run build` pass.

Deploy: `deploy/push.sh pressbox`.
