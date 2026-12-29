# V11 — clearer labels between events and seasons (2026-12-29)

Between seasons ESPN's current event stays the finished one (Q-School, over since 12/13), and the page called it "This week".

- **Schedule panel:** the heading reads "Last event" instead of "This week" from the third day after an event's last scheduled day.
- **Above a finished leaderboard:** a line with the next event and its dates, "Next: The American Express, 01/21–01/24/2027".
- **Coming up:** dates that aren't in the current year show their year.

Changed: `App.tsx`, `components/Panels.tsx` (`nextEvent`), `utils/date.ts` (`formatDateRange`). Also since V10: Vite 6.4.6 (CVE-2026-140097, development server only).

Tested locally in Chrome with ESPN's real data: `tsc --noEmit` and `npm run build` pass. Checked today, with the clock set to the day after Q-School ("This week" stays) and to January (no year on the dates), with ESPN simulated as already on The American Express (no "Next" line), with a past event opened, and with next season's request failing.
