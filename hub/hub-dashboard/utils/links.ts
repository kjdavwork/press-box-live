import { SportKey, Tile } from '../types';

// Where each app lives under Press Box Live's address, and how a tile links
// to one game in it (the `#game-…` links added in each app's 2026-11-11 version).

export interface SportInfo { key: SportKey; sport: string; app: string; path: string }

export const SPORTS: SportInfo[] = [
  { key: 'nfl', sport: 'NFL', app: 'Gridiron Live', path: 'nfl/' },
  { key: 'ncaaf', sport: 'College Football', app: 'NCAAF Live', path: 'ncaaf/' },
  { key: 'nba', sport: 'NBA', app: 'Hardwood Live', path: 'nba/' },
  { key: 'nhl', sport: 'NHL', app: 'NHL Live', path: 'nhl/' },
  { key: 'mlb', sport: 'MLB', app: 'Diamond Live', path: 'mlb/' },
  { key: 'soccer', sport: 'Soccer', app: 'Pitch Live', path: 'soccer/' },
  { key: 'golf', sport: 'Golf', app: 'Fairway Live', path: 'golf/' },
];
export const SPORT = Object.fromEntries(SPORTS.map(s => [s.key, s])) as Record<SportKey, SportInfo>;

/**
 * V8: the single-container install (`pblive/`) serves only the sports picked
 * with SPORTS= and lists them in `sports.json`; index.tsx reads it before the
 * page starts and this drops the others from SPORTS. Elsewhere (the separate
 * containers, port 3016) there's no sports.json, and every sport stays.
 */
export const applyEnabledSports = (keys: unknown): void => {
  if (!Array.isArray(keys)) return;
  const on = new Set(keys.map(String));
  if (!SPORTS.some(s => on.has(s.key))) return;
  for (let i = SPORTS.length - 1; i >= 0; i--) if (!on.has(SPORTS[i].key)) SPORTS.splice(i, 1);
};
export const sportOn = (key: SportKey): boolean => SPORTS.some(s => s.key === key);

/** ESPN's NHL abbreviations where the NHL's own differ (the NHL app uses the NHL's). */
const ESPN_TO_NHL: Record<string, string> = { SJ: 'SJS', TB: 'TBL', NJ: 'NJD', LA: 'LAK' };
export const nhlAbbr = (espn: string) => ESPN_TO_NHL[espn] || espn;
export const espnNhlAbbr = (nhl: string) => Object.entries(ESPN_TO_NHL).find(([, v]) => v === nhl)?.[0] || nhl;

export const gameLink = (t: Tile): string => {
  const base = SPORT[t.sport].path;
  if (t.sport === 'soccer') return `${base}#game-${t.slug}-${t.id}`;
  if (t.sport === 'nhl') return `${base}#game-${nhlAbbr(t.away.abbr)}-${nhlAbbr(t.home.abbr)}`;
  return `${base}#game-${t.id}`;
};

// ---- favorites, read from each app's own storage on this address ----

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };

export interface Favorites {
  nfl: string[]; ncaaf: string[]; nba: string[]; mlb: string[];
  /** NHL abbreviations (NHL's own, e.g. TBL). */
  nhl: string[];
  /** ESPN soccer team ids, across every league. */
  soccer: string[];
  golfPlayers: string[];
}

/** Each app keeps up to 5 favorites (V7). */
export const MAX_FAVORITES = 5;

const ids = (v: unknown): string[] =>
  [...new Set((Array.isArray(v) ? v : [])
    .map(x => (x && typeof x === 'object' ? (x as { id?: unknown }).id : x))
    .filter(x => typeof x === 'string' || typeof x === 'number')
    .map(String).filter(Boolean))].slice(0, MAX_FAVORITES);

/**
 * A team app's favorite list. V7 accepts both forms, since the apps move to
 * lists one deploy at a time: the new JSON list (`["12","5"]`) and the old
 * single value (a bare id or NHL abbreviation, read as a one-team list).
 */
const readList = (key: string): string[] => {
  const raw = read(key);
  if (!raw) return [];
  if (raw.trim().startsWith('[')) { try { return ids(JSON.parse(raw)); } catch { return []; } }
  return [raw.trim()];
};

/**
 * Pitch Live: the new list across all leagues (`[{ "league": "eng.1", "id": "359" }]`,
 * or plain ids), or the old one-per-league object (`{ "eng.1": "359" }`).
 */
const readSoccer = (): string[] => {
  try {
    const v = JSON.parse(read('pitch-live.fav') || '[]');
    if (Array.isArray(v)) return ids(v);
    if (v && typeof v === 'object') return ids(Object.values(v));
  } catch { /* none */ }
  return [];
};

/**
 * Gridiron Live, NCAAF Live, Hardwood Live and Diamond Live keep ESPN team
 * ids; Pitch Live ESPN soccer team ids; NHL NHL abbreviations; Fairway Live a
 * list of player ids.
 */
export const readFavorites = (): Favorites => {
  let golfPlayers: string[] = [];
  try { const v = JSON.parse(read('fairway-live.my-players') || '[]'); if (Array.isArray(v)) golfPlayers = v.map(String); } catch { /* none */ }
  return {
    nfl: readList('gridiron-live.fav'), ncaaf: readList('ncaaf-live.fav'), nba: readList('hardwood-live.fav'),
    mlb: readList('diamond-live.fav'), nhl: readList('nhl_favorite_team'), soccer: readSoccer(), golfPlayers,
  };
};

export const hasAnyFavorite = (f: Favorites): boolean =>
  !!(f.nfl.length || f.ncaaf.length || f.nba.length || f.mlb.length || f.nhl.length || f.soccer.length || f.golfPlayers.length);

export const isFavorite = (t: Tile, f: Favorites): boolean => {
  const plays = (list: string[]) => list.some(id => t.away.id === id || t.home.id === id);
  if (t.sport === 'nfl') return plays(f.nfl);
  if (t.sport === 'ncaaf') return plays(f.ncaaf);
  if (t.sport === 'soccer') return plays(f.soccer);
  if (t.sport === 'nba') return plays(f.nba);
  if (t.sport === 'mlb') return plays(f.mlb);
  if (t.sport === 'nhl') return f.nhl.some(a => [t.away.abbr, t.home.abbr].includes(espnNhlAbbr(a)));
  return false;
};
