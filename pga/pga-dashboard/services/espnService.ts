import {
  Board, Course, Cup, CupMatch, CupPlayer, CupSession, CupSide, HoleScore, PastWinner, Player, PlayerState, Round, ScheduleEntry,
  StatLeader, Tournament,
} from '../types';
import { CUP_POINTS, RYDER_HOLDER, teamName } from '../utils/cup';

// ESPN's public site API for PGA Tour golf. No auth. Called through this
// app's own server: `/espn/...` is proxied to https://site.api.espn.com/...
// by nginx in production (nginx.conf, short shared cache) and by Vite in
// `npm run dev` (vite.config.ts), so the browser never depends on ESPN's
// CORS header. This is the only file that reads raw ESPN JSON.
// Relative to the page (no leading slash): `espn/...` on the app's own port,
// `/<sport>/espn/...` under Press Box Live's front door. Both reach this app's nginx.
const ESPN = 'espn';
// Positions, tee times, thru, the cut, earnings and the course card.
// (`/golf/pga/leaderboard` 404s; the league goes in the query.)
const LEADERBOARD_URL = `${ESPN}/apis/site/v2/sports/golf/leaderboard?league=pga`;
// Each player's score on every hole, in the order played, and the season
// calendar. No `event` = ESPN's current event. For a finished event ESPN
// ignores `event` and answers with this week's; `dates=<start day>` still
// returns it (checked 2026-11-10 for five fall events), so fetchBoard falls
// back to that.
const SCOREBOARD_URL = `${ESPN}/apis/site/v2/sports/golf/pga/scoreboard`;

const get = async (url: string): Promise<any> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
};

/** "E" → 0, "-5" → −5, "+3" → 3; anything else ("--", "") → null. */
export const parseToPar = (s: unknown): number | null => {
  if (typeof s === 'number') return s;
  const t = String(s ?? '').trim();
  if (t === 'E') return 0;
  return /^[+-]?\d+$/.test(t) ? parseInt(t, 10) : null;
};

/**
 * A player's running total to par. During a round the leaderboard's `score`
 * holds only completed rounds (seen 2026-12-04, Hero World Challenge round 2:
 * Cameron Young −2 + −3 through 9 showed "−2" while ranked T3), so read
 * `statistics` → `scoreToPar`, which is current, and fall back to `score`.
 */
export const totalToPar = (x: any): number | null => {
  const stat = (x?.statistics || []).find((s: any) => s?.name === 'scoreToPar');
  return parseToPar(stat?.displayValue) ?? parseToPar(x?.score?.displayValue);
};

const headshotUrl = (id: string) =>
  `https://a.espncdn.com/combiner/i?img=/i/headshots/golf/players/full/${id}.png&w=176&h=128&scale=crop`;

// `status.type.name` per player. Seen 2026-11-09: STATUS_FINISH, STATUS_CUT.
// The rest are guesses at ESPN's usual names; anything unlisted falls back
// to `shortDetail` and `state` in playerState.
const STATE_BY_NAME: Record<string, PlayerState> = {
  STATUS_SCHEDULED: PlayerState.NOT_STARTED,
  STATUS_IN_PROGRESS: PlayerState.PLAYING,
  STATUS_PLAY_COMPLETE: PlayerState.FINISHED,
  STATUS_FINISH: PlayerState.FINISHED,
  STATUS_CUT: PlayerState.CUT,
  STATUS_WITHDRAWN: PlayerState.WITHDRAWN,
  STATUS_WD: PlayerState.WITHDRAWN,
  STATUS_DISQUALIFIED: PlayerState.DISQUALIFIED,
  STATUS_DQ: PlayerState.DISQUALIFIED,
};

const playerState = (st: any, thru: number): PlayerState => {
  const type = st?.type || {};
  const byName = STATE_BY_NAME[type.name];
  if (byName && byName !== PlayerState.NOT_STARTED && byName !== PlayerState.PLAYING) return byName;
  const short = String(type.shortDetail || st?.displayValue || '').toUpperCase();
  if (short === 'CUT' || short === 'MC') return PlayerState.CUT;
  if (short === 'WD') return PlayerState.WITHDRAWN;
  if (short === 'DQ') return PlayerState.DISQUALIFIED;
  if (thru >= 18 || short === 'F') return PlayerState.FINISHED;
  if (thru > 0 || type.state === 'in') return thru > 0 ? PlayerState.PLAYING : PlayerState.NOT_STARTED;
  return type.state === 'post' ? PlayerState.FINISHED : PlayerState.NOT_STARTED;
};

/** Hole-by-hole from the scoreboard, by player id: rounds 1–4, and playoff holes (ESPN's round 5). */
const holesByPlayer = (event: any): Map<string, { rounds: Map<number, HoleScore[]>; playoff: HoleScore[] }> => {
  const out = new Map<string, { rounds: Map<number, HoleScore[]>; playoff: HoleScore[] }>();
  for (const c of event?.competitions?.[0]?.competitors || []) {
    const rounds = new Map<number, HoleScore[]>();
    let playoff: HoleScore[] = [];
    for (const r of c.linescores || []) {
      const holes: HoleScore[] = (r.linescores || [])
        .filter((h: any) => typeof h.value === 'number' && h.value > 0)
        .map((h: any) => ({ hole: h.period, strokes: h.value }));
      if (r.period >= 1 && r.period <= 4) rounds.set(r.period, holes);
      else if (r.period === 5) playoff = holes;
    }
    out.set(String(c.id), { rounds, playoff });
  }
  return out;
};

const mapPlayer = (x: any, holes: ReturnType<typeof holesByPlayer>, currentRound: number): Player => {
  const a = x.athlete || {}, st = x.status || {};
  const h = holes.get(String(x.id));
  const rounds: Round[] = (x.linescores || [])
    .filter((r: any) => r.period >= 1 && r.period <= 4)
    .map((r: any): Round => {
      const hs = h?.rounds.get(r.period) || [];
      return {
        n: r.period,
        toPar: parseToPar(r.displayValue),
        strokes: hs.length === 18 && typeof r.value === 'number' ? r.value : null,
        teeTime: r.teeTime || null,
        position: typeof r.currentPosition === 'number' ? r.currentPosition : null,
        startHole: hs[0]?.hole ?? 1,
        holes: hs,
      };
    });
  const period = st.period || currentRound;
  const thru = typeof st.thru === 'number' ? st.thru : 0;
  const state = playerState(st, thru);
  // ESPN numbers a playoff as round 5; "today" is still the last regular round.
  const cur = rounds.find(r => r.n === Math.min(period, 4));
  const out = state === PlayerState.CUT || state === PlayerState.WITHDRAWN || state === PlayerState.DISQUALIFIED;
  const posName = (st.position || {}).displayName;
  return {
    id: String(x.id),
    name: a.displayName || '',
    short: a.shortName || a.displayName || '',
    last: a.lastName || (a.displayName || '').split(' ').slice(-1)[0],
    country: (a.flag || {}).alt || '',
    flag: (a.flag || {}).href || '',
    headshot: a.headshot?.href ? headshotUrl(String(x.id)) : '',
    amateur: !!a.amateur,
    sortOrder: typeof x.sortOrder === 'number' ? x.sortOrder : 999,
    position: out ? (state === PlayerState.CUT ? 'CUT' : state === PlayerState.WITHDRAWN ? 'WD' : 'DQ') : (posName && posName !== '-' ? posName : ''),
    toPar: totalToPar(x),
    strokes: typeof x.score?.value === 'number' && x.score.value > 0 ? x.score.value : null,
    thru: out ? 0 : thru,
    today: out || !cur || (thru === 0 && state === PlayerState.NOT_STARTED) ? null : cur.toPar,
    teeTime: st.teeTime || cur?.teeTime || null,
    startHole: st.startHole || cur?.startHole || 1,
    state,
    playoff: !!st.playoff,
    // ESPN: negative = places gained.
    movement: typeof x.movement === 'number' ? -x.movement : 0,
    earnings: typeof x.earnings === 'number' ? x.earnings : 0,
    rounds,
    playoffHoles: h?.playoff || [],
  };
};

const mapCourse = (lb: any): Course | null => {
  const courses: any[] = lb.courses || [];
  const c = courses.find(x => x.host) || courses[0];
  if (!c) return null;
  const addr = c.address || {};
  return {
    name: c.name || '',
    location: [addr.city, addr.state, addr.country].filter(Boolean).join(', '),
    par: c.shotsToPar || 72,
    yards: c.totalYards || 0,
    holes: (c.holes || []).map((h: any) => ({ n: h.number, par: h.shotsToPar, yards: h.totalYards || 0 })),
  };
};

/** Team match play: competitions[0] is a list (the overall score), not a field. */
const isCup = (lb: any): boolean => Array.isArray(lb?.competitions?.[0]);

const mapCupPlayer = (a: any): CupPlayer => ({
  id: String(a.id),
  name: a.displayName || '',
  last: a.lastName || (a.displayName || '').split(' ').slice(-1)[0],
  country: a.flag?.alt || '',
  flag: a.flag?.href || '',
  headshot: a.headshot?.href ? headshotUrl(String(a.id)) : '',
});

/**
 * ESPN's match-play leaderboard (checked 2026-11-11 with the 2025 Ryder Cup
 * and the 2026 Presidents Cup, both finished): `competitions[0][0]` is the
 * overall score; `competitions[1..]` are sessions, each a list of matches
 * (`description` "Friday Morning Foursomes", `type.text` foursome / fourball /
 * singles). A match has two competitors with `team`, `roster[].athlete` for
 * pairs or `athlete` for singles, `status.teeTime` / `thru`, `score`
 * (`displayValue` "3 & 2" / "1 Up" / "Halved" on the winning side, `winner`,
 * `draw`), and `linescores[0].linescores[]` per hole: value 1 = won the
 * hole, 0 with `draw` = halved. ESPN's home/away flips from match to match.
 */
const mapCup = (lb: any): Cup | null => {
  const sessionsRaw: any[][] = (lb.competitions || []).slice(1).filter((s: any) => Array.isArray(s) && s.length);
  const first = sessionsRaw[0]?.[0]?.competitors;
  if (!first || first.length !== 2) return null;
  // Team order: as in the first match (the mockup's order).
  const teams = first.map((x: any) => {
    const t = x.team || {};
    const logo = (t.logos || []).find((l: any) => !(l.rel || []).includes('dark'))?.href || t.logo || '';
    return { abbr: t.abbreviation || '', name: teamName(t.abbreviation || '', t.displayName || ''), logo };
  }) as Cup['teams'];
  const sessions: CupSession[] = sessionsRaw.map(sess => ({
    name: sess[0].description || '',
    format: sess[0].type?.text || '',
    start: sess[0].date || '',
    matches: sess.map((m: any): CupMatch | null => {
      const cs: any[] = m.competitors || [];
      if (cs.length !== 2) return null;
      const ordered = [...cs].sort((x, y) => (x.team?.abbreviation === teams[0].abbr ? 0 : 1) - (y.team?.abbreviation === teams[0].abbr ? 0 : 1));
      const sides = ordered.map((x): CupSide => ({
        team: x.team?.abbreviation || '',
        players: x.roster ? x.roster.map((r: any) => mapCupPlayer(r.athlete || {})) : [mapCupPlayer(x.athlete || {})],
      })) as [CupSide, CupSide];
      const state: CupMatch['state'] = m.status?.type?.state || ordered[0].status?.type?.state || 'pre';
      const per = (x: any): any[] => x.linescores?.[0]?.linescores || [];
      const thru = Math.max(0, ...ordered.map(x => (typeof x.status?.thru === 'number' ? x.status.thru : 0)));
      const ha = per(ordered[0]), hb = per(ordered[1]);
      // Before a match starts ESPN may list holes with no results; take only the holes played.
      const n = state === 'pre' ? 0 : state === 'in' ? Math.min(thru, ha.length, hb.length) : Math.min(ha.length, hb.length);
      let holes = '';
      for (let i = 0; i < n; i++) holes += ha[i]?.value > 0 ? 'a' : hb[i]?.value > 0 ? 'b' : '=';
      const winSide = ordered.find(x => x.score?.winner);
      const halved = state === 'post' && !winSide && ordered.every(x => x.score?.draw || x.score?.displayValue === 'Halved');
      return {
        id: String(m.id),
        teeTime: ordered[0].status?.teeTime || m.date || null,
        state,
        sides,
        holes,
        result: state === 'post' ? (winSide?.score?.displayValue || '') : '',
        winner: state === 'post' && winSide ? winSide.team?.abbreviation || null : null,
        halved,
        notPlayed: halved && holes.length <= 1,
      };
    }).filter((m): m is CupMatch => m !== null),
  }));
  const name = lb.tournament?.displayName || lb.name || '';
  const year = new Date(lb.date || Date.now()).getUTCFullYear();
  const counted = sessions.reduce((k, s) => k + s.matches.length, 0);
  return {
    teams,
    sessions,
    total: Math.max(counted, CUP_POINTS[name] || 0),
    holder: name === 'Ryder Cup' ? RYDER_HOLDER[year] || null : null,
  };
};

/** "EUR 15–13" from a finished cup's overall score; '' if ESPN names no winner (a tie). */
const cupWinner = (overall: any): string => {
  const teams: any[] = overall?.competitors || [];
  const w = teams.find(x => x.score?.winner), l = teams.find(x => x !== w);
  return w ? `${w.team?.abbreviation} ${w.score?.displayValue}–${l?.score?.displayValue ?? ''}` : '';
};

const mapTournament = (lb: any, sbEvent: any): Tournament => {
  const cupEvent = isCup(lb);
  // A match-play event's overall status is on its first entry.
  const comp = (cupEvent ? lb.competitions[0][0] : lb.competitions?.[0]) || {};
  const t = lb.tournament || {};
  const status = comp.status || lb.status || {};
  const round = status.period || 1;
  const holes = holesByPlayer(sbEvent);
  const players: Player[] = cupEvent ? [] : (comp.competitors || []).map((x: any) => mapPlayer(x, holes, round));
  players.sort((a, b) => a.sortOrder - b.sortOrder);
  const cutMade = players.some(p => p.state === PlayerState.CUT) || round > (t.cutRound || 2) || (status.type?.state === 'post');
  const leaders: StatLeader[] = (cupEvent ? [] : comp.leaders || [])
    .filter((L: any) => L.leaders?.length)
    .map((L: any) => ({ stat: L.displayName, name: L.leaders[0].athlete?.displayName || '', value: L.leaders[0].displayValue || '' }));
  return {
    id: String(lb.id),
    name: lb.name || '',
    start: lb.date || '',
    end: lb.endDate || '',
    purse: lb.displayPurse || '',
    state: status.type?.state || lb.status?.type?.state || 'pre',
    detail: status.type?.detail || status.type?.description || '',
    round,
    rounds: t.numberOfRounds || 4,
    cutRound: t.cutRound || 2,
    cutScore: cutMade && typeof t.cutScore === 'number' ? t.cutScore : null,
    cutCount: cutMade && typeof t.cutCount === 'number' ? t.cutCount : null,
    defending: lb.defendingChampion?.athlete?.displayName || '',
    winner: (lb.status?.type?.state === 'post' && (cupEvent ? cupWinner(comp) : lb.winner?.displayName)) || '',
    tv: (comp.broadcasts || []).map((b: any) => b.media?.name).filter(Boolean),
    course: mapCourse(lb),
    leaders,
    players,
    cup: cupEvent ? mapCup(lb) : null,
  };
};

const mapCalendar = (sb: any): ScheduleEntry[] => (sb.leagues?.[0]?.calendar || []).map((c: any) => ({
  id: String(c.id), name: c.label || '', start: c.startDate || '', end: c.endDate || '',
}));

/** How many events the schedule panel lists each way: coming up, and recent winners. */
export const SCHEDULE_SPAN = 3;

// Another season's calendar (`?dates=<year>`, about 80 KB), kept so the
// regular refresh doesn't ask for it every time. A failure isn't kept: the
// next refresh tries again, and the board is shown without it.
const SEASON_KEEP_MS = 6 * 60 * 60_000;
const seasons = new Map<number, { at: number; entries: ScheduleEntry[] }>();
const fetchSeason = async (year: number): Promise<ScheduleEntry[]> => {
  const kept = seasons.get(year);
  if (kept && Date.now() - kept.at < SEASON_KEEP_MS) return kept.entries;
  try {
    const sb = await get(`${SCOREBOARD_URL}?dates=${year}`);
    // A season ESPN doesn't have yet could be answered with another one.
    const entries = sb.leagues?.[0]?.season?.year === year ? mapCalendar(sb) : [];
    seasons.set(year, { at: Date.now(), entries });
    return entries;
  } catch (error) {
    console.error(`Error fetching the ${year} schedule:`, error);
    return kept?.entries ?? [];
  }
};

/**
 * ESPN's calendar holds one season, and stays on the finished one for weeks
 * after its last event. Near either end, the season next to it fills in
 * "Coming up" and "Recent winners". An event that isn't in the calendar is
 * taken to be from last season (a recent winner opened early in the year).
 */
const fetchNeighbors = async (sb: any, schedule: ScheduleEntry[], id: string) => {
  const year = Number(sb.leagues?.[0]?.season?.year);
  if (!year) return { lastSeason: [], nextSeason: [] };
  const i = schedule.findIndex(s => s.id === id);
  const [lastSeason, nextSeason] = await Promise.all([
    i < SCHEDULE_SPAN ? fetchSeason(year - 1) : [],
    i >= 0 && schedule.length - 1 - i < SCHEDULE_SPAN ? fetchSeason(year + 1) : [],
  ]);
  return { lastSeason, nextSeason };
};

/**
 * One event's full board: the scoreboard (hole by hole, calendar) and the
 * leaderboard (everything else). With no `eventId`, ESPN's current event;
 * when ESPN lists more than one this week, the one with the bigger field.
 * @returns null if either fetch failed, so a background poll can keep
 * what's on screen.
 */
export const fetchBoard = async (eventId?: string): Promise<Board | null> => {
  try {
    const sb = await get(eventId ? `${SCOREBOARD_URL}?event=${eventId}` : SCOREBOARD_URL);
    let events: any[] = sb.events || [];
    if (!events.length && !eventId) return null;
    // The bigger field is this week's main event; a team event (its competitors are teams) comes first.
    const size = (e: any) => (e.competitions?.[0]?.competitors?.[0]?.type === 'team' ? 10_000 : e.competitions?.[0]?.competitors?.length || 0);
    let sbEvent = eventId ? events.find(e => String(e.id) === eventId) : [...events].sort((a, b) => size(b) - size(a))[0];
    const schedule = mapCalendar(sb);
    const neighbors = fetchNeighbors(sb, schedule, eventId ?? String(sbEvent.id)); // never rejects
    let lbData: any = null;
    if (eventId && !sbEvent) {
      // A finished event: look up its scoreboard by start day instead.
      lbData = await get(`${LEADERBOARD_URL}&event=${eventId}`);
      const day = String(lbData.events?.[0]?.date || '').slice(0, 10).replace(/-/g, '');
      if (/^\d{8}$/.test(day)) {
        const old = await get(`${SCOREBOARD_URL}?dates=${day}`);
        const found = (old.events || []).find((e: any) => String(e.id) === eventId);
        if (found) { sbEvent = found; events = old.events; }
      }
      // Not found by date either: the leaderboard alone, with no hole-by-hole scores.
      if (!sbEvent) { sbEvent = { id: eventId }; events = [sbEvent]; }
    }
    if (!lbData) lbData = await get(`${LEADERBOARD_URL}&event=${sbEvent.id}`);
    const lb = lbData.events?.[0];
    if (!lb) return null;
    return {
      tournament: mapTournament(lb, sbEvent),
      others: events.filter(e => e !== sbEvent).map(e => ({ id: String(e.id), name: e.name || e.shortName || '' })),
      schedule,
      ...await neighbors,
    };
  } catch (error) {
    console.error('Error fetching leaderboard:', error);
    return null;
  }
};

/** Winners of past events, for the schedule panel. Failed lookups are skipped. */
export const fetchPastWinners = async (entries: ScheduleEntry[]): Promise<PastWinner[]> => {
  const results = await Promise.all(entries.map(async (e): Promise<PastWinner | null> => {
    try {
      const lb = (await get(`${LEADERBOARD_URL}&event=${e.id}`)).events?.[0];
      if (isCup(lb)) {
        const winner = cupWinner(lb.competitions[0][0]);
        return winner ? { ...e, winner, toPar: null } : null;
      }
      const comps: any[] = lb?.competitions?.[0]?.competitors || [];
      if (!comps.length) return null;
      const top = comps.reduce((a, b) => ((a.sortOrder ?? 999) <= (b.sortOrder ?? 999) ? a : b));
      return { ...e, winner: lb.winner?.displayName || top.athlete?.displayName || '', toPar: totalToPar(top) };
    } catch (error) {
      console.error(`Error fetching winner of ${e.name}:`, error);
      return null;
    }
  }));
  return results.filter((r): r is PastWinner => r !== null);
};
