import {
  Conference, Game, GameDetailData, GameOdds, GameStatus, Leader, PlayerStats, RankEntry, Rankings, Scoreboard,
  ScoringPlay, Situation, StandingRow, Team, TeamStat, WeekEntry, FbsTeam, TeamSchedule, TeamScheduleEntry } from '../types';

// ESPN's public site API — same host and response shapes as the NFL app,
// only the sport slug differs. No auth. Called through this app's own
// server: `/espn/...` is proxied to https://site.api.espn.com/... by nginx
// in production (nginx.conf, short cache) and by Vite in `npm run dev`
// (vite.config.ts), so the browser never depends on ESPN's CORS header.
// Relative to the page (no leading slash): `espn/...` on the app's own port,
// `/<sport>/espn/...` under Press Box Live's front door. Both reach this app's nginx.
const ESPN = 'espn';
const BASE_URL = `${ESPN}/apis/site/v2/sports/football/college-football`;
const STANDINGS_URL = `${ESPN}/apis/v2/sports/football/college-football/standings`;

/** FBS is ESPN group 80 (FCS is 81 — v2). */
export const FBS_GROUP = '80';

// FBS conferences in picker order. Ids are ESPN group ids, the same values
// that appear as `team.conferenceId` on the scoreboard. Listed 2026-11-07
// from sports.core.api.espn.com/.../seasons/2026/types/2/groups/80/children.
export const CONFERENCES: Conference[] = [
  { id: '8', name: 'SEC', short: 'SEC' },
  { id: '5', name: 'Big Ten', short: 'Big Ten' },
  { id: '1', name: 'ACC', short: 'ACC' },
  { id: '4', name: 'Big 12', short: 'Big 12' },
  { id: '9', name: 'Pac-12', short: 'Pac-12' },
  { id: '151', name: 'American', short: 'American' },
  { id: '17', name: 'Mountain West', short: 'MWC' },
  { id: '37', name: 'Sun Belt', short: 'Sun Belt' },
  { id: '12', name: 'Conference USA', short: 'C-USA' },
  { id: '15', name: 'MAC', short: 'MAC' },
  { id: '18', name: 'FBS Independents', short: 'Ind.' },
];
export const conferenceById = (id: string): Conference | undefined => CONFERENCES.find(c => c.id === id);

// `status.type.name` values. Seen 2026-11-07: SCHEDULED, IN_PROGRESS,
// FINAL. The rest are ESPN's usual football names, not yet seen on a CFB
// board — anything unlisted falls back to `status.type.state` in mapStatus.
// Keep fetchScoreboard and the detail view on this one table.
const STATUS_BY_NAME: Record<string, GameStatus> = {
  STATUS_SCHEDULED: GameStatus.SCHEDULED,
  STATUS_IN_PROGRESS: GameStatus.LIVE,
  STATUS_END_PERIOD: GameStatus.LIVE,
  STATUS_HALFTIME: GameStatus.HALFTIME,
  STATUS_FINAL: GameStatus.FINAL,
  STATUS_POSTPONED: GameStatus.OFF,
  STATUS_CANCELED: GameStatus.OFF,
  STATUS_SUSPENDED: GameStatus.OFF,
  STATUS_DELAYED: GameStatus.OFF,
};

const otLabel = (period: number): string => (period === 5 ? 'OT' : `${period - 4}OT`);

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
  if (status === GameStatus.FINAL) statusLabel = period > 4 ? `Final/${otLabel(period)}` : 'Final';
  else if (status === GameStatus.OFF) statusLabel = type.description || 'Not played';
  return { status, statusLabel };
};

export const periodLabel = (period: number): string => (period > 4 ? otLabel(period) : `Q${period}`);

const readRecord = (competitor: any, type: string): string =>
  (competitor.records || []).find((r: any) => r.type === type)?.summary || '';

const mapTeam = (c: any): Team => {
  const t = c.team || {};
  const rank = c.curatedRank?.current;
  return {
    id: t.id || '0',
    abbreviation: t.abbreviation || '',
    location: t.location || t.shortDisplayName || '',
    nickname: t.name || '',
    shortName: t.shortDisplayName || t.location || t.abbreviation || '',
    color: `#${t.color || '5a6476'}`,
    logo: t.logo || (t.id ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${t.id}.png` : ''),
    // ESPN uses 99 for "unranked".
    rank: typeof rank === 'number' && rank >= 1 && rank <= 25 ? rank : null,
    record: readRecord(c, 'total'),
    confRecord: readRecord(c, 'vsconf'),
    conferenceId: t.conferenceId || '',
    score: parseInt(c.score) || 0,
    linescores: (c.linescores || []).map((l: any) => String(l.displayValue ?? l.value ?? '')),
  };
};

const mapSituation = (s: any): Situation | null => {
  if (!s) return null;
  const pct = s.lastPlay?.probability?.homeWinPercentage;
  return {
    downDistance: s.downDistanceText || s.shortDownDistanceText || '',
    possessionTeamId: s.possession || '',
    isRedZone: !!s.isRedZone,
    lastPlay: (s.lastPlay?.text || '').trim(),
    homeWinPct: typeof pct === 'number' ? Math.round(pct * 100) : null,
  };
};

const mapEvent = (event: any): Game | null => {
  const comp = event.competitions?.[0];
  const home = comp?.competitors?.find((c: any) => c.homeAway === 'home');
  const away = comp?.competitors?.find((c: any) => c.homeAway === 'away');
  if (!comp || !home?.team || !away?.team) return null;
  const { status, statusLabel } = mapStatus(event.status);
  const live = status === GameStatus.LIVE || status === GameStatus.HALFTIME;
  const situation = live ? mapSituation(comp.situation) : null;
  const venue = comp.venue || {};
  const leaders: Leader[] = (comp.leaders || [])
    .filter((l: any) => l.leaders?.[0]?.athlete)
    .map((l: any) => ({
      category: l.shortDisplayName || l.abbreviation || '',
      athlete: l.leaders[0].athlete.shortName || l.leaders[0].athlete.displayName || '',
      value: l.leaders[0].displayValue || '',
    }));
  return {
    id: event.id,
    startTime: event.date,
    status,
    statusLabel,
    period: event.status?.period || 0,
    clock: event.status?.displayClock || '',
    conferenceGame: !!comp.conferenceCompetition,
    neutralSite: !!comp.neutralSite,
    venue: venue.fullName || '',
    city: [venue.address?.city, venue.address?.state].filter(Boolean).join(', '),
    broadcasts: (comp.broadcasts || []).flatMap((b: any) => b.names || []),
    note: comp.notes?.[0]?.headline || '',
    home: mapTeam(home),
    away: mapTeam(away),
    situation,
    leaders,
  };
};

const mapWeeks = (league: any): WeekEntry[] => {
  const regular = (league?.calendar || []).find((c: any) => String(c.value) === '2');
  return (regular?.entries || []).map((e: any) => ({
    seasonType: 2,
    week: Number(e.value),
    label: e.label || `Week ${e.value}`,
    start: e.startDate,
    end: e.endDate,
  }));
};

/**
 * One FBS week's games. With no `week`, ESPN picks the current one (its
 * response says which). `limit=300` because a full Saturday is 50–60 FBS
 * games and the default page is smaller.
 * @returns null if the fetch failed — distinct from an empty week, so a
 * background poll can keep what's on screen.
 */
export const fetchScoreboard = async (target?: { season: number; week: number }): Promise<Scoreboard | null> => {
  const params = new URLSearchParams({ groups: FBS_GROUP, limit: '300' });
  if (target) {
    params.set('seasontype', '2');
    params.set('week', String(target.week));
    params.set('dates', String(target.season));
  }
  try {
    const response = await fetch(`${BASE_URL}/scoreboard?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const games = (data.events || []).map(mapEvent).filter((g: Game | null): g is Game => g !== null);
    return {
      games,
      season: data.season?.year ?? target?.season ?? new Date().getFullYear(),
      seasonType: data.season?.type ?? 2,
      week: data.week?.number ?? target?.week ?? 1,
      weeks: mapWeeks(data.leagues?.[0]),
    };
  } catch (error) {
    console.error('Error fetching scoreboard:', error);
    return null;
  }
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

// Column order per category, as ESPN labels them (checked 2026-11-07):
// passing C/ATT YDS AVG TD INT · rushing CAR YDS AVG TD LONG ·
// receiving REC YDS AVG TD LONG · defensive TOT SOLO SACKS TFL PD QB HUR TD ·
// interceptions INT YDS TD. Same as the NFL feed.
const extractPlayers = (block: any): PlayerStats[] => {
  const players: PlayerStats[] = [];
  for (const category of block?.statistics || []) {
    for (const entry of category.athletes || []) {
      const athlete = entry.athlete;
      const s: string[] = entry.stats || [];
      if (!athlete) continue;
      let p = players.find(x => x.id === athlete.id);
      if (!p) {
        p = { id: athlete.id, name: athlete.displayName, position: athlete.position?.abbreviation || '' };
        players.push(p);
      }
      const n = (i: number) => parseFloat(s[i]) || 0;
      switch (category.name) {
        case 'passing':
          p.completionsAttempts = s[0] || '0/0'; p.passingYards = n(1); p.passingTDs = n(3); p.interceptions = n(4); break;
        case 'rushing':
          p.rushingAttempts = n(0); p.rushingYards = n(1); p.rushingTDs = n(3); break;
        case 'receiving':
          p.receptions = n(0); p.receivingYards = n(1); p.receivingTDs = n(3); break;
        case 'defensive':
          p.totalTackles = n(0); p.sacks = n(2); p.tfl = n(3); break;
        case 'interceptions':
          p.defensiveInterceptions = n(0); break;
      }
    }
  }
  return players;
};

// The team-stat rows shown in the detail view, in this order.
const TEAM_STAT_ROWS: { name: string; label: string }[] = [
  { name: 'totalYards', label: 'Total yards' },
  { name: 'netPassingYards', label: 'Passing' },
  { name: 'rushingYards', label: 'Rushing' },
  { name: 'firstDowns', label: 'First downs' },
  { name: 'thirdDownEff', label: '3rd down' },
  { name: 'turnovers', label: 'Turnovers' },
  { name: 'totalPenaltiesYards', label: 'Penalties' },
  { name: 'possessionTime', label: 'Possession' },
];

/** Scoring plays, box score, team stats and odds for one game, from one `summary` request. */
export const fetchGameDetail = async (gameId: string): Promise<GameDetailData | null> => {
  try {
    const response = await fetch(`${BASE_URL}/summary?event=${gameId}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    const scoringPlays: ScoringPlay[] = [...(data.scoringPlays || [])].reverse().map((p: any) => ({
      id: p.id,
      teamId: p.team?.id || '',
      type: p.type?.abbreviation || p.scoringType?.abbreviation || p.type?.text || 'Score',
      text: (p.text || '').trim(),
      quarter: p.period?.number || 0,
      clock: p.clock?.displayValue || '',
      awayScore: p.awayScore ?? 0,
      homeScore: p.homeScore ?? 0,
    }));

    const box = data.boxscore || {};
    const homeId = box.teams?.find((t: any) => t.homeAway === 'home')?.team?.id;
    const blocks: any[] = box.players || [];
    const homeBlock = blocks.find(b => b.team?.id === homeId);
    const awayBlock = blocks.find(b => b.team?.id !== homeId);

    const statOf = (side: 'home' | 'away', name: string): string =>
      box.teams?.find((t: any) => t.homeAway === side)?.statistics?.find((s: any) => s.name === name)?.displayValue ?? '';
    const teamStats: TeamStat[] = (box.teams?.length === 2)
      ? TEAM_STAT_ROWS
          .map(r => ({ label: r.label, away: statOf('away', r.name), home: statOf('home', r.name) }))
          .filter(r => r.away !== '' || r.home !== '')
      : [];

    return {
      scoringPlays,
      homePlayers: extractPlayers(homeBlock),
      awayPlayers: extractPlayers(awayBlock),
      teamStats,
      odds: mapOdds(data),
    };
  } catch (error) {
    console.error('Error fetching game detail:', error);
    return null;
  }
};

const teamName = (team: any): string => team?.location || team?.nickname || team?.name || '';

const mapRanks = (poll: any): RankEntry[] =>
  (poll?.ranks || []).map((r: any) => ({
    rank: r.current,
    previous: r.previous || 0,
    teamId: r.team?.id || '',
    name: teamName(r.team),
    record: r.recordSummary || '',
  }));

// ESPN's core API (a second host, proxied as /espn-core/ like /espn/).
// Ranking type 21 is the Playoff Committee's; `/rankings/21` with no season
// or week is always its most recent release (checked 2026-11-09).
const CORE_URL = `${ESPN}-core/v2/sports/football/leagues/college-football`;
const CFP_RANKING_ID = '21';

type TeamInfo = { name: string; record: string };

/**
 * Names and current records from the site polls' top 25s. The core API's CFP
 * list gives only team ids, and most committee teams are in an AP or Coaches
 * top 25. Not taken from the "others receiving votes" and dropped-out lists:
 * their records are placeholders or stale (2026-11-09: Missouri "0-0",
 * Florida "5-3" a week late) — those teams get a team lookup instead.
 */
const teamsFromSitePolls = (polls: any[]): Map<string, TeamInfo> => {
  const teams = new Map<string, TeamInfo>();
  for (const poll of polls) {
    for (const r of poll.ranks || []) {
      const id = r.team?.id;
      if (id && !teams.has(id)) teams.set(id, { name: teamName(r.team), record: r.recordSummary || '' });
    }
  }
  return teams;
};

/** One team's name and current record, for a committee team no site poll mentions. */
const fetchTeamInfo = async (teamId: string): Promise<TeamInfo | null> => {
  try {
    const response = await fetch(`${BASE_URL}/teams/${teamId}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const team = (await response.json()).team;
    return { name: teamName(team), record: team?.record?.items?.[0]?.summary || '' };
  } catch (error) {
    console.error(`Error fetching team ${teamId}:`, error);
    return null;
  }
};

/**
 * The committee's most recent release, from the core API. The site rankings
 * drop the committee's list from Sunday (when the new AP and Coaches polls
 * come out) until its next release on Tuesday night, while the scoreboard's
 * card ranks (`curatedRank`) keep following it — so without this the panel
 * and the cards disagree for half the week.
 * @returns null if there is no release for `season` yet, or the fetch failed.
 */
const fetchLatestCfp = async (season: number, known: Map<string, TeamInfo>): Promise<{ ranks: RankEntry[]; date: string } | null> => {
  try {
    const response = await fetch(`${CORE_URL}/rankings/${CFP_RANKING_ID}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    // Before the committee's first release of a season this is last season's final list.
    if (data.season?.year !== season || !Array.isArray(data.ranks) || data.ranks.length === 0) return null;
    // Core team refs look like .../seasons/2026/teams/2390?lang=en
    const idOf = (r: any): string => String(r.team?.$ref || '').match(/\/teams\/(\d+)/)?.[1] || '';
    const missing = data.ranks.map(idOf).filter((id: string) => id && !known.has(id));
    const looked = await Promise.all(missing.map(fetchTeamInfo));
    missing.forEach((id: string, i: number) => { if (looked[i]) known.set(id, looked[i]!); });
    const ranks: RankEntry[] = data.ranks.map((r: any) => {
      const id = idOf(r);
      const info = known.get(id);
      return {
        rank: r.current,
        previous: r.previous || 0,
        teamId: id,
        name: info?.name || '',
        // Current record when we have it; else the record as of the release.
        record: info?.record || r.record?.summary || '',
      };
    });
    return { ranks, date: data.date || '' };
  } catch (error) {
    console.error('Error fetching CFP rankings:', error);
    return null;
  }
};

/**
 * Current CFP committee and AP rankings. CFP is the committee's latest
 * release all week (see fetchLatestCfp), and empty until its first release
 * of the season — the panel falls back to AP then.
 */
export const fetchRankings = async (): Promise<Rankings | null> => {
  try {
    const response = await fetch(`${BASE_URL}/rankings`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const polls: any[] = data.rankings || [];
    const ap = mapRanks(polls.find(p => p.name === 'AP Top 25'));
    const sitePoll = polls.find(p => p.name === 'Playoff Committee Rankings');
    if (sitePoll?.ranks?.length) return { cfp: mapRanks(sitePoll), ap, cfpDate: sitePoll.date || null };
    const season = data.latestSeason?.year ?? new Date().getFullYear();
    const latest = await fetchLatestCfp(season, teamsFromSitePolls(polls));
    return { cfp: latest?.ranks ?? [], ap, cfpDate: latest?.date || null };
  } catch (error) {
    console.error('Error fetching rankings:', error);
    return null;
  }
};

/** One conference's standings, in ESPN's seed order. */
export const fetchStandings = async (conferenceId: string, season: number): Promise<StandingRow[] | null> => {
  try {
    const response = await fetch(`${STANDINGS_URL}?group=${conferenceId}&season=${season}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const entries: any[] = data.standings?.entries || [];
    const rows = entries.map(e => {
      const stat = (type: string) => e.stats?.find((s: any) => s.type === type);
      return {
        seed: Number(stat('playoffseed')?.value) || 99,
        row: {
          teamId: e.team?.id || '',
          name: e.team?.location || e.team?.shortDisplayName || e.team?.displayName || '',
          logo: e.team?.logos?.[0]?.href || (e.team?.id ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${e.team.id}.png` : ''),
          confRecord: stat('vsconf')?.displayValue || '',
          overall: stat('total')?.displayValue || '',
          streak: stat('streak')?.displayValue || '',
        } as StandingRow,
      };
    });
    return rows.sort((a, b) => a.seed - b.seed).map(r => r.row);
  } catch (error) {
    console.error('Error fetching standings:', error);
    return null;
  }
};

// ---- My Team (V6, 2026-11-11) ----

/**
 * Every FBS team, by conference, for the team picker: the standings with
 * group=80 (FBS) and level=2 list the 11 conferences and their teams
 * (138 on 2026-11-11). `teams?groups=80` doesn't filter (it returns all 300
 * Division I teams).
 */
export const fetchFbsTeams = async (): Promise<FbsTeam[] | null> => {
  try {
    const response = await fetch(`${STANDINGS_URL}?group=80&level=2`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const out: FbsTeam[] = [];
    for (const conf of data.children || []) {
      const name = conf.abbreviation && conf.abbreviation.length <= 6 ? (conferenceById(String(conf.id))?.short || conf.name) : conf.name;
      for (const e of conf.standings?.entries || []) {
        const stat = (type: string) => e.stats?.find((s: any) => s.type === type)?.displayValue || '';
        const t = e.team || {};
        out.push({
          id: String(t.id), name: t.displayName || '', short: t.location || t.shortDisplayName || t.displayName || '',
          logo: t.logos?.[0]?.href || (t.id ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${t.id}.png` : ''),
          conference: conferenceById(String(conf.id))?.name || name || 'FBS', overall: stat('total'), confRecord: stat('vsconf'), streak: stat('streak'),
        });
      }
    }
    return out.length ? out : null;
  } catch (error) {
    console.error('Error fetching FBS teams:', error);
    return null;
  }
};

/** A team's season (ESPN's current one), with its record and standing ("7-2", "4th in SEC"). */
export const fetchTeamSchedule = async (teamId: string): Promise<TeamSchedule | null> => {
  try {
    const response = await fetch(`${BASE_URL}/teams/${teamId}/schedule`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const d = await response.json();
    const events = (d.events || []).map((e: any): TeamScheduleEntry | null => {
      const c = e.competitions?.[0];
      const me = c?.competitors?.find((x: any) => String(x.team?.id) === teamId);
      const op = c?.competitors?.find((x: any) => String(x.team?.id) !== teamId);
      if (!me || !op) return null;
      const state = c.status?.type?.state === 'in' ? 'in' : c.status?.type?.state === 'post' ? 'post' : 'pre';
      const pts = (x: any) => { const n = Number(x?.score?.value ?? x?.score?.displayValue); return Number.isFinite(n) ? n : null; };
      const rank = Number(op.curatedRank?.current);
      return {
        id: String(e.id), date: e.date, week: e.week?.text || '', home: me.homeAway === 'home',
        opponent: { id: String(op.team?.id), abbreviation: op.team?.abbreviation || '', short: op.team?.location || op.team?.shortDisplayName || '', logo: op.team?.logos?.[0]?.href || '', rank: rank >= 1 && rank <= 25 ? rank : null },
        state, pointsFor: state === 'pre' ? null : pts(me), pointsAgainst: state === 'pre' ? null : pts(op),
      };
    }).filter(Boolean) as TeamScheduleEntry[];
    events.sort((a, b) => a.date.localeCompare(b.date));
    const color = d.team?.color ? `#${String(d.team.color).replace('#', '')}` : '#334155';
    return { record: d.team?.recordSummary || '', standing: d.team?.standingSummary || '', color, events };
  } catch (error) {
    console.error('Error fetching team schedule:', error);
    return null;
  }
};
