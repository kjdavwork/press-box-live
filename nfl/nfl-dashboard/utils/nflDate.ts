// The NFL schedule runs on US Eastern time, and ESPN's scoreboard buckets
// its `dates=YYYYMMDD` param by Eastern calendar day too (confirmed
// 2026-09-27: Sunday Night Football, 00:20Z Monday, comes back under
// Sunday's date). So "today" can't simply be the browser's date — a browser
// whose clock/timezone runs ahead of Eastern (e.g. one reporting UTC) rolls
// over to Monday at 8pm ET and drops the whole Sunday slate hours before
// midnight.
const EASTERN_DATE_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/**
 * "Today" for the scoreboard, as a local-midnight Date (so the usual
 * getFullYear/getMonth/getDate/setDate math on it keeps working unchanged):
 * the earlier of the Eastern calendar day and the browser's own.
 *
 * Eastern alone (V28) fixed browsers ahead of Eastern but rolled a Pacific
 * viewer over to Monday at 9pm their time. Taking the earlier of the two
 * keeps a day's slate up until midnight Eastern *and* midnight local,
 * whichever comes later.
 */
export const getNflToday = (): Date => {
  const now = new Date();
  const parts = EASTERN_DATE_PARTS.formatToParts(now);
  const read = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const eastern = new Date(read('year'), read('month') - 1, read('day'));
  const local = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return local < eastern ? local : eastern;
};

/**
 * The one date format shown anywhere in the UI: mm/dd/yyyy. Display only —
 * ESPN's `dates=` query param needs YYYYMMDD (`formatDate` in App.tsx).
 */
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
 * (e.g. "1:00 PM EDT" / "10:00 AM PDT"). The label comes from the formatter
 * rather than a hardcoded "ET", which was wrong for anyone outside Eastern.
 */
export const formatKickoffTime = (isoStartTime: string): string =>
  KICKOFF_TIME.format(new Date(isoStartTime));
