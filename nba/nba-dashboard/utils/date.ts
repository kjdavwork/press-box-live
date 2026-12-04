// Display helpers, carried over from Gridiron Live's utils/nflDate.ts (V29/V30)
// and NCAAF Live. Days are ESPN day keys (YYYYMMDD). "Today" is whatever day
// ESPN's scoreboard calls current (a request with no date), so the
// Eastern-vs-local rollover the NFL app had to handle is ESPN's call here.

const pad = (n: number) => String(n).padStart(2, '0');

/** The one date format shown anywhere in the UI: mm/dd/yyyy. */
export const formatDisplayDate = (date: Date): string =>
  `${pad(date.getMonth() + 1)}/${pad(date.getDate())}/${date.getFullYear()}`;

/** mm/dd, for compact lists. */
export const formatShortDate = (date: Date): string => `${pad(date.getMonth() + 1)}/${pad(date.getDate())}`;

const TIP_TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const TIME_ONLY = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const WEEKDAY_SHORT = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const WEEKDAY_LONG = new Intl.DateTimeFormat('en-US', { weekday: 'long' });

/**
 * Tip-off time in the viewer's own timezone with that zone's label. Never
 * hardcode a zone: ESPN's own `shortDetail` says "EST" for everyone.
 */
export const formatTipTime = (iso: string): string => TIP_TIME.format(new Date(iso));
export const formatTimeOnly = (iso: string): string => TIME_ONLY.format(new Date(iso));
export const weekdayShort = (d: Date): string => WEEKDAY_SHORT.format(d);

/** YYYYMMDD -> local noon of that day (noon so no timezone shift can change the date). */
export const keyToDate = (key: string): Date =>
  new Date(Number(key.slice(0, 4)), Number(key.slice(4, 6)) - 1, Number(key.slice(6, 8)), 12);

export const dateToKey = (d: Date): string => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;

export const addDays = (key: string, delta: number): string => {
  const d = keyToDate(key);
  d.setDate(d.getDate() + delta);
  return dateToKey(d);
};

/** "Sunday · 11/08/2026" */
export const formatDayHeading = (key: string): string => {
  const d = keyToDate(key);
  return `${WEEKDAY_LONG.format(d)} · ${formatDisplayDate(d)}`;
};

/** "Sat 11/07" */
export const formatDayButton = (key: string): string => {
  const d = keyToDate(key);
  return `${weekdayShort(d)} ${formatShortDate(d)}`;
};

/** "4:59" -> 299, "51.0" -> 51. Game clocks only. */
export const clockSeconds = (clock: string): number => {
  if (!clock) return 0;
  return clock.includes(':') ? clock.split(':').reduce((a, b) => a * 60 + Number(b), 0) : Number(clock) || 0;
};
