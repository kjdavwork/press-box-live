# V6 — no coloured strip under the header (2026-11-18)

The thin multicoloured line along the bottom of the dark header (one block per sport, just above the **Live now** chip) is gone. The dark header now meets the sport chips directly.

- Each sport's colour still shows on its chip dot, section heading and game tiles.

Changed: `App.tsx`, `index.css`.

Tested locally: `tsc --noEmit` and `npm run build` pass.

Deploy: `deploy/push.sh pressbox`.
