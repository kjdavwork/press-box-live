import {
  Athlete, BoxTable, BoxTeam, Decision, Division, Game, GameDetailData, GameStatus, Odds, Play, Probable, ScheduleEntry,
  Side, Situation, StandingRow, Standings, Team,
} from '../types';
import { localDayKey } from '../utils/date';

// ESPN's public site API for MLB. No auth. Called through this app's own
// server: `/espn/...` is proxied to https://site.api.espn.com/... by nginx in
// production (nginx.conf, short shared cache) and by Vite in `npm run dev`
// (vite.config.ts), so the browser never depends on ESPN's CORS header.
// This is the only file that reads raw ESPN JSON. Shapes checked 2026-11-11
// against finished games (09/20/2026 slate, World Series Game 5); the live
// `situation` and in-game status strings haven't been seen yet.
// Relative to the page (no leading slash): `espn/...` on the app's own port,
// `/<sport>/espn/...` under Press Box Live's front door. Both reach this app's nginx.
const ESPN = 'espn';
const BASE_URL = `${ESPN}/apis/site/v2/sports/baseball/mlb`;
const STANDINGS_URL = `${ESPN}/apis/v2/sports/baseball/mlb/standings?level=3`;

const get = async (url: string): Promise<any> => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
};

const num = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : null;
};

// `status.type.name`. Seen: STATUS_SCHEDULED, STATUS_FINAL. The rest are
// ESPN's usual names for baseball; anything unlisted falls back to
// `status.type.state` (pre / in / post).
const STATUS_BY_NAME: Record<string, GameStatus> = {
  STATUS_SCHEDULED: GameStatus.SCHEDULED,
  STATUS_IN_PROGRESS: GameStatus.LIVE,
  STATUS_END_PERIOD: GameStatus.LIVE,
  STATUS_MIDDLE: GameStatus.LIVE,
  STATUS_DELAYED: GameStatus.DELAYED,
  STATUS_RAIN_DELAY: GameStatus.DELAYED,
  STATUS_FINAL: GameStatus.FINAL,
  STATUS_FINAL_PEN: GameStatus.FINAL,
  STATUS_FULL_TIME: GameStatus.FINAL,
  STATUS_POSTPONED: GameStatus.POSTPONED,
  STATUS_SUSPENDED: GameStatus.SUSPENDED,
  STATUS_CANCELED: GameStatus.CANCELED,
  STATUS_FORFEIT: GameStatus.FINAL,
};
const mapStatus = (st: any): GameStatus => {
  const t = st?.type || {};
  if (STATUS_BY_NAME[t.name]) return STATUS_BY_NAME[t.name];
  if (/delay/i.test(t.description || t.detail || '')) return GameStatus.DELAYED;
  return t.state === 'in' ? GameStatus.LIVE : t.state === 'post' ? GameStatus.FINAL : GameStatus.SCHEDULED;
};

/** "Top 7th", "Bot 7th", "Mid 7th", "End 7th" → half and inning. */
const parseInning = (detail: string, period: number): { inning: number; half: Game['half'] } => {
  const m = /^(top|bot|bottom|mid|middle|end)\w*\s+(?:of\s+(?:the\s+)?)?(\d+)/i.exec(detail || '');
  if (!m) return { inning: period || 0, half: null };
  const w = m[1].toLowerCase();
  return { inning: Number(m[2]), half: w === 'top' ? 'top' : w.startsWith('bot') ? 'bottom' : w.startsWith('mid') ? 'mid' : 'end' };
};

export const mapTeam = (t: any): Team => {
  const logos: any[] = t?.logos || [];
  const pick = (dark: boolean) => logos.find(l => (l.rel || []).includes('scoreboard') === false && (l.rel || []).includes('dark') === dark)?.href;
  return {
    id: String(t?.id ?? ''),
    abbreviation: t?.abbreviation || '',
    name: t?.displayName || '',
    short: t?.shortDisplayName || t?.name || '',
    logo: t?.logo || pick(false) || '',
    logoDark: t?.logoDark || pick(true) || t?.logo || pick(false) || '',
    color: t?.color || '333333',
    alt: t?.alternateColor || 'cccccc',
  };
};

const mapProbable = (x: any): Probable | null => {
  const p = (x?.probables || [])[0];
  const a = p?.athlete;
  if (!a?.id) return null;
  const s: Record<string, string> = {};
  for (const k of p.statistics || []) s[k.abbreviation] = k.displayValue;
  return { id: String(a.id), name: a.displayName || a.fullName || '', short: a.shortName || '', record: s.W != null ? `${s.W}-${s.L ?? 0}` : '', era: s.ERA || '' };
};

const mapSide = (x: any): Side => ({
  team: mapTeam(x?.team),
  score: num(x?.score),
  hits: num(x?.hits),
  errors: num(x?.errors),
  innings: (x?.linescores || []).map((l: any) => num(l?.value)),
  record: (x?.records || []).find((r: any) => r.type === 'total')?.summary || '',
  probable: mapProbable(x),
  winner: !!x?.winner,
});

const athleteId = (v: any): boolean => !!(v && (v === true || v.athlete || v.playerId || v.id));
const mapSituation = (s: any): Situation | null => {
  if (!s) return null;
  return {
    balls: num(s.balls) ?? 0, strikes: num(s.strikes) ?? 0, outs: num(s.outs) ?? 0,
    onFirst: athleteId(s.onFirst), onSecond: athleteId(s.onSecond), onThird: athleteId(s.onThird),
    batter: s.batter?.athlete?.shortName || s.batter?.athlete?.displayName || '',
    pitcher: s.pitcher?.athlete?.shortName || s.pitcher?.athlete?.displayName || '',
    lastPlay: s.lastPlay?.text || '',
  };
};

const mapDecisions = (status: any): Game['decisions'] => {
  const out: Game['decisions'] = {};
  for (const f of status?.featuredAthletes || []) {
    const a = f.athlete || {};
    const stats: Record<string, string> = {};
    for (const k of f.statistics || []) stats[k.abbreviation] = k.displayValue;
    const d: Decision = { id: String(a.id ?? ''), name: a.displayName || '', short: a.shortName || '', stats };
    if (f.name === 'winningPitcher') out.win = d;
    else if (f.name === 'losingPitcher') out.loss = d;
    else if (f.name === 'savingPitcher' || f.name === 'saves') out.save = d;
  }
  return out;
};

const mapEvent = (e: any): Game | null => {
  const c = e?.competitions?.[0];
  const away = c?.competitors?.find((x: any) => x.homeAway === 'away');
  const home = c?.competitors?.find((x: any) => x.homeAway === 'home');
  if (!away || !home) return null;
  const status = mapStatus(c.status || e.status);
  const detail = c.status?.type?.shortDetail || c.status?.type?.detail || '';
  const { inning, half } = parseInning(detail, c.status?.period);
  const addr = c.venue?.address || {};
  return {
    id: String(e.id),
    startTime: e.date,
    status,
    detail,
    inning,
    half,
    away: mapSide(away),
    home: mapSide(home),
    venue: c.venue?.fullName || '',
    city: [addr.city, addr.state].filter(Boolean).join(', '),
    tv: (c.broadcasts || []).flatMap((b: any) => b.names || []),
    situation: status === GameStatus.LIVE ? mapSituation(c.situation) : null,
    decisions: mapDecisions(c.status),
    note: (c.notes || [])[0]?.headline || '',
  };
};

export interface Scoreboard { games: Game[]; dayKey: string }

const getDay = async (dayKey?: string) => {
  const params = new URLSearchParams({ limit: '100' });
  if (dayKey) params.set('dates', dayKey);
  const data = await get(`${BASE_URL}/scoreboard?${params}`);
  const games = (data.events || []).map(mapEvent).filter((g: Game | null): g is Game => g !== null);
  return { games, espnDay: String(data.day?.date || '').replace(/-/g, '') };
};

const isOver = (g: Game) => g.status === GameStatus.FINAL || g.status === GameStatus.POSTPONED || g.status === GameStatus.CANCELED;

/**
 * One day's games. With no `dayKey`, "today" is ESPN's current day (it keeps
 * a West Coast game that runs past midnight on the right day), except that
 * ESPN holds on to the previous day until about midday Eastern: once every
 * game on ESPN's day is over and the browser's date is later, the browser's
 * date is today (the rule found on Hardwood Live, 2026-11-11).
 * @returns null if the fetch failed — distinct from a day with no games.
 */
export const fetchScoreboard = async (dayKey?: string): Promise<Scoreboard | null> => {
  try {
    if (dayKey) return { games: (await getDay(dayKey)).games, dayKey };
    const cur = await getDay();
    const espnDay = cur.espnDay || localDayKey();
    const local = localDayKey();
    if (cur.games.every(isOver) && local > espnDay) return { games: (await getDay(local)).games, dayKey: local };
    return { games: cur.games, dayKey: espnDay };
  } catch (error) {
    console.error('Error fetching scoreboard:', error);
    return null;
  }
};

// ---- game detail ----

const mapPlay = (p: any): Play => {
  const part: Record<string, string> = {};
  for (const x of p.participants || []) if (x?.type && x.athlete?.id) part[x.type] = String(x.athlete.id);
  const half = String(p.period?.type || '').slice(0, 1).toUpperCase() as Play['half'];
  return {
    id: String(p.id ?? ''),
    t: Date.parse(p.wallclock) || 0,
    half: ['T', 'B', 'M', 'E'].includes(half) ? half : '',
    inning: num(p.period?.number) ?? 0,
    kind: p.type?.type || '',
    text: p.text || '',
    balls: num(p.resultCount?.balls), strikes: num(p.resultCount?.strikes), outs: num(p.outs),
    away: num(p.awayScore) ?? 0, home: num(p.homeScore) ?? 0,
    scoring: !!p.scoringPlay, runs: num(p.scoreValue) ?? 0,
    pitcherId: part.pitcher || '', batterId: part.batter || '',
    onFirst: part.onFirst || '', onSecond: part.onSecond || '', onThird: part.onThird || '',
    summary: p.summaryType || '',
    pitchType: p.pitchType?.abbreviation || '', pitchName: p.pitchType?.text || '', mph: num(p.pitchVelocity),
    px: num(p.pitchCoordinate?.x), py: num(p.pitchCoordinate?.y),
    hx: num(p.hitCoordinate?.x), hy: num(p.hitCoordinate?.y),
  };
};

const mapAthlete = (a: any, pos?: string): Athlete => {
  const name = a?.displayName || a?.fullName || '';
  return { name, short: a?.shortName || name, last: a?.lastName || name.split(' ').slice(1).join(' ') || name, pos: pos || a?.position?.abbreviation || '' };
};

export const fetchGameDetail = async (id: string): Promise<GameDetailData | null> => {
  try {
    const s = await get(`${BASE_URL}/summary?event=${id}`);
    const athletes: Record<string, Athlete> = {};
    for (const r of s.rosters || []) for (const x of r.roster || []) if (x.athlete?.id) athletes[String(x.athlete.id)] = mapAthlete(x.athlete, x.position?.abbreviation);
    const box: BoxTeam[] = (s.boxscore?.players || []).map((bt: any): BoxTeam => {
      const table = (kind: string): BoxTable | null => {
        const g = (bt.statistics || []).find((x: any) => x.type === kind);
        if (!g) return null;
        return {
          labels: g.labels || [],
          rows: (g.athletes || []).map((a: any) => {
            const aid = String(a.athlete?.id ?? '');
            if (aid && !athletes[aid]) athletes[aid] = mapAthlete(a.athlete, a.position?.abbreviation);
            if (aid && a.position?.abbreviation) athletes[aid].pos = a.position.abbreviation;
            return { id: aid, starter: !!a.starter, sub: !!a.substitution, stats: a.stats || [] };
          }),
          totals: g.totals || null,
        };
      };
      return { teamId: String(bt.team?.id ?? ''), batting: table('batting'), pitching: table('pitching') };
    });
    let last = 0;
    const plays = (s.plays || []).map(mapPlay).map((p: Play) => { last = Math.max(last, p.t || last); return { ...p, t: last }; });
    const wp: Record<string, number> = {};
    for (const w of s.winprobability || []) if (typeof w.homeWinPercentage === 'number') wp[String(w.playId)] = w.homeWinPercentage;
    const pk = (s.pickcenter || [])[0];
    const odds: Odds | null = pk ? {
      provider: pk.provider?.name || '', details: pk.details || '', overUnder: num(pk.overUnder),
      awayML: num(pk.awayTeamOdds?.moneyLine), homeML: num(pk.homeTeamOdds?.moneyLine),
    } : null;
    return { plays, athletes, box, wp, odds, attendance: num(s.gameInfo?.attendance), fetchedAt: Date.now() };
  } catch (error) {
    console.error('Error fetching game detail:', error);
    return null;
  }
};

// ---- standings, teams, schedules ----

export const fetchTeams = async (): Promise<Record<string, Team> | null> => {
  try {
    const d = await get(`${BASE_URL}/teams`);
    const out: Record<string, Team> = {};
    for (const x of d.sports?.[0]?.leagues?.[0]?.teams || []) { const t = mapTeam(x.team); out[t.id] = t; }
    return out;
  } catch (error) {
    console.error('Error fetching teams:', error);
    return null;
  }
};

export const fetchStandings = async (teams: Record<string, Team>): Promise<Standings | null> => {
  try {
    const d = await get(STANDINGS_URL);
    const divisions: Division[] = [];
    for (const lg of d.children || []) {
      const league: 'AL' | 'NL' = /American/.test(lg.name) ? 'AL' : 'NL';
      for (const dv of lg.children || []) {
        const rows: StandingRow[] = (dv.standings?.entries || []).map((e: any): StandingRow => {
          const st: Record<string, any> = {};
          for (const x of e.stats || []) st[x.type || x.name] = x;
          const v = (k: string) => st[k]?.displayValue ?? '';
          const tid = String(e.team?.id ?? '');
          if (!teams[tid]) teams[tid] = mapTeam(e.team);
          return {
            teamId: tid, w: num(st.wins?.value) ?? 0, l: num(st.losses?.value) ?? 0, pct: num(st.winpercent?.value) ?? 0,
            gb: v('divisiongamesbehind') || v('gamesbehind'), l10: v('lasttengames'), streak: v('streak'),
            home: v('home'), road: v('road'), diff: v('pointdifferential') || v('differential'), clincher: v('clincher'),
          };
        });
        rows.sort((a, b) => b.pct - a.pct || b.w - a.w);
        divisions.push({ name: String(dv.name || '').replace('American League', 'AL').replace('National League', 'NL'), league, rows });
      }
    }
    return divisions.length ? { divisions, teams } : null;
  } catch (error) {
    console.error('Error fetching standings:', error);
    return null;
  }
};

/** A team's regular season and, once it exists, its postseason. */
export const fetchTeamSchedule = async (teamId: string, teams: Record<string, Team>, season: number): Promise<ScheduleEntry[] | null> => {
  try {
    const parts = await Promise.all([2, 3].map(t => get(`${BASE_URL}/teams/${teamId}/schedule?season=${season}&seasontype=${t}`).catch(() => ({ events: [] }))));
    const out: ScheduleEntry[] = [];
    for (const d of parts) for (const e of d.events || []) {
      const c = e.competitions?.[0];
      const me = c?.competitors?.find((x: any) => String(x.team?.id) === teamId);
      const op = c?.competitors?.find((x: any) => String(x.team?.id) !== teamId);
      if (!me || !op) continue;
      const state = c.status?.type?.state || 'pre';
      const postponed = /postpon|cancel/i.test(c.status?.type?.name || '');
      out.push({
        id: String(e.id), date: e.date, opp: teams[String(op.team.id)] || mapTeam(op.team), home: me.homeAway === 'home', state, postponed,
        rf: state === 'post' && !postponed ? num(me.score?.value ?? me.score) : null, ra: state === 'post' && !postponed ? num(op.score?.value ?? op.score) : null,
      });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    console.error('Error fetching team schedule:', error);
    return null;
  }
};
