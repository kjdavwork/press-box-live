
import {
  Division, ScheduleEntry, StandingRow, TeamSchedule, Game, GameStatus, Team, PlayerStats, GameOdds, ScoringPlay } from '../types';

// Through this app's own nginx (`espn/...` -> https://site.api.espn.com/...; Vite
// does the same in `npm run dev`), relative to the page so it also works under
// Press Box Live's /nfl/. Until V33 (2026-11-11) this called ESPN directly.
const BASE_URL = 'espn/apis/site/v2/sports/football/nfl';

// Standard moneyline -> implied probability conversion (before removing vig).
const moneylineToImpliedProbability = (moneyline: number): number =>
  moneyline < 0 ? -moneyline / (-moneyline + 100) : 100 / (moneyline + 100);

// ESPN's own `videos` field was tried as a per-play video source (matching
// scoring plays to clips by keyword overlap) but dropped (V20) — confirmed
// over the full 2026 preseason that ESPN produces essentially no video clips
// for preseason games, so the feature was permanently degrading to plain
// text. Replaced with a link to NFL.com's game highlights page instead (see
// buildNflComGameUrl in GameDetail.tsx) — same link for every scoring play
// in a game rather than a per-play match, since NFL.com's highlight clips
// have no stable per-clip URL to link to individually.
const extractScoringPlays = (data: any): ScoringPlay[] => {
  const rawPlays = data.scoringPlays || [];

  // ESPN returns scoringPlays oldest-first; show most recent scores first.
  return [...rawPlays].reverse().map((p: any): ScoringPlay => ({
    id: p.id,
    teamId: p.team?.id || '',
    teamAbbreviation: p.team?.abbreviation || '',
    scoringTypeDisplay: p.scoringType?.displayName || p.type?.text || 'Score',
    text: (p.text || '').trim(),
    quarter: p.period?.number || 0,
    clockDisplay: p.clock?.displayValue || '',
    awayScore: p.awayScore ?? 0,
    homeScore: p.homeScore ?? 0,
  }));
};

// ESPN's site.api.espn.com scoreboard endpoint stopped accepting the
// dash-range `dates=START-END` format (confirmed 2026-09-18: 400/403 for any
// multi-day range, even 2 days, while a single bare `dates=YYYYMMDD` still
// works). A sibling project (nhl-predictor) hit the identical break the same
// day and fixed it the same way: loop one single-date request per day and
// merge, instead of one range request.
const parseYyyymmdd = (s: string): Date =>
  new Date(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)));

const formatYyyymmdd = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}${m}${d}`;
};

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Fetches NFL scoreboard data for a single bare date (YYYYMMDD), or the
 * current/default scoreboard when no date is given.
 */
const fetchScoreboardForSingleDate = async (date?: string): Promise<Game[]> => {
  const url = date ? `${BASE_URL}/scoreboard?dates=${date}` : `${BASE_URL}/scoreboard`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('Network response was not ok');
  const data = await response.json();

  if (!data.events) return [];

  return data.events.map((event: any) => {
      const competition = event.competitions?.[0];
      if (!competition || !competition.competitors) return null;

      const homeCompetitor = competition.competitors.find((c: any) => c.homeAway === 'home' || c.role === 'home');
      const awayCompetitor = competition.competitors.find((c: any) => c.homeAway === 'away' || c.role === 'away');
      
      if (!homeCompetitor || !awayCompetitor || !homeCompetitor.team || !awayCompetitor.team) return null;

      const situation = competition.situation;
      const statusType = event.status?.type?.name;
      
      let status = GameStatus.SCHEDULED;
      if (statusType === 'STATUS_IN_PROGRESS') status = GameStatus.LIVE;
      if (statusType === 'STATUS_HALFTIME') status = GameStatus.HALFTIME;
      if (statusType === 'STATUS_FINAL') status = GameStatus.FINAL;

      // ESPN's /scoreboard puts live per-team timeout counts on `situation`,
      // alongside down/distance/possessionText — confirmed live 2026-08-15
      // against 3 simultaneous preseason games (situation.homeTimeouts /
      // situation.awayTimeouts, decrementing as timeouts were actually used)
      // — not a flat `timeouts` field on the competitor (that field doesn't
      // exist). Falls back to 3 when there's no situation yet (scheduled/final).
      const readTeamTimeouts = (side: 'home' | 'away'): number => {
        const value = situation?.[`${side}Timeouts`];
        return typeof value === 'number' ? value : 3;
      };

      const mapTeam = (comp: any): Team => ({
        id: comp.team.id || '0',
        name: comp.team.displayName || 'Unknown Team',
        nickname: comp.team.name || comp.team.abbreviation || '',
        abbreviation: comp.team.abbreviation || 'N/A',
        score: parseInt(comp.score) || 0,
        timeoutsLeft: readTeamTimeouts(comp.homeAway === 'home' || comp.role === 'home' ? 'home' : 'away'),
        turnovers: 0,
        possession: situation?.possession === comp.team.id,
        color: `#${comp.team.color || '334155'}`,
        alternateColor: `#${comp.team.alternateColor || '64748b'}`,
        logo: comp.team.logo || '',
        players: [],
        shortName: comp.team.shortDisplayName || comp.team.name || '',
        record: (comp.records || []).find((r: any) => r.type === 'total')?.summary || '',
      });

      return {
        id: event.id,
        homeTeam: mapTeam(homeCompetitor),
        awayTeam: mapTeam(awayCompetitor),
        status,
        startTime: event.date,
        quarter: event.status.period || 0,
        clock: event.status.displayClock || '0:00',
        down: situation?.down || 0,
        distance: situation?.distance || 0,
        yardLine: situation?.possessionText || '',
        lastPlay: competition.headlines?.[0]?.description || situation?.lastPlay?.text || 'Scheduled',
        seasonYear: event.season?.year ?? null,
        seasonType: event.season?.type ?? null,
        week: event.week?.number ?? null,
        tv: (competition.broadcasts || []).flatMap((b: any) => b.names || []),
        venue: competition.venue?.fullName || '',
      };
    }).filter((g: any): g is Game => g !== null);
};

/**
 * Fetches NFL scoreboard data.
 * @param dateRange Optional date or date range in YYYYMMDD or YYYYMMDD-YYYYMMDD format.
 * @returns the games, or `null` if the fetch failed — distinct from `[]`
 * (ESPN answered, no games) so a caller can keep what it already has on
 * screen instead of blanking the board over one failed poll.
 */
export const fetchNflScoreboard = async (dateRange?: string): Promise<Game[] | null> => {
  try {
    if (!dateRange || !dateRange.includes('-')) {
      return await fetchScoreboardForSingleDate(dateRange);
    }

    // Weekly view: ESPN no longer accepts a dash-range in one request, so
    // issue one request per day in the range and merge the results.
    const [startStr, endStr] = dateRange.split('-');
    const start = parseYyyymmdd(startStr);
    const end = parseYyyymmdd(endStr);

    const gamesById = new Map<string, Game>();
    for (let day = new Date(start); day <= end; day.setDate(day.getDate() + 1)) {
      const dayGames = await fetchScoreboardForSingleDate(formatYyyymmdd(day));
      for (const game of dayGames) {
        gamesById.set(game.id, game);
      }
      if (day < end) await sleep(150);
    }

    return Array.from(gamesById.values());
  } catch (error) {
    console.error('Error fetching NFL scoreboard:', error);
    return null;
  }
};

export const fetchSingleGame = async (gameId: string): Promise<Game | null> => {
  try {
    const response = await fetch(`${BASE_URL}/summary?event=${gameId}`);
    if (!response.ok) throw new Error('Network response was not ok');
    const data = await response.json();
    
    if (!data.header || !data.header.competitions) return null;
    
    const competition = data.header.competitions[0];
    const event = data.header;
    
    const homeCompetitor = competition.competitors.find((c: any) => c.homeAway === 'home');
    const awayCompetitor = competition.competitors.find((c: any) => c.homeAway === 'away');

    if (!homeCompetitor || !awayCompetitor) return null;

    const status = competition.status || event.status;
    const statusType = status?.type?.name;

    let gameStatus = GameStatus.SCHEDULED;
    if (statusType === 'STATUS_IN_PROGRESS') gameStatus = GameStatus.LIVE;
    if (statusType === 'STATUS_HALFTIME') gameStatus = GameStatus.HALFTIME;
    if (statusType === 'STATUS_FINAL') gameStatus = GameStatus.FINAL;

    // Unlike the /scoreboard endpoint, /summary does not put live play state
    // on competition.situation (it's always undefined there). The current
    // down/distance/last-play text instead lives on the most recent play of
    // the current drive, with drives.previous as a fallback for the brief
    // window between the previous drive ending and the next play loading.
    const currentDrivePlays = data.drives?.current?.plays;
    const previousDrives = data.drives?.previous;
    const lastPreviousDrivePlays = previousDrives?.[previousDrives.length - 1]?.plays;
    const latestPlay = (currentDrivePlays && currentDrivePlays[currentDrivePlays.length - 1])
      || (lastPreviousDrivePlays && lastPreviousDrivePlays[lastPreviousDrivePlays.length - 1]);
    const playState = latestPlay?.end;

    // Unlike /scoreboard, /summary has no `situation` object at all (no
    // top-level key, confirmed against a real response) and its competitor
    // objects carry no timeout field either — so there's no live timeout
    // data available from this endpoint. `timeoutsLeft` here is always the
    // static fallback; `GameDetail.tsx` overlays the real value from the
    // `/scoreboard`-sourced `game` prop (kept fresh by App.tsx's 60s poll)
    // on top of whatever this returns. See BACKLOG.md.
    const mapTeam = (comp: any): Team => {
      return {
        id: comp.team.id || '0',
        name: comp.team.displayName || 'Unknown Team',
        nickname: comp.team.name || comp.team.abbreviation || '',
        abbreviation: comp.team.abbreviation || 'N/A',
        score: parseInt(comp.score) || 0,
        timeoutsLeft: 3,
        turnovers: 0,
        possession: comp.possession === true,
        color: `#${comp.team.color || '334155'}`,
        alternateColor: `#${comp.team.alternateColor || '64748b'}`,
        logo: comp.team.logos?.[0]?.href || comp.team.logo || '',
        players: []
      };
    };

    return {
      id: event.id,
      homeTeam: mapTeam(homeCompetitor),
      awayTeam: mapTeam(awayCompetitor),
      status: gameStatus,
      startTime: event.date || competition.date,
      quarter: status?.period || 0,
      clock: status?.displayClock || '0:00',
      down: playState?.down || 0,
      distance: playState?.distance || 0,
      yardLine: playState?.possessionText || '',
      lastPlay: latestPlay?.text || competition.notes?.[0]?.headline || 'No play data yet',
      // /summary's `week` is a plain number, unlike /scoreboard's `week.number`.
      seasonYear: event.season?.year ?? null,
      seasonType: event.season?.type ?? null,
      week: (typeof event.week === 'number' ? event.week : event.week?.number) ?? null,
    };
  } catch (error) {
    console.error('Error fetching single game:', error);
    return null;
  }
};

/**
 * Fetches the real sportsbook line (spread, moneyline, over/under) ESPN has
 * on file for a game, if one has been posted yet. Returns null if no line
 * is available (e.g. very early preseason scheduling).
 */
export const fetchGameOdds = async (gameId: string): Promise<GameOdds | null> => {
  try {
    const response = await fetch(`${BASE_URL}/summary?event=${gameId}`);
    if (!response.ok) throw new Error('Network response was not ok');
    const data = await response.json();

    const entry = data.pickcenter?.[0];
    const homeOdds = entry?.homeTeamOdds;
    const awayOdds = entry?.awayTeamOdds;
    if (!entry || !homeOdds || !awayOdds || homeOdds.moneyLine == null || awayOdds.moneyLine == null) {
      return null;
    }

    const homeImplied = moneylineToImpliedProbability(homeOdds.moneyLine);
    const awayImplied = moneylineToImpliedProbability(awayOdds.moneyLine);
    const total = homeImplied + awayImplied;
    const homeWinProbability = Math.round((homeImplied / total) * 100);

    return {
      provider: entry.provider?.name || 'Sportsbook',
      spread: Math.abs(entry.spread ?? 0),
      favoriteTeamId: homeOdds.favorite ? homeOdds.teamId : awayOdds.teamId,
      overUnder: entry.overUnder ?? 0,
      homeMoneyline: homeOdds.moneyLine,
      awayMoneyline: awayOdds.moneyLine,
      homeWinProbability,
      awayWinProbability: 100 - homeWinProbability,
    };
  } catch (error) {
    console.error('Error fetching game odds:', error);
    return null;
  }
};

export const fetchGameSummary = async (gameId: string): Promise<{ homePlayers: PlayerStats[], awayPlayers: PlayerStats[], turnovers: { home: number, away: number }, scoringPlays: ScoringPlay[] }> => {
  try {
    const response = await fetch(`${BASE_URL}/summary?event=${gameId}`);
    if (!response.ok) throw new Error('Network response was not ok');
    const data = await response.json();

    const scoringPlays = extractScoringPlays(data);

    if (!data.boxscore || !data.boxscore.players || !data.boxscore.teams) {
        return { homePlayers: [], awayPlayers: [], turnovers: { home: 0, away: 0 }, scoringPlays };
    }

    const boxscore = data.boxscore;
    const homeTeamInfo = boxscore.teams.find((t: any) => t.homeAway === 'home');
    const homeTeamId = homeTeamInfo?.team?.id;
    
    const extractStats = (teamIdx: number) => {
      const teamStats: PlayerStats[] = [];
      const statsBlock = boxscore.players[teamIdx];
      if (!statsBlock || !statsBlock.statistics) return teamStats;

      statsBlock.statistics.forEach((statCategory: any) => {
        const categoryName = statCategory.name;
        const athletes = statCategory.athletes;
        if (!athletes) return;

        athletes.forEach((athleteData: any) => {
          const athlete = athleteData.athlete;
          if (!athlete) return;

          let player = teamStats.find(p => p.id === athlete.id);
          
          if (!player) {
            player = {
              id: athlete.id,
              name: athlete.displayName,
              position: athlete.position?.abbreviation || '',
            };
            teamStats.push(player);
          }

          if (categoryName === 'passing' && athleteData.stats) {
            player.completionsAttempts = athleteData.stats[0] || '0/0';
            player.passingYards = parseInt(athleteData.stats[1]) || 0;
            player.passingTDs = parseInt(athleteData.stats[3]) || 0;
            player.interceptions = parseInt(athleteData.stats[4]) || 0;
          } else if (categoryName === 'rushing' && athleteData.stats) {
            player.rushingAttempts = parseInt(athleteData.stats[0]) || 0;
            player.rushingYards = parseInt(athleteData.stats[1]) || 0;
            player.rushingTDs = parseInt(athleteData.stats[3]) || 0;
          } else if (categoryName === 'receiving' && athleteData.stats) {
            player.receptions = parseInt(athleteData.stats[0]) || 0;
            player.receivingYards = parseInt(athleteData.stats[1]) || 0;
            player.receivingTDs = parseInt(athleteData.stats[3]) || 0;
          } else if (categoryName === 'defensive' && athleteData.stats) {
            player.totalTackles = parseInt(athleteData.stats[0]) || 0;
            player.soloTackles = parseInt(athleteData.stats[1]) || 0;
            player.sacks = parseFloat(athleteData.stats[2]) || 0;
            player.tfl = parseInt(athleteData.stats[3]) || 0;
            player.pd = parseInt(athleteData.stats[4]) || 0;
            player.qbHits = parseInt(athleteData.stats[5]) || 0;
          } else if (categoryName === 'interceptions' && athleteData.stats) {
            player.defensiveInterceptions = parseInt(athleteData.stats[0]) || 0;
            player.defensiveTDs = (player.defensiveTDs || 0) + (parseInt(athleteData.stats[2]) || 0);
          } else if (categoryName === 'fumbles' && athleteData.stats) {
            player.forcedFumbles = parseInt(athleteData.stats[0]) || 0;
            player.fumblesRecovered = parseInt(athleteData.stats[1]) || 0;
            player.defensiveTDs = (player.defensiveTDs || 0) + (parseInt(athleteData.stats[2]) || 0);
          }
        });
      });
      return teamStats;
    };

    const team0Id = boxscore.players[0]?.team?.id;
    const team0Stats = extractStats(0);
    const team1Stats = extractStats(1);

    const homePlayers = team0Id === homeTeamId ? team0Stats : team1Stats;
    const awayPlayers = team0Id === homeTeamId ? team1Stats : team0Stats;

    const getTurnovers = (teamHomeAway: string) => {
       const teamStats = boxscore.teams.find((t: any) => t.homeAway === teamHomeAway);
       const turnoversStat = teamStats?.statistics?.find((s: any) => s.name === 'turnovers');
       return parseInt(turnoversStat?.displayValue) || 0;
    };

    return {
      homePlayers,
      awayPlayers,
      turnovers: {
        home: getTurnovers('home'),
        away: getTurnovers('away')
      },
      scoringPlays
    };
  } catch (error) {
    console.error('Error fetching game summary:', error);
    return { homePlayers: [], awayPlayers: [], turnovers: { home: 0, away: 0 }, scoringPlays: [] };
  }
};

// ---- My Team (V34, 2026-11-11) ----
// Standings: `apis/v2` (not `apis/site/v2`) with level=3 gives AFC/NFC →
// divisions → teams (checked 2026-11-11). A team's schedule carries its
// record and standing ("6-2", "2nd in AFC West").
const STANDINGS_URL = 'espn/apis/v2/sports/football/nfl/standings?level=3';

const statOf = (e: any) => {
  const out: Record<string, any> = {};
  for (const s of e?.stats || []) out[s.type || s.name] = s;
  return out;
};

export const fetchStandings = async (): Promise<Division[] | null> => {
  try {
    const response = await fetch(STANDINGS_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const d = await response.json();
    const out: Division[] = [];
    for (const conf of d.children || []) {
      const conference: 'AFC' | 'NFC' = /American/.test(conf.name) ? 'AFC' : 'NFC';
      for (const dv of conf.children || []) {
        const name = String(dv.name || '').replace(/^.*?(AFC|NFC)/, '$1');
        const rows: StandingRow[] = (dv.standings?.entries || []).map((e: any): StandingRow => {
          const st = statOf(e), v = (k: string) => st[k]?.displayValue ?? '';
          const t = e.team || {};
          const ties = Number(st.ties?.value || 0);
          return {
            teamId: String(t.id), abbreviation: t.abbreviation || '', name: t.displayName || '',
            logo: (t.logos || [])[0]?.href || '', color: t.color || '334155',
            record: `${v('wins')}-${v('losses')}${ties ? `-${ties}` : ''}`, pct: Number(st.winpercent?.value || 0),
            streak: v('streak'), home: v('home'), road: v('road'), division: name, divRecord: v('vsdiv') || v('divisionrecord'),
            diff: v('pointdifferential') || v('differential'), pointsFor: v('pointsfor'), pointsAgainst: v('pointsagainst'),
            seed: st.playoffseed?.value ? Number(st.playoffseed.value) : null,
          };
        });
        rows.sort((a, b) => b.pct - a.pct);
        out.push({ name, conference, rows });
      }
    }
    return out.length ? out : null;
  } catch (error) {
    console.error('Error fetching standings:', error);
    return null;
  }
};

/** The team's regular season (ESPN's current season when none is given). */
export const fetchTeamSchedule = async (teamId: string): Promise<TeamSchedule | null> => {
  try {
    const response = await fetch(`${BASE_URL}/teams/${teamId}/schedule`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const d = await response.json();
    const events: ScheduleEntry[] = (d.events || []).map((e: any): ScheduleEntry | null => {
      const c = e.competitions?.[0];
      const me = c?.competitors?.find((x: any) => String(x.team?.id) === teamId);
      const op = c?.competitors?.find((x: any) => String(x.team?.id) !== teamId);
      if (!me || !op) return null;
      const state = c.status?.type?.state === 'in' ? 'in' : c.status?.type?.state === 'post' ? 'post' : 'pre';
      const pts = (x: any) => { const n = Number(x?.score?.value ?? x?.score?.displayValue); return Number.isFinite(n) ? n : null; };
      return {
        id: String(e.id), date: e.date, week: e.week?.text || '', home: me.homeAway === 'home',
        opponent: { id: String(op.team?.id), abbreviation: op.team?.abbreviation || '', name: op.team?.displayName || '', logo: op.team?.logos?.[0]?.href || op.team?.logo || '' },
        state, pointsFor: state === 'pre' ? null : pts(me), pointsAgainst: state === 'pre' ? null : pts(op),
      };
    }).filter(Boolean) as ScheduleEntry[];
    events.sort((a, b) => a.date.localeCompare(b.date));
    return { record: d.team?.recordSummary || '', standing: d.team?.standingSummary || '', color: d.team?.color || '', events };
  } catch (error) {
    console.error('Error fetching team schedule:', error);
    return null;
  }
};
