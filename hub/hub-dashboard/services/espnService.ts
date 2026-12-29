import { GolfEvent, GolfRow, NextDay, Side, SportKey, Tile } from '../types';

// ESPN's public site API, through this container's own nginx (`espn/...`),
// like every app. The only file that reads raw ESPN JSON. One scoreboard per
// sport (soccer: one per league Pitch Live shows), by day.
const ESPN = 'espn/apis/site/v2/sports';

export interface Feed { path: string; query?: string; league?: string; slug?: string }

export const FEEDS: Record<Exclude<SportKey, 'golf'>, Feed[]> = {
  nfl: [{ path: 'football/nfl' }],
  ncaaf: [{ path: 'football/college-football', query: 'groups=80&limit=300' }], // FBS, like NCAAF Live
  nba: [{ path: 'basketball/nba' }],
  nhl: [{ path: 'hockey/nhl' }],
  mlb: [{ path: 'baseball/mlb', query: 'limit=100' }],
  // Pitch Live's leagues (its LEAGUES list).
  soccer: [
    ['usa.1', 'MLS'], ['eng.1', 'Premier League'], ['esp.1', 'LaLiga'], ['ger.1', 'Bundesliga'],
    ['ita.1', 'Serie A'], ['fra.1', 'Ligue 1'], ['mex.1', 'Liga MX'], ['usa.nwsl', 'NWSL'],
  ].map(([slug, league]) => ({ path: `soccer/${slug}`, slug, league })),
};

const get = async (url: string): Promise<any> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : null;
};

/**
 * A golfer's running total to par as ESPN shows it ("-5", "E"). During a
 * round the leaderboard's `score` holds only completed rounds (seen
 * 2026-12-04), so prefer `statistics` → `scoreToPar`, which is current.
 */
const golfToPar = (x: any): string => {
  const stat = (x?.statistics || []).find((s: any) => s?.name === 'scoreToPar')?.displayValue;
  return typeof stat === 'string' && /^(E|[+-]?\d+)$/.test(stat.trim()) ? stat.trim() : x?.score?.displayValue ?? '';
};

const side = (x: any): Side => {
  const t = x?.team || {};
  const rank = num(x?.curatedRank?.current);
  return {
    id: String(t.id ?? ''),
    abbr: t.abbreviation || '',
    name: t.shortDisplayName || t.name || t.displayName || '',
    logo: t.logo || t.logos?.[0]?.href || '',
    score: x?.score == null || x.score === '' ? null : num(typeof x.score === 'object' ? x.score.value : x.score),
    rank: rank && rank <= 25 ? rank : null,
    winner: !!x?.winner,
  };
};

const mapEvent = (sport: SportKey, feed: Feed, e: any): Tile | null => {
  const c = e?.competitions?.[0];
  const home = c?.competitors?.find((x: any) => x.homeAway === 'home');
  const away = c?.competitors?.find((x: any) => x.homeAway === 'away');
  if (!home || !away) return null;
  const t = c.status?.type || e.status?.type || {};
  return {
    id: String(e.id),
    sport,
    league: feed.league || '',
    slug: feed.slug || '',
    start: e.date,
    state: t.state === 'in' ? 'in' : t.state === 'post' ? 'post' : 'pre',
    status: t.shortDetail || t.detail || '',
    scheduled: t.name === 'STATUS_SCHEDULED',
    away: side(away),
    home: side(home),
    note: (c.notes || [])[0]?.headline || '',
  };
};

/** One sport's games on a day (YYYYMMDD), leaving out the soccer leagues in `skip` (ESPN slugs). null if every request failed. */
export const fetchSportDay = async (sport: Exclude<SportKey, 'golf'>, day: string, skip: string[] = []): Promise<Tile[] | null> => {
  const results = await Promise.all(FEEDS[sport].filter(f => !f.slug || !skip.includes(f.slug)).map(async f => {
    try {
      const d = await get(`${ESPN}/${f.path}/scoreboard?dates=${day}${f.query ? `&${f.query}` : ''}`);
      return (d.events || []).map((e: any) => mapEvent(sport, f, e)).filter(Boolean) as Tile[];
    } catch (err) {
      console.error(`Error fetching ${f.path}:`, err);
      return null;
    }
  }));
  if (results.every(r => r === null)) return null;
  return results.flatMap(r => r || []);
};

const addDays = (day: string, n: number) => {
  const d = new Date(Number(day.slice(0, 4)), Number(day.slice(4, 6)) - 1, Number(day.slice(6, 8)), 12);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

/** The next day with games, up to a week out (for a sport with none today). */
export const fetchNextDay = async (sport: Exclude<SportKey, 'golf'>, today: string, skip: string[] = []): Promise<NextDay | null> => {
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i);
    const games = await fetchSportDay(sport, day, skip);
    if (games && games.length) return { day, count: games.length, first: games.map(g => g.start).sort()[0] };
  }
  return null;
};

// ---- golf: this week's PGA Tour event ----

export const fetchGolf = async (): Promise<GolfEvent | null> => {
  try {
    const sb = await get(`${ESPN}/golf/pga/scoreboard`);
    const ev = [...(sb.events || [])].sort((a, b) => (b.competitions?.[0]?.competitors?.length || 0) - (a.competitions?.[0]?.competitors?.length || 0))[0];
    if (!ev) return null;
    const lb = (await get(`${ESPN}/golf/leaderboard?league=pga&event=${ev.id}`)).events?.[0];
    if (!lb) return null;
    const comp = lb.competitions?.[0] || {};
    const st = comp.status?.type || lb.status?.type || {};
    const all: GolfRow[] = [...(comp.competitors || [])]
      .sort((a: any, b: any) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999))
      .map((x: any): GolfRow => {
        const s = x.status || {};
        const thru = s.type?.shortDetail === 'F' ? 'F' : typeof s.thru === 'number' && s.thru > 0 ? String(s.displayThru || s.thru) : s.teeTime ? new Date(s.teeTime).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }) : s.type?.shortDetail || '';
        return { id: String(x.id), pos: s.position?.displayName || '', name: x.athlete?.shortName || x.athlete?.displayName || '', toPar: golfToPar(x), thru };
      });
    const onCourse = (comp.competitors || []).filter((x: any) => typeof x.status?.thru === 'number' && x.status.thru > 0 && x.status.thru < 18).length;
    return {
      id: String(lb.id), name: lb.name || ev.name || '', state: st.state === 'in' ? 'in' : st.state === 'post' ? 'post' : 'pre',
      detail: st.detail || st.shortDetail || '', start: lb.date || ev.date || '', rows: all.slice(0, 5), all, onCourse,
    };
  } catch (err) {
    console.error('Error fetching golf:', err);
    return null;
  }
};
