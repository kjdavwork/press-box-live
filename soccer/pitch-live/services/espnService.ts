import {
  CommentaryEntry, EventKind, FormGame, LatestEvent, League, Lineup, LineupPlayer, Match, MatchDetail, MatchEvent,
  MatchOdds, MatchStatus, Meeting, Scoreboard, Side, Team, TeamStat,
  LeagueTeam, TableGroup, TableRow, TeamMatch,
} from '../types';

// Every ESPN soccer endpoint has the same shape and differs only by the
// league slug, so adding a league is one line here. The first entry is the
// default. Before adding one, check how ESPN buckets its `dates=` param
// (see utils/date.ts) and what its season looks like.
export const LEAGUES: League[] = [
  { slug: 'usa.1', name: 'MLS' },
  { slug: 'eng.1', name: 'Premier League' },
  { slug: 'esp.1', name: 'LaLiga' },
  { slug: 'ger.1', name: 'Bundesliga' },
  { slug: 'ita.1', name: 'Serie A' },
  { slug: 'fra.1', name: 'Ligue 1' },
  { slug: 'mex.1', name: 'Liga MX' },
  { slug: 'usa.nwsl', name: 'NWSL' },
];

const baseUrl = (leagueSlug: string): string =>
  // Through this app's own nginx (`espn/...` -> https://site.api.espn.com/...; Vite
  // does the same in `npm run dev`), relative to the page so it also works under
  // Press Box Live's /soccer/. Until V8 (2026-11-11) this called ESPN directly.
  `espn/apis/site/v2/sports/soccer/${leagueSlug}`;

// MLS and NWSL run inside one calendar year; the Premier League and Liga MX
// run June to June. ESPN's `season.year` is the starting year for both
// kinds, so the label comes from the season's start and end dates instead.
const mapSeasonLabel = (season: any): string => {
  const start = new Date(season?.startDate);
  // The season ends at midnight Eastern, i.e. a few hours into the next UTC
  // day — step back a day so a Dec 31 end doesn't read as the next year.
  const end = new Date(new Date(season?.endDate).getTime() - 24 * 60 * 60 * 1000);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return season?.year ? String(season.year) : '';
  }
  const startYear = start.getUTCFullYear();
  const endYear = end.getUTCFullYear();
  return endYear > startYear ? `${startYear}–${String(endYear).slice(-2)}` : String(startYear);
};

// Soccer's own `status.type.name` values — not the NFL set. Collected
// 2026-10-04 from ten days of soccer/all/scoreboard (~2,300 events): every
// name below was seen in a real response. Anything not listed (extra-time
// and shootout in-play states, abandoned, delayed — none turned up in the
// sample) falls through to the coarse `status.type.state` in mapStatus.
// STATUS_IN_PROGRESS was added after the 2026-10-10 live captures: ESPN
// swaps it in for the half's own status for a poll or two, about 15 times a
// match, on both the scoreboard and the summary.
const STATUS_BY_NAME: Record<string, { status: MatchStatus; label?: string }> = {
  STATUS_SCHEDULED: { status: MatchStatus.SCHEDULED },
  STATUS_FIRST_HALF: { status: MatchStatus.LIVE },
  STATUS_SECOND_HALF: { status: MatchStatus.LIVE },
  STATUS_IN_PROGRESS: { status: MatchStatus.LIVE },
  STATUS_HALFTIME: { status: MatchStatus.HALFTIME, label: 'Halftime' },
  STATUS_FULL_TIME: { status: MatchStatus.FINAL, label: 'Full time' },
  STATUS_FINAL_AET: { status: MatchStatus.FINAL, label: 'Full time · AET' },
  STATUS_FINAL_PEN: { status: MatchStatus.FINAL, label: 'Full time · Pens' },
  STATUS_POSTPONED: { status: MatchStatus.OFF },
  STATUS_CANCELED: { status: MatchStatus.OFF },
  STATUS_SUSPENDED: { status: MatchStatus.OFF },
  // Seen 2026-10-10 in LaLiga: stopped at 33' and not resumed. Like the
  // three above it is `state: post`, `completed: false`.
  STATUS_ABANDONED: { status: MatchStatus.OFF },
};

const mapStatus = (rawStatus: any): { status: MatchStatus; statusLabel: string } => {
  const type = rawStatus?.type || {};
  // `displayClock` arrives pre-formatted ("20'", "90'+4'") — shown as-is.
  const clock = rawStatus?.displayClock || '';
  const known = STATUS_BY_NAME[type.name];
  if (known) {
    const fallbackLabel = known.status === MatchStatus.LIVE ? clock : type.description || '';
    return { status: known.status, statusLabel: known.label ?? fallbackLabel };
  }
  if (type.state === 'in') {
    return { status: MatchStatus.LIVE, statusLabel: type.shortDetail || type.description || clock };
  }
  if (type.state === 'post') {
    return type.completed
      ? { status: MatchStatus.FINAL, statusLabel: 'Full time' }
      : { status: MatchStatus.OFF, statusLabel: type.description || 'Not played' };
  }
  return { status: MatchStatus.SCHEDULED, statusLabel: '' };
};

// "M. Edwards" -> "Edwards", "L. de la Torre" -> "de la Torre". Single-name
// players ("Evander", "Raul Gustavo") have no initial and pass through.
const surname = (athlete: any): string =>
  (athlete?.shortName || athlete?.displayName || '').replace(/^\S\.\s+/, '');

// Scoreboard `details` are oldest-first and carry goals and cards only (no
// substitutions). `team.id` is the side the goal counts for, so an own goal
// is already listed under the team that benefits.
const buildScorers = (details: any[], teamId: string): string => {
  const byPlayer = new Map<string, string[]>();
  for (const d of details) {
    if (!d.scoringPlay || d.shootout || d.team?.id !== teamId) continue;
    const name = surname(d.athletesInvolved?.[0]) || 'Goal';
    const tag = d.ownGoal ? ' (OG)' : d.penaltyKick ? ' (pen)' : '';
    const goals = byPlayer.get(name) || [];
    goals.push(`${d.clock?.displayValue || ''}${tag}`);
    byPlayer.set(name, goals);
  }
  return Array.from(byPlayer, ([name, goals]) => `${name} ${goals.join(', ')}`).join(' · ');
};

const buildLatestEvent = (details: any[], teams: Team[]): LatestEvent | null => {
  for (let i = details.length - 1; i >= 0; i--) {
    const d = details[i];
    if (d.shootout) continue;
    const kind: EventKind | null = d.scoringPlay ? 'goal' : d.redCard ? 'red' : d.yellowCard ? 'yellow' : null;
    if (!kind) continue;
    return {
      kind,
      clock: d.clock?.displayValue || '',
      player: surname(d.athletesInvolved?.[0]),
      teamAbbreviation: teams.find(t => t.id === d.team?.id)?.abbreviation || '',
    };
  }
  return null;
};

/**
 * Fetches one league's scoreboard for a single bare date (YYYYMMDD). ESPN
 * rejects dash-ranges for soccer, so this is one day per request by design.
 * @returns the scoreboard, or `null` if the fetch failed — distinct from an
 * empty `matches` (ESPN answered, no matches) so a caller can keep what it
 * already has on screen instead of blanking the board over one failed poll.
 */
export const fetchScoreboard = async (leagueSlug: string, date: string): Promise<Scoreboard | null> => {
  try {
    const response = await fetch(`${baseUrl(leagueSlug)}/scoreboard?dates=${date}`);
    if (!response.ok) throw new Error('Network response was not ok');
    const data = await response.json();

    // Present even on a day with no matches.
    const seasonLabel = mapSeasonLabel(data.leagues?.[0]?.season);

    const matches = (data.events || []).map((event: any): Match | null => {
      const competition = event.competitions?.[0];
      if (!competition || !competition.competitors) return null;

      const homeCompetitor = competition.competitors.find((c: any) => c.homeAway === 'home');
      const awayCompetitor = competition.competitors.find((c: any) => c.homeAway === 'away');
      if (!homeCompetitor?.team || !awayCompetitor?.team) return null;

      const details: any[] = competition.details || [];

      const mapTeam = (comp: any): Team => ({
        id: comp.team.id || '0',
        name: comp.team.displayName || 'Unknown Team',
        shortName: comp.team.shortDisplayName || comp.team.displayName || '',
        abbreviation: comp.team.abbreviation || '',
        logo: comp.team.logo || '',
        color: comp.team.color ? `#${String(comp.team.color).replace('#', '')}` : '',
        altColor: comp.team.alternateColor ? `#${String(comp.team.alternateColor).replace('#', '')}` : '',
        score: parseInt(comp.score) || 0,
        redCards: details.filter(d => d.redCard && !d.shootout && d.team?.id === comp.team.id).length,
        shootoutScore: typeof comp.shootoutScore === 'number' ? comp.shootoutScore : null,
        scorers: buildScorers(details, comp.team.id),
      });

      const home = mapTeam(homeCompetitor);
      const away = mapTeam(awayCompetitor);
      const { status, statusLabel } = mapStatus(event.status);
      // A postponed/canceled match never kicked off (no period); a suspended
      // one did and has a real score to show.
      const calledOffBeforeKickoff = status === MatchStatus.OFF && !event.status?.period;

      return {
        id: event.id,
        startTime: event.date,
        venue: competition.venue?.fullName || '',
        city: competition.venue?.address?.city || '',
        tv: [...new Set<string>((competition.broadcasts || []).flatMap((b: any) => b.names || []))],
        status,
        statusLabel,
        hasScore: status !== MatchStatus.SCHEDULED && !calledOffBeforeKickoff,
        home,
        away,
        latestEvent: buildLatestEvent(details, [home, away]),
      };
    }).filter((m: Match | null): m is Match => m !== null);

    return { matches, seasonLabel };
  } catch (error) {
    console.error('Error fetching scoreboard:', error);
    return null;
  }
};

// ESPN rejects dash-range `dates=A-B` for soccer (400), so a multi-day view
// requests each day on its own and joins them. Null only if every day failed;
// a partial result is safe because a background poll never drops a match
// already on the board.
export const fetchScoreboardRange = async (leagueSlug: string, dates: string[]): Promise<Scoreboard | null> => {
  const days = await Promise.all(dates.map(date => fetchScoreboard(leagueSlug, date)));
  const ok = days.filter((d): d is Scoreboard => d !== null);
  if (ok.length === 0) return null;
  const seen = new Set<string>();
  const matches = ok
    .flatMap(d => d.matches)
    .filter(m => !seen.has(m.id) && !!seen.add(m.id))
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  return { matches, seasonLabel: ok.find(d => d.seasonLabel)?.seasonLabel || '' };
};

// Summary `keyEvents` also include kickoff, halftime, delays and the like;
// only goals, cards and substitutions go on the timeline. Goal types seen:
// goal, goal---header, goal---volley, penalty---scored, own-goal — so goals
// are picked by `scoringPlay`, not by listing type strings. Shootout kicks
// are excluded: they are not match goals.
const classifyKeyEvent = (e: any): Pick<MatchEvent, 'kind' | 'variant'> | null => {
  const type: string = e.type?.type || '';
  if (e.shootout) return null;
  if (e.scoringPlay) {
    return { kind: 'goal', variant: type.includes('own-goal') ? 'og' : type.includes('penalty') ? 'pen' : null };
  }
  // Checked before yellow so a second-yellow dismissal counts as a red —
  // only plain `red-card` has been seen; the second-yellow string is a guess.
  if (type.includes('red')) return { kind: 'red', variant: null };
  if (type.includes('yellow-card')) return { kind: 'yellow', variant: null };
  if (type === 'substitution') return { kind: 'sub', variant: null };
  return null;
};

// The eight shown in the detail view, out of the 28 ESPN sends per team.
const STAT_ROWS: { name: string; label: string; unit: string }[] = [
  { name: 'possessionPct', label: 'Possession', unit: '%' },
  { name: 'totalShots', label: 'Shots', unit: '' },
  { name: 'shotsOnTarget', label: 'On target', unit: '' },
  { name: 'wonCorners', label: 'Corners', unit: '' },
  { name: 'foulsCommitted', label: 'Fouls', unit: '' },
  { name: 'offsides', label: 'Offsides', unit: '' },
  { name: 'saves', label: 'Saves', unit: '' },
  { name: 'accuratePasses', label: 'Completed passes', unit: '' },
];

// The second tier, behind the detail view's "more stats" toggle.
const MORE_STAT_ROWS: typeof STAT_ROWS = [
  { name: 'totalTackles', label: 'Tackles', unit: '' },
  { name: 'interceptions', label: 'Interceptions', unit: '' },
  { name: 'totalClearance', label: 'Clearances', unit: '' },
  { name: 'yellowCards', label: 'Yellow cards', unit: '' },
  { name: 'redCards', label: 'Red cards', unit: '' },
];

// American moneyline -> the chance it implies (bookmaker's margin included).
const impliedProbability = (moneyline: number): number =>
  moneyline < 0 ? -moneyline / (-moneyline + 100) : 100 / (moneyline + 100);

// Soccer's market is three-way (home / draw / away), so the NFL app's
// two-way devig doesn't apply: all three implied chances are scaled to sum
// to 1. Returns null unless ESPN has all three prices.
const mapOdds = (pick: any): MatchOdds | null => {
  const home = Number(pick?.homeTeamOdds?.moneyLine);
  const draw = Number(pick?.drawOdds?.moneyLine);
  const away = Number(pick?.awayTeamOdds?.moneyLine);
  if (![home, draw, away].every(n => Number.isFinite(n) && n !== 0)) return null;
  const implied = [home, draw, away].map(impliedProbability);
  const total = implied[0] + implied[1] + implied[2];
  const homeProbability = Math.round((implied[0] / total) * 100);
  const awayProbability = Math.round((implied[2] / total) * 100);
  return {
    provider: pick.provider?.name || '',
    homeMoneyline: home,
    drawMoneyline: draw,
    awayMoneyline: away,
    homeProbability,
    // The remainder, so the three whole percents always sum to 100.
    drawProbability: 100 - homeProbability - awayProbability,
    awayProbability,
    overUnder: typeof pick.overUnder === 'number' ? pick.overUnder : null,
  };
};

// `lastFiveGames` lists each result oldest first, with the score as
// home-away whichever side the team was on.
const mapForm = (entry: any): FormGame[] => {
  const teamId = entry?.team?.id;
  const games: FormGame[] = [];
  for (const g of entry?.events || []) {
    if (!['W', 'D', 'L'].includes(g.gameResult)) continue;
    const isHome = g.homeTeamId === teamId;
    const homeScore = parseInt(g.homeTeamScore) || 0;
    const awayScore = parseInt(g.awayTeamScore) || 0;
    games.push({
      id: g.id,
      date: g.gameDate,
      result: g.gameResult,
      goalsFor: isHome ? homeScore : awayScore,
      goalsAgainst: isHome ? awayScore : homeScore,
      isHome,
      opponent: g.opponent?.abbreviation || g.opponent?.displayName || '',
    });
  }
  return games.reverse();
};

/**
 * Fetches the detail-view data for one match: timeline events, team stats,
 * lineups and commentary, plus the pre-match extras (odds, form, meetings). Returns `null` if the fetch failed, so a live poll
 * can keep showing the last good copy.
 */
export const fetchMatchDetail = async (leagueSlug: string, matchId: string): Promise<MatchDetail | null> => {
  try {
    const response = await fetch(`${baseUrl(leagueSlug)}/summary?event=${matchId}`);
    if (!response.ok) throw new Error('Network response was not ok');
    const data = await response.json();

    const competitors: any[] = data.header?.competitions?.[0]?.competitors || [];
    const homeId = competitors.find((c: any) => c.homeAway === 'home')?.team?.id;

    const events: MatchEvent[] = [];
    // Who went off when, to mark it on the starting lineup.
    const subbedOffAt = new Map<string, string>();
    for (const e of data.keyEvents || []) {
      const classified = classifyKeyEvent(e);
      if (!classified || !e.team?.id) continue;
      const clock = e.clock?.displayValue || '';
      const participants: any[] = e.participants || [];
      if (classified.kind === 'sub' && participants[1]?.athlete?.id) {
        subbedOffAt.set(participants[1].athlete.id, clock);
      }
      const side: Side = e.team.id === homeId ? 'home' : 'away';
      events.push({
        id: e.id,
        ...classified,
        period: e.period?.number || 1,
        clock,
        side,
        players: participants.map((p: any) => p.athlete?.displayName || '').filter(Boolean),
      });
    }
    // ESPN returns keyEvents oldest-first; show the most recent first.
    events.reverse();

    const boxTeams: any[] = data.boxscore?.teams || [];
    const readStat = (side: Side, name: string): string | undefined =>
      boxTeams.find((t: any) => t.homeAway === side)?.statistics?.find((s: any) => s.name === name)?.displayValue;
    const stats: TeamStat[] = [];
    for (const row of STAT_ROWS) {
      const home = readStat('home', row.name);
      const away = readStat('away', row.name);
      if (home != null && away != null) stats.push({ label: row.label, home, away, unit: row.unit });
    }

    const moreStats: TeamStat[] = [];
    // ESPN's own `passPct` is rounded to one decimal of a fraction ("0.8"),
    // so the percentage is worked out from the two pass counts instead.
    const passAccuracy = (side: Side): string | null => {
      const total = parseFloat(readStat(side, 'totalPasses') || '');
      const accurate = parseFloat(readStat(side, 'accuratePasses') || '');
      return total > 0 && accurate >= 0 ? String(Math.round((accurate / total) * 100)) : null;
    };
    const homePassAccuracy = passAccuracy('home');
    const awayPassAccuracy = passAccuracy('away');
    if (homePassAccuracy && awayPassAccuracy) {
      moreStats.push({ label: 'Pass accuracy', home: homePassAccuracy, away: awayPassAccuracy, unit: '%' });
    }
    for (const row of MORE_STAT_ROWS) {
      const home = readStat('home', row.name);
      const away = readStat('away', row.name);
      if (home == null || away == null) continue;
      // No sendings-off is the normal case; the row only earns its place when there was one.
      if (row.name === 'redCards' && home === '0' && away === '0') continue;
      moreStats.push({ label: row.label, home, away, unit: row.unit });
    }

    // Each roster entry carries the player's own `plays` (goals, cards and
    // the substitution that brought them on or took them off).
    const mapPlayer = (p: any): LineupPlayer => {
      const plays: any[] = p.plays || [];
      const substitutionClock = plays.find((play: any) => play.substitution)?.clock?.displayValue || '';
      const marks: LineupPlayer['marks'] = [];
      for (const play of plays) {
        if (play.scoringPlay && play.didScore && !play.ownGoal) marks.push('goal');
        else if (play.redCard) marks.push('red');
        else if (play.yellowCard) marks.push('yellow');
      }
      return {
        id: p.athlete?.id || '',
        jersey: p.jersey || '',
        name: p.athlete?.displayName || '',
        // "CD-L" / "CD-R" -> "CD"
        position: (p.position?.abbreviation || '').split('-')[0],
        subbedOffAt: subbedOffAt.get(p.athlete?.id) || (p.subbedOut ? substitutionClock : ''),
        subbedOnAt: p.subbedIn ? substitutionClock : '',
        marks,
      };
    };

    const mapLineup = (side: Side): Lineup | null => {
      const entry = (data.rosters || []).find((r: any) => r.homeAway === side);
      const roster: any[] = entry?.roster || [];
      const starters = roster.filter((p: any) => p.starter);
      if (starters.length === 0) return null;
      const substitutes = roster.filter((p: any) => !p.starter);
      return {
        formation: entry.formation || '',
        starters: starters.map(mapPlayer),
        // Used substitutes first (roster order otherwise kept).
        bench: [...substitutes.filter((p: any) => p.subbedIn), ...substitutes.filter((p: any) => !p.subbedIn)]
          .map(mapPlayer),
      };
    };
    const homeLineup = mapLineup('home');
    const awayLineup = mapLineup('away');

    // Oldest first from ESPN; the first and last entries (lineups, match
    // ends) have no clock.
    const commentary: CommentaryEntry[] = (data.commentary || [])
      .filter((c: any) => c.text)
      .map((c: any, index: number) => ({
        id: String(c.sequence ?? index),
        clock: c.time?.displayValue || '',
        text: c.text,
      }))
      .reverse();

    const formFor = (side: Side): FormGame[] => {
      const teamId = competitors.find((c: any) => c.homeAway === side)?.team?.id;
      return mapForm((data.lastFiveGames || []).find((entry: any) => entry.team?.id === teamId));
    };

    const headToHead = (data.seasonseries || []).find((series: any) => series.type === 'head-to-head');
    const meetings: Meeting[] = [];
    for (const e of headToHead?.events || []) {
      const home = e.competitors?.find((c: any) => c.homeAway === 'home');
      const away = e.competitors?.find((c: any) => c.homeAway === 'away');
      // The list can include the match being viewed and ones not yet played.
      if (!home || !away || e.id === matchId || !e.statusType?.completed) continue;
      meetings.push({
        id: e.id,
        date: e.date,
        homeAbbreviation: home.team?.abbreviation || '',
        awayAbbreviation: away.team?.abbreviation || '',
        homeScore: parseInt(home.score) || 0,
        awayScore: parseInt(away.score) || 0,
      });
    }

    return {
      events,
      stats,
      moreStats,
      lineups: homeLineup && awayLineup ? { home: homeLineup, away: awayLineup } : null,
      commentary,
      form: { home: formFor('home'), away: formFor('away') },
      meetings,
      odds: mapOdds(data.pickcenter?.[0]),
      broadcast: data.broadcasts?.[0]?.media?.shortName || '',
      // ESPN sends 0 when it has no figure.
      attendance: data.gameInfo?.attendance || null,
    };
  } catch (error) {
    console.error('Error fetching match detail:', error);
    return null;
  }
};

// ---- My Team (V9, 2026-11-11): one favorite per league ----
// Teams: `<league>/teams`. Table: `apis/v2/.../standings` (note `apis/v2`;
// MLS answers with two conference groups). A team's results are
// `teams/<id>/schedule`, its fixtures the same with `fixture=true` (checked
// 2026-11-11 with the Premier League and MLS).

const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

export const fetchLeagueTeams = async (slug: string): Promise<LeagueTeam[] | null> => {
  try {
    const response = await fetch(`${baseUrl(slug)}/teams`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const d = await response.json();
    const teams = (d.sports?.[0]?.leagues?.[0]?.teams || []).map((x: any): LeagueTeam => {
      const t = x.team || {};
      return { id: String(t.id), name: t.displayName || t.name || '', short: t.abbreviation || '', logo: t.logos?.[0]?.href || '', color: `#${String(t.color || '34d27b').replace('#', '')}` };
    });
    return teams.sort((a: LeagueTeam, b: LeagueTeam) => a.name.localeCompare(b.name));
  } catch (error) {
    console.error('Error fetching teams:', error);
    return null;
  }
};

export const fetchTable = async (slug: string): Promise<TableGroup[] | null> => {
  try {
    const response = await fetch(`espn/apis/v2/sports/soccer/${slug}/standings`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const d = await response.json();
    const groups: any[] = d.children?.length ? d.children : [d];
    const out: TableGroup[] = groups.map(g => ({
      // A heading only when there's more than one table (MLS's two conferences).
      name: (d.children?.length || 0) > 1 ? g.name || '' : '',
      rows: (g.standings?.entries || []).map((e: any): TableRow => {
        const st: Record<string, any> = {};
        for (const s of e.stats || []) st[s.type || s.name] = s;
        const t = e.team || {};
        return {
          teamId: String(t.id), name: t.displayName || t.shortDisplayName || '', short: t.abbreviation || t.shortDisplayName || '', logo: t.logos?.[0]?.href || '',
          rank: num(st.rank?.value), played: num(st.gamesplayed?.value), won: num(st.wins?.value), drawn: num(st.ties?.value), lost: num(st.losses?.value),
          goalsFor: num(st.pointsfor?.value), goalsAgainst: num(st.pointsagainst?.value), goalDiff: st.pointdifferential?.displayValue || '0', points: num(st.points?.value),
          note: e.note?.description ? { text: e.note.description, color: e.note.color || '' } : null,
        };
      }).sort((a: TableRow, b: TableRow) => (a.rank || 99) - (b.rank || 99)),
    })).filter(g => g.rows.length);
    return out.length ? out : null;
  } catch (error) {
    console.error('Error fetching table:', error);
    return null;
  }
};

const mapTeamMatch = (teamId: string) => (e: any): TeamMatch | null => {
  const c = e.competitions?.[0];
  const me = c?.competitors?.find((x: any) => String(x.team?.id) === teamId);
  const op = c?.competitors?.find((x: any) => String(x.team?.id) !== teamId);
  if (!me || !op) return null;
  const state = c.status?.type?.state === 'in' ? 'in' : c.status?.type?.state === 'post' ? 'post' : 'pre';
  const goals = (x: any) => { const n = Number(x?.score?.value ?? x?.score?.displayValue ?? x?.score); return Number.isFinite(n) ? n : null; };
  return {
    id: String(e.id), date: e.date, home: me.homeAway === 'home',
    opponent: { id: String(op.team?.id), name: op.team?.displayName || op.team?.shortDisplayName || '', logo: op.team?.logos?.[0]?.href || op.team?.logo || '' },
    state, goalsFor: state === 'pre' ? null : goals(me), goalsAgainst: state === 'pre' ? null : goals(op),
  };
};

/** A team's results and fixtures in one league, oldest first. */
export const fetchTeamMatches = async (slug: string, teamId: string): Promise<TeamMatch[] | null> => {
  try {
    const [res, fix] = await Promise.all([
      fetch(`${baseUrl(slug)}/teams/${teamId}/schedule`).then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`)))),
      fetch(`${baseUrl(slug)}/teams/${teamId}/schedule?fixture=true`).then(r => (r.ok ? r.json() : { events: [] })).catch(() => ({ events: [] })),
    ]);
    const seen = new Set<string>();
    const all = [...(res.events || []), ...(fix.events || [])].map(mapTeamMatch(teamId)).filter((m): m is TeamMatch => {
      if (!m || seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
    return all.sort((a, b) => a.date.localeCompare(b.date));
  } catch (error) {
    console.error('Error fetching team matches:', error);
    return null;
  }
};
