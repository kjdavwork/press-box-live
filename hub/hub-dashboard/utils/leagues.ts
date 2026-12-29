import { FEEDS } from '../services/espnService';
import { SportKey, Tile } from '../types';
import { SPORTS } from './links';

// V9: the leagues the user has hidden on the front page, kept in this browser
// like the favorites. A list of what's hidden (not what's shown), so a league
// added later appears by itself. Each entry is a sport's key ("mlb") or one
// soccer league's ESPN slug ("esp.1"); "soccer" stands for all of soccer, and
// is never listed together with its leagues.

export const HIDDEN_KEY = 'press-box-live.hidden';

export const SOCCER_LEAGUES = FEEDS.soccer.map(f => ({ slug: f.slug || '', name: f.league || '' }));
const SLUGS = SOCCER_LEAGUES.map(l => l.slug);

export const readHidden = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(HIDDEN_KEY) || '[]');
    return Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
  } catch { return []; }
};
export const saveHidden = (hidden: string[]): void => {
  try { localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden)); } catch { /* this visit only */ }
};

export const isHidden = (t: Tile, hidden: string[]): boolean => hidden.includes(t.sport) || (!!t.slug && hidden.includes(t.slug));

/** The list after showing or hiding a whole sport (for soccer, every league). */
export const setSport = (hidden: string[], key: SportKey, show: boolean): string[] => {
  const rest = hidden.filter(k => k !== key && !(key === 'soccer' && SLUGS.includes(k)));
  return show ? rest : [...rest, key];
};

/** The list after showing or hiding one soccer league. With all of soccer hidden, showing one brings back only that one. */
export const setSoccerLeague = (hidden: string[], slug: string, show: boolean): string[] => {
  const off = SLUGS.filter(s => (s === slug ? !show : hidden.includes('soccer') || hidden.includes(s)));
  const rest = setSport(hidden, 'soccer', true);
  return off.length === SLUGS.length ? [...rest, 'soccer'] : [...rest, ...off];
};

/** How many of the leagues this server has are hidden, for the Leagues button. */
export const hiddenCount = (hidden: string[]): number =>
  SPORTS.reduce((n, s) => n + (hidden.includes(s.key) ? 1 : s.key === 'soccer' ? SLUGS.filter(l => hidden.includes(l)).length : 0), 0);
