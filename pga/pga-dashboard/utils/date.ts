// Display helpers. Tee times are shown in the viewer's own time zone with
// its label (the other apps' convention); event and schedule dates are
// calendar days, which ESPN stamps at the start of the day, so those are
// read in UTC to avoid showing the day before in western time zones.

const pad = (n: number) => String(n).padStart(2, '0');

const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const TIME_ZONE = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'short' });

/** "1:42 PM" in the viewer's zone. */
export const formatTime = (iso: string | number | Date): string => TIME.format(new Date(iso));
/** "1:42 PM EST" in the viewer's zone. */
export const formatTimeZone = (iso: string | number | Date): string => TIME_ZONE.format(new Date(iso));
/** "Thu" in the viewer's zone. */
export const formatWeekday = (iso: string | number | Date): string => WEEKDAY.format(new Date(iso));

/** "11/05/2026" — the one full-date format used anywhere in the UI. */
export const formatEventDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}/${d.getUTCFullYear()}`;
};
/** "11/05" for schedule lists. */
export const formatShortDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())}`;
};
/** "01/21–01/24", or "01/21–01/24/2027" with the year. */
export const formatDateRange = (start: string, end: string, year: boolean): string =>
  `${formatShortDate(start)}–${year ? formatEventDate(end) : formatShortDate(end)}`;
