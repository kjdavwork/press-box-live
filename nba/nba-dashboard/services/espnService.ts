import {
  BoxTeam, Conference, Game, GameDetailData, GameOdds, GameStatus, Injury, Leader, Play, ScheduleEntry, Scoreboard,
  StandingRow, Standings, Team, TeamInfo, TeamLive,
} from '../types';

// ESPN's public site API — same host and shapes as the football apps, sport
// slug basketball/nba. No auth. Called through this app's own server:
// `/espn/...` is proxied to https://site.api.espn.com/... by nginx in
// production (nginx.conf, short shared cache) and by Vite in `npm run dev`
// (vite.config.ts), so the browser never depends on ESPN's CORS header.
// Relative to the page (no leading slash): `espn/...` on the app's own port,
// `/<sport>/espn/...` under Press Box Live's front door. Both reach this app's nginx.
const ESPN = 'espn';
const BASE_URL = `${ESPN}/apis/site/v2/sports/basketball/nba`;
// Note `apis/v2`, not `apis/site/v2`, for standings.
const STANDINGS_URL = `${ESPN}/apis/v2/sports/basketball/nba/standings`;

// `status.type.name`. Seen 2026-11-08: SCHEDULED, IN_PROGRESS, END_PERIOD,
// HALFTIME, FINAL. The rest are ESPN's usual names; anything unlisted falls
// back to `status.type.state`. One table for the board and the detail view.
const STATUS_BY_NAME: Record<string, GameStatus> = {
  STATUS_SCHEDULED: GameStatus.SCHEDULED,
  STATUS_IN_PROGRESS: GameStatus.LIVE,
  STATUS_END_PERIOD: GameStatus.END_PERIOD,
  STATUS_HALFTIME: GameStatus.HALFTIME,
  STATUS_FINAL: GameStatus.FINAL,
  STATUS_POSTPONED: GameStatus.OFF,
  STATUS_CANCELED: GameStatus.OFF,
  STATUS_SUSPENDED: GameStatus.OFF,
  STATUS_DELAYED: GameStatus.OFF,
};

/** Q1–Q4, then OT, 2OT, 3OT… */
export const periodLabel = (period: number): string =>
  period <= 4 ? `Q${period}` : period === 5 ? 'OT' : `${period - 4}OT`;

/** "1st Quarter" … "4th Quarter", then OT, 2OT… */
export const periodName = (period: number): string =>
  period >= 1 && period <= 4 ? `${['1st', '2nd', '3rd', '4th'][period - 1]} Quarter` : periodLabel(period);

const mapStatus = (raw: any): { status: GameStatus; statusLabel: string } => {
  const type = raw?.type || {};
  const period = raw?.period || 0;
  let status = STATUS_BY_NAME[type.name];
  if (!status) {
    if (type.state === 'in') status = GameStatus.LIVE;
    else if (type.state === 'post') status = type.completed ? GameStatus.FINAL : GameStatus.OFF;
    else status = GameStatus.SCHEDULED;
  }
  let statusLabel = '';
  if (status === GameStatus.FINAL) statusLabel = period > 4 ? `Final/${periodLabel(period)}` : 'Final';
  else if (status === GameStatus.OFF) statusLabel = type.shortDetail || type.description || 'Not played';
  return { status, statusLabel };
};

const logoFor = (t: any): string =>
  t.logo || t.logos?.[0]?.href || (t.abbreviation ? `https://a.espncdn.com/i/teamlogos/nba/500/${t.abbreviation.toLowerCase()}.png` : '');

const mapTeam = (c: any): Team => {
  const t = c.team || {};
  return {
    id: t.id || '0',
    abbreviation: t.abbreviation || '',
    location: t.location || t.shortDisplayName || '',
    nickname: t.name || '',
    shortName: t.shortDisplayName || t.name || t.abbreviation || '',
    color: `#${t.color || '5b6270'}`,
    logo: logoFor(t),
    record: (c.records || []).find((r: any) => r.type === 'total' || r.name === 'overall')?.summary || '',
    score: parseInt(c.score) || 0,
    linescores: (c.linescores || []).map((l: any) => String(l.displayValue ?? l.value ?? '')),
  };
};

// NBA leaders sit on each competitor, not on the competition (checked 2026-11-08).
const mapLeaders = (comp: any): Leader[] => {
  const out: Leader[] = [];
  for (const c of comp.competitors || []) {
    for (const l of c.leaders || []) {
      const top = l.leaders?.[0];
      if (!top?.athlete || !['PTS', 'REB', 'AST'].includes(String(l.abbreviation).toUpperCase())) continue;
      out.push({ category: String(l.abbreviation).toUpperCase(), athlete: top.athlete.shortName || top.athlete.displayName || '',
        value: top.displayValue || '', teamId: c.team?.id || '' });
    }
  }
  return out;
};

const mapEvent = (event: any): Game | null => {
  const comp = event.competitions?.[0];
  const home = comp?.competitors?.find((c: any) => c.homeAway === 'home');
  const away = comp?.competitors?.find((c: any) => c.homeAway === 'away');
  if (!comp || !home?.team || !away?.team) return null;
  const { status, statusLabel } = mapStatus(event.status);
  const venue = comp.venue || {};
  const lp = comp.situation?.lastPlay;
  const pct = lp?.probability?.homeWinPercentage;
  // Some games only list regional/streaming outlets under geoBroadcasts.
  let broadcasts: string[] = (comp.broadcasts || []).flatMap((b: any) => b.names || []);
  if (!broadcasts.length) broadcasts = (comp.geoBroadcasts || []).map((b: any) => b.media?.shortName).filter(Boolean);
  return {
    id: event.id,
    startTime: event.date,
    status,
    statusLabel,
    period: event.status?.period || 0,
    clock: event.status?.displayClock || '',
    venue: venue.fullName || '',
    city: [venue.address?.city, venue.address?.state].filter(Boolean).join(', '),
    broadcasts: [...new Set(broadcasts)],
    note: comp.notes?.[0]?.headline || '',
    home: mapTeam(home),
    away: mapTeam(away),
    lastPlay: (lp?.text || '').trim(),
    homeWinPct: typeof pct === 'number' ? Math.round(pct * 100) : null,
    leaders: mapLeaders(comp),
  };
};

/**
 * One day's games. With no `dayKey`, ESPN picks its current day (and says
 * which in `day.date`) — that is "today" here, so the late-night rollover is
 * ESPN's call, not the browser clock's.
 * @returns null if the fetch failed — distinct from a day with no games, so a
 * background poll can keep what's on screen.
 */
export const fetchScoreboard = async (dayKey?: string): Promise<Scoreboard | null> => {
  const params = new URLSearchParams({ limit: '100' });
  if (dayKey) params.set('dates', dayKey);
  try {
    const response = await fetch(`${BASE_URL}/scoreboard?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const games = (data.events || []).map(mapEvent).filter((g: Game | null): g is Game => g !== null);
    const espnDay = String(data.day?.date || '').replace(/-/g, '');
    return { games, dayKey: dayKey || espnDay || firstGameDay(games) };
  } catch (error) {
    console.error('Error fetching scoreboard:', error);
    return null;
  }
};

const firstGameDay = (games: Game[]): string => {
  const d = games[0] ? new Date(games[0].startTime) : new Date();
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
};

const moneylineToImplied = (ml: number): number => (ml < 0 ? -ml / (-ml + 100) : 100 / (ml + 100));

const mapOdds = (data: any): GameOdds | null => {
  const entry = data.pickcenter?.[0];
  if (!entry || (!entry.details && entry.overUnder == null)) return null;
  const h = entry.homeTeamOdds?.moneyLine;
  const a = entry.awayTeamOdds?.moneyLine;
  let homeWinProbability: number | null = null;
  if (typeof h === 'number' && typeof a === 'number') {
    const hi = moneylineToImplied(h);
    const ai = moneylineToImplied(a);
    homeWinProbability = Math.round((hi / (hi + ai)) * 100);
  }
  return {
    provider: entry.provider?.name || 'Sportsbook',
    details: entry.details || '',
    overUnder: typeof entry.overUnder === 'number' ? entry.overUnder : null,
    homeWinProbability,
  };
};

const num = (v: any): number | null => (typeof v === 'number' ? v : v == null || v === '' ? null : Number(v));

// Timeouts and team fouls live only in the summary header, per competitor.
const mapTeamLive = (c: any): TeamLive => ({
  timeoutsLeft: num(c?.timeoutsRemaining),
  fouls: num(c?.fouls?.teamFoulsCurrent),
  foulsToGive: num(c?.fouls?.foulsToGive),
  bonusState: c?.fouls?.bonusState ?? null,
});

const mapPlay = (p: any): Play => ({
  id: String(p.id),
  period: p.period?.number || 0,
  clock: p.clock?.displayValue || '',
  type: p.type?.text || '',
  text: (p.text || '').trim(),
  teamId: p.team?.id || '',
  awayScore: Number(p.awayScore) || 0,
  homeScore: Number(p.homeScore) || 0,
  scoring: !!p.scoringPlay,
  wallclock: p.wallclock || '',
});

const mapBox = (tp: any): BoxTeam => {
  const s = tp.statistics?.[0] || {};
  return {
    teamId: tp.team?.id || '',
    labels: s.labels || s.names || [],
    players: (s.athletes || []).map((a: any) => ({
      id: a.athlete?.id || '',
      name: a.athlete?.shortName || a.athlete?.displayName || '',
      position: a.athlete?.position?.abbreviation || '',
      starter: !!a.starter,
      dnp: !!a.didNotPlay || !(a.stats || []).length,
      reason: a.reason || '',
      ejected: !!a.ejected,
      stats: a.stats || [],
    })),
    totals: s.totals || [],
  };
};

/** Live counters, play-by-play, box score, odds and injuries for one game, from one `summary` request. */
export const fetchGameDetail = async (gameId: string): Promise<GameDetailData | null> => {
  try {
    const response = await fetch(`${BASE_URL}/summary?event=${gameId}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const comps: any[] = data.header?.competitions?.[0]?.competitors || [];
    const injuries: Injury[] = [];
    for (const t of data.injuries || []) {
      for (const i of t.injuries || []) {
        injuries.push({
          teamId: t.team?.id || '',
          name: i.athlete?.shortName || i.athlete?.displayName || '',
          status: i.status || '',
          detail: i.details?.type || i.type?.description || '',
        });
      }
    }
    return {
      home: mapTeamLive(comps.find(c => c.homeAway === 'home')),
      away: mapTeamLive(comps.find(c => c.homeAway === 'away')),
      plays: (data.plays || []).map(mapPlay),
      box: (data.boxscore?.players || []).map(mapBox),
      odds: mapOdds(data),
      injuries,
      fetchedAt: Date.now(),
    };
  } catch (error) {
    console.error('Error fetching game detail:', error);
    return null;
  }
};

/** Both conferences in ESPN's seed order, plus a directory of all 30 teams. */
export const fetchStandings = async (): Promise<Standings | null> => {
  try {
    const response = await fetch(STANDINGS_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const out: Standings = { East: [], West: [], teams: {} };
    for (const child of data.children || []) {
      const conf: Conference = /west/i.test(child.name || '') ? 'West' : 'East';
      for (const e of child.standings?.entries || []) {
        const t = e.team || {};
        const stat = (type: string) => (e.stats || []).find((s: any) => s.type === type)?.displayValue ?? '';
        out[conf].push({
          teamId: t.id, seed: Number(stat('playoffseed')) || 99,
          wins: stat('wins'), losses: stat('losses'), gamesBehind: stat('gamesbehind'),
          lastTen: stat('lasttengames'), streak: stat('streak'), home: stat('home'), road: stat('road'),
        } as StandingRow);
        out.teams[t.id] = {
          id: t.id, abbreviation: t.abbreviation || '', location: t.location || '', nickname: t.name || '',
          displayName: t.displayName || '', logo: logoFor(t), conference: conf,
        } as TeamInfo;
      }
      out[conf].sort((a, b) => a.seed - b.seed);
    }
    return out;
  } catch (error) {
    console.error('Error fetching standings:', error);
    return null;
  }
};

const scoreText = (s: any): string => (s && typeof s === 'object' ? s.displayValue ?? '' : s ?? '');

/** One team's full season schedule (results so far, games to come). */
export const fetchTeamSchedule = async (teamId: string): Promise<ScheduleEntry[] | null> => {
  try {
    const response = await fetch(`${BASE_URL}/teams/${teamId}/schedule`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const out: ScheduleEntry[] = [];
    for (const e of data.events || []) {
      const c = e.competitions?.[0];
      const me = c?.competitors?.find((x: any) => x.team?.id === teamId);
      const op = c?.competitors?.find((x: any) => x.team?.id !== teamId);
      if (!me || !op) continue;
      out.push({
        id: e.id, date: e.date, homeAway: me.homeAway === 'home' ? 'home' : 'away', opponentId: op.team.id,
        state: c.status?.type?.state || 'pre', myScore: scoreText(me.score), theirScore: scoreText(op.score),
        won: typeof me.winner === 'boolean' ? me.winner : null,
        tv: (c.broadcasts || []).map((b: any) => b.media?.shortName).filter(Boolean)[0] || '',
      });
    }
    return out.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  } catch (error) {
    console.error('Error fetching team schedule:', error);
    return null;
  }
};
