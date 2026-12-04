// Display helpers carried over from the NFL dashboard's utils/nflDate.ts
// (V29/V30) and Pitch Live's utils/date.ts. There is no "today" logic here:
// college football is browsed by ESPN's own week numbers, and ESPN decides
// which week is current (fetchScoreboard with no week), so the Eastern-vs-
// local day boundary that the NFL app had to handle doesn't come up.

/** The one date format shown anywhere in the UI: mm/dd/yyyy. */
export const formatDisplayDate = (date: Date): string => {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${m}/${d}/${date.getFullYear()}`;
};

const KICKOFF_TIME = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

/**
 * Kickoff time in the viewer's own timezone, with that zone's label
 * (e.g. "7:30 PM EST" / "4:30 PM PST"). Never hardcode a zone label —
 * ESPN's own `shortDetail` says "EST" for everyone.
 */
export const formatKickoffTime = (iso: string): string => KICKOFF_TIME.format(new Date(iso));

/** "Saturday · 11/07/2026", in the viewer's own timezone. */
export const formatDayHeading = (date: Date): string =>
  `${date.toLocaleDateString('en-US', { weekday: 'long' })} · ${formatDisplayDate(date)}`;

/** Local calendar-day key, for grouping games by the viewer's own date. */
export const localDayKey = (iso: string): string => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
};
