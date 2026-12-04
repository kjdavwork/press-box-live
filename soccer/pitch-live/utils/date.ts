// Carried over from the NFL dashboard's utils/nflDate.ts (V28-V30), where
// each of these was added to fix a real timezone bug. See that project's
// CHANGELOG_V28/V29/V30 for the history.

// ESPN buckets the `dates=YYYYMMDD` scoreboard param by US Eastern calendar
// day (confirmed 2026-10-04 for MLS: a 02:30Z Sunday kickoff comes back
// under Saturday's date). So "today" can't simply be the browser's date — a
// browser ahead of Eastern would roll over mid-evening and drop the day's
// matches. Measured 2026-10-11 over ten weeks of the Premier League, Liga MX
// and NWSL as well: every match sat in exactly one date bucket, and that
// bucket was always its Eastern date. No kickoff in the sample fell between
// midnight Eastern and midnight Pacific, so a US-Pacific boundary can't be
// ruled out — re-measure before adding a league that kicks off in that gap
// (e.g. Asian or Australian leagues).
const EASTERN_DATE_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/**
 * "Today" for the scoreboard, as a local-midnight Date: the earlier of the
 * Eastern calendar day and the browser's own, so a day's matches stay up
 * until midnight Eastern *and* midnight local, whichever comes later.
 */
export const getScoreboardToday = (): Date => {
  const now = new Date();
  const parts = EASTERN_DATE_PARTS.formatToParts(now);
  const read = (type: string) => Number(parts.find(p => p.type === type)?.value);
  const eastern = new Date(read('year'), read('month') - 1, read('day'));
  const local = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return local < eastern ? local : eastern;
};

/** ESPN's `dates=` query param format: YYYYMMDD. Not for display. */
export const formatApiDate = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
};

/** The one date format shown anywhere in the UI: mm/dd/yyyy. */
export const formatDisplayDate = (date: Date): string => {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${m}/${d}/${date.getFullYear()}`;
};

/**
 * The Tuesday that starts `date`'s week. Weeks run Tuesday–Monday so a
 * weekend round (Friday to Monday night) and a midweek round (Tuesday to
 * Thursday) each sit inside one week.
 */
export const getWeekStart = (date: Date): Date => {
  const result = new Date(date);
  result.setDate(result.getDate() - ((date.getDay() + 5) % 7));
  return result;
};

/** The seven local-midnight days of `date`'s Tuesday–Monday week. */
export const getWeekDays = (date: Date): Date[] => {
  const start = getWeekStart(date);
  return [...Array(7)].map((_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    return day;
  });
};

const KICKOFF_TIME =new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

/**
 * Kickoff time in the viewer's own timezone, with that zone's label
 * (e.g. "7:30 PM EDT" / "4:30 PM PDT"). Never hardcode a zone label.
 */
export const formatKickoffTime = (isoStartTime: string): string =>
  KICKOFF_TIME.format(new Date(isoStartTime));
