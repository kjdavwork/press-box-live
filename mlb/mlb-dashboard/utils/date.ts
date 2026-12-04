// Display helpers (the other apps' conventions). Days are day keys (YYYYMMDD).
// First-pitch times are in the viewer's own time zone with its label;
// every date shown is mm/dd/yyyy.

const pad = (n: number) => String(n).padStart(2, '0');

export const formatDisplayDate = (d: Date): string => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
export const formatShortDate = (d: Date): string => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;

const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const TIME_ZONE = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const WEEKDAY_LONG = new Intl.DateTimeFormat('en-US', { weekday: 'long' });

export const formatTime = (iso: string | number): string => TIME.format(new Date(iso));
export const formatTimeZone = (iso: string | number): string => TIME_ZONE.format(new Date(iso));
export const weekdayShort = (d: Date): string => WEEKDAY.format(d);

/** YYYYMMDD -> local noon of that day (noon so no time-zone shift can change the date). */
export const keyToDate = (key: string): Date =>
  new Date(Number(key.slice(0, 4)), Number(key.slice(4, 6)) - 1, Number(key.slice(6, 8)), 12);
export const dateToKey = (d: Date): string => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
export const localDayKey = (): string => dateToKey(new Date());

export const addDays = (key: string, delta: number): string => {
  const d = keyToDate(key);
  d.setDate(d.getDate() + delta);
  return dateToKey(d);
};

/** "Sunday · 09/20/2026" */
export const formatDayHeading = (key: string): string => {
  const d = keyToDate(key);
  return `${WEEKDAY_LONG.format(d)} · ${formatDisplayDate(d)}`;
};
/** "Sat 09/19" */
export const formatDayButton = (key: string): string => {
  const d = keyToDate(key);
  return `${WEEKDAY.format(d)} ${formatShortDate(d)}`;
};
/** "Sat 09/19" from an ISO time, in the viewer's zone. */
export const formatGameDay = (iso: string): string => {
  const d = new Date(iso);
  return `${WEEKDAY.format(d)} ${formatShortDate(d)}`;
};
