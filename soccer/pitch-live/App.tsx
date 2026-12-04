import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { League, Match, MatchStatus, LeagueTeam, TableGroup, TeamMatch } from './types';
import { fetchLeagueTeams, fetchScoreboard, fetchScoreboardRange, fetchTable, fetchTeamMatches, LEAGUES } from './services/espnService';
import TeamView, { MyTeamPanel, TablePanel, findRow } from './components/TeamView';
import { FavOption } from './components/FavBar';
import TeamLogo from './components/TeamLogo';
import { formatApiDate, formatDisplayDate, getScoreboardToday, getWeekDays } from './utils/date';
import MatchCard from './components/MatchCard';
import MatchDetail from './components/MatchDetail';


// Opened through Press Box Live's front door (:3016/<sport>/): show a way back to
// its front page. Hidden on the app's own port, where it looks as it always has.
const UNDER_PRESS_BOX = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)\//.test(window.location.pathname);

const LEAGUE_STORAGE_KEY = 'pitch-live.league';

// The league last picked in this browser, if it's still on the list.
// Storage can be unavailable (private windows, blocked site data).
const readStoredLeague = (): League => {
  try {
    const slug = localStorage.getItem(LEAGUE_STORAGE_KEY);
    return LEAGUES.find(l => l.slug === slug) || LEAGUES[0];
  } catch {
    return LEAGUES[0];
  }
};

// My Team: V9 kept one favorite per league ({ league slug: team id }); V13 keeps
// up to 5 across all leagues as a list, the first the main team, each with its
// league and what the chips show ([{ league, id, name, abbr, logo, color }]).
// The old form is read in its order (all kept; adding stops at 5).
const FAV_KEY = 'pitch-live.fav';
const VIEW_KEY = 'pitch-live.view';
interface Fav { league: string; id: string; name?: string; abbr?: string; logo?: string; color?: string }
const str = (x: unknown) => (typeof x === 'string' && x ? x : undefined);
const readFavorites = (): Fav[] => {
  try {
    const v = JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
    const list: Fav[] = Array.isArray(v)
      ? v.filter(x => x && typeof x === 'object' && LEAGUES.some(l => l.slug === x.league) && (typeof x.id === 'string' || typeof x.id === 'number'))
        .map(x => ({ league: x.league, id: String(x.id), name: str(x.name), abbr: str(x.abbr), logo: str(x.logo), color: str(x.color) }))
      : v && typeof v === 'object'
        ? Object.entries(v).filter(([slug, id]) => LEAGUES.some(l => l.slug === slug) && typeof id === 'string' && id).map(([slug, id]) => ({ league: slug, id: id as string }))
        : [];
    return list.filter((f, i) => list.findIndex(g => g.id === f.id) === i);
  } catch { return []; }
};
const TEAM_TTL_MS = 10 * 60_000;

function App() {
  const [league, setLeague] = useState<League>(readStoredLeague);
  const [view, setView] = useState<'matches' | 'team'>(() => { try { return localStorage.getItem(VIEW_KEY) === 'team' ? 'team' : 'matches'; } catch { return 'matches'; } });
  const [favorites, setFavorites] = useState<Fav[]>(readFavorites);
  // The team My Team shows: the first of this league's favorites until another is tapped.
  const [viewId, setViewId] = useState<string | null>(null);
  const [teams, setTeams] = useState<LeagueTeam[] | null | undefined>(undefined);
  const [table, setTable] = useState<TableGroup[] | null | undefined>(undefined);
  const [teamMatches, setTeamMatches] = useState<TeamMatch[] | null | undefined>(undefined);
  const [seasonLabel, setSeasonLabel] = useState('');
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [isLoading, setIsLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [currentDate, setCurrentDate] = useState<Date>(getScoreboardToday);

  // The days on the board: one, or the Tuesday–Monday week around
  // currentDate. Each is its own request — ESPN rejects dash-range `dates=`.
  const viewDays = useMemo(
    () => (viewMode === 'daily' ? [currentDate] : getWeekDays(currentDate)),
    [currentDate, viewMode]
  );
  const apiDateParam = useMemo(() => viewDays.map(formatApiDate).join(','), [viewDays]);
  const todayString = getScoreboardToday().toDateString();
  const isToday = viewMode === 'daily' && currentDate.toDateString() === todayString;
  // Whether the board can still change: polling runs only while it does.
  const includesToday = viewDays.some(d => d.toDateString() === todayString);

  const weekStart = viewDays[0];
  const weekEnd = viewDays[viewDays.length - 1];
  const displayLabel = viewMode === 'weekly'
    ? `Week of ${formatDisplayDate(weekStart)} – ${formatDisplayDate(weekEnd)}`
    : isToday
      ? "Today's Matches"
      : `${currentDate.toLocaleDateString('en-US', { weekday: 'long' })}, ${formatDisplayDate(currentDate)}`;
  const displayRange = viewMode === 'weekly'
    ? `${formatDisplayDate(weekStart)} – ${formatDisplayDate(weekEnd)}`
    : formatDisplayDate(currentDate);

  // Refs (not state) so loadMatches can read the latest values without them
  // being effect dependencies — see the stale-closure note on the poll below.
  const matchesRef = useRef<Match[]>([]);
  // What the board is showing: a league on a date. A response is only used
  // if this hasn't changed since its request went out.
  const viewKey = `${league.slug}|${apiDateParam}`;
  const latestViewKeyRef = useRef(viewKey);
  latestViewKeyRef.current = viewKey;

  const loadMatches = useCallback(async (isBackgroundRefresh = false) => {
    // Background auto-refreshes update matches in place without flipping the
    // grid to skeleton placeholders. Only show the skeleton for a genuinely
    // new load (initial mount or the user changing the date).
    if (!isBackgroundRefresh) {
      setIsLoading(true);
    }
    const scoreboard = viewMode === 'weekly'
      ? await fetchScoreboardRange(league.slug, apiDateParam.split(','))
      : await fetchScoreboard(league.slug, apiDateParam);
    // The user moved to a different day or league while this was in flight —
    // drop it rather than let it land on (or merge into) the new view.
    if (latestViewKeyRef.current !== viewKey) return [];

    const data = scoreboard ? scoreboard.matches : null;
    if (scoreboard) setSeasonLabel(scoreboard.seasonLabel);

    let nextMatches: Match[] = data || [];
    if (isBackgroundRefresh) {
      // A background poll may only update or add matches, never take one off
      // the board: a failed fetch (null) keeps the previous list as-is, and
      // a match missing from the new response keeps its last known state.
      const previous = matchesRef.current;
      if (!data) {
        nextMatches = previous;
      } else {
        const freshIds = new Set(data.map(m => m.id));
        const retained = previous.filter(m => !freshIds.has(m.id));
        if (retained.length > 0) {
          console.warn('[Dashboard] Keeping matches missing from refresh:', retained.map(m => m.id));
          nextMatches = [...data, ...retained].sort(
            (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
          );
        }
      }
    }

    matchesRef.current = nextMatches;
    setMatches(nextMatches);
    if (data) setLastUpdate(new Date());
    setIsLoading(false);
    return nextMatches;
  }, [apiDateParam, league.slug, viewKey, viewMode]);

  useEffect(() => {
    let cancelled = false;
    let timer: any;

    // Re-derives the poll delay from each fetch's own result (rather than a
    // fixed setInterval) so a match kicking off speeds polling up to 30s,
    // and it slows back down to 60s once nothing's live, without stale
    // closure state.
    const scheduleNext = (latestMatches: Match[]) => {
      if (cancelled || !includesToday) return;
      const hasLiveMatch = latestMatches.some(m => m.status === MatchStatus.LIVE || m.status === MatchStatus.HALFTIME);
      const intervalMs = hasLiveMatch ? 30000 : 60000;
      timer = setTimeout(async () => {
        const fresh = await loadMatches(true);
        scheduleNext(fresh);
      }, intervalMs);
    };

    loadMatches().then(scheduleNext);

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loadMatches, includesToday]);

  // Day buttons always land on a single day, week buttons on a week.
  const shift = (mode: 'daily' | 'weekly', days: number) => {
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + days);
    setViewMode(mode);
    setCurrentDate(newDate);
  };

  const resetToToday = () => {
    setViewMode('daily');
    setCurrentDate(getScoreboardToday());
  };

  const pickLeague = (next: League) => {
    if (next.slug === league.slug) return;
    // Match ids and season belong to the league being left.
    setSelectedMatchId(null);
    setSeasonLabel('');
    setLeague(next);
    try {
      localStorage.setItem(LEAGUE_STORAGE_KEY, next.slug);
    } catch {
      // Not remembered between visits; the picker still works.
    }
  };

  // Press Box Live's tiles link here as `#game-<league>-<id>` (e.g. #game-usa.1-761903):
  // switch to that league, then open the match once it's on the board.
  const [linkedMatch, setLinkedMatch] = useState<{ slug: string; id: string } | null>(() => {
    const m = /^#game-([a-z0-9.]+)-(\d+)$/.exec(window.location.hash);
    return m ? { slug: m[1], id: m[2] } : null;
  });
  useEffect(() => {
    const onHash = () => { const m = /^#game-([a-z0-9.]+)-(\d+)$/.exec(window.location.hash); if (m) setLinkedMatch({ slug: m[1], id: m[2] }); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (!linkedMatch) return;
    if (linkedMatch.slug !== league.slug) {
      const target = LEAGUES.find(l => l.slug === linkedMatch.slug);
      if (target) pickLeague(target); else setLinkedMatch(null);
      return;
    }
    if (!matches.some(m => m.id === linkedMatch.id)) return;
    setSelectedMatchId(linkedMatch.id);
    setLinkedMatch(null);
    history.replaceState(null, '', window.location.pathname + window.location.search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedMatch, league, matches]);

  const closeDetail = useCallback(() => setSelectedMatchId(null), []);

  // My Team: this league's teams and table, and its favorite's matches (on change and every 10 minutes).
  const favIds = favorites.map(f => f.id);
  const inLeague = favorites.filter(f => f.league === league.slug);
  const favId = viewId && inLeague.some(f => f.id === viewId) ? viewId : inLeague[0]?.id ?? null;
  const mainFav = favorites[0];
  useEffect(() => {
    let cancelled = false;
    setTeams(undefined); setTable(undefined);
    const load = () => {
      fetchLeagueTeams(league.slug).then(t => { if (!cancelled) setTeams(prev => t ?? (prev === undefined ? null : prev)); });
      fetchTable(league.slug).then(t => { if (!cancelled) setTable(prev => t ?? (prev === undefined ? null : prev)); });
    };
    load();
    const timer = setInterval(load, TEAM_TTL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [league.slug]);
  useEffect(() => {
    if (!favId) { setTeamMatches(undefined); return; }
    let cancelled = false;
    setTeamMatches(undefined);
    const load = () => fetchTeamMatches(league.slug, favId).then(m => { if (!cancelled) setTeamMatches(prev => m ?? (prev === undefined ? null : prev)); });
    load();
    const timer = setInterval(load, TEAM_TTL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [league.slug, favId]);
  const saveFavorites = (next: Fav[]) => {
    setFavorites(next);
    try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* not remembered */ }
  };
  // From the bar: the new order or list of ids. A new id is one of this league's teams.
  const setFavIds = (ids: string[]) => saveFavorites(ids.map(id => {
    const had = favorites.find(f => f.id === id);
    if (had) return had;
    const t = teams?.find(x => x.id === id);
    return { league: league.slug, id, name: t?.name, abbr: t?.short, logo: t?.logo, color: t?.color };
  }));
  // Favorites carried over from V9 have no name or logo yet: fill them in once their league's teams load.
  useEffect(() => {
    if (!teams || !favorites.some(f => f.league === league.slug && !f.name)) return;
    saveFavorites(favorites.map(f => {
      const t = f.league === league.slug && !f.name ? teams.find(x => x.id === f.id) : undefined;
      return t ? { ...f, name: t.name, abbr: t.short, logo: t.logo, color: t.color } : f;
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams]);
  // Tapping a favorite in another league opens that league.
  const viewFav = (id: string) => {
    const f = favorites.find(x => x.id === id);
    const l = f && LEAGUES.find(x => x.slug === f.league);
    if (l) pickLeague(l);
    setViewId(id);
  };
  const known: FavOption[] = favorites.map(f => ({
    id: f.id, name: f.name || f.abbr || 'Team', abbr: f.abbr || '···', group: LEAGUES.find(l => l.slug === f.league)?.name || '',
    logo: <TeamLogo id={f.id} logo={f.logo || ''} abbreviation={f.abbr || '?'} color={f.color || '#6b7280'} />,
  }));
  const pickView = (v: 'matches' | 'team') => {
    setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* not remembered */ } window.scrollTo(0, 0);
    // My Team opens on the main team when this league has none of the favorites.
    if (v === 'team' && !inLeague.length && mainFav) viewFav(mainFav.id);
  };
  // Opening the app on My Team does the same.
  useEffect(() => {
    if (view === 'team' && !inLeague.length && mainFav) viewFav(mainFav.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const isMine = (m: Match) => favIds.includes(m.home.id) || favIds.includes(m.away.id);
  const favTeam = teams?.find(t => t.id === favId);
  const favMatch = matches.find(m => !!favId && (m.home.id === favId || m.away.id === favId));
  const rowOf = useCallback((teamId: string) => findRow(table, teamId), [table]);

  // V11: the family look's groups. Daily: My Team, Live, Later today (Upcoming on
  // another day), Full time, Called off. Weekly: one group per day (the viewer's
  // own date, like the kickoff times), the favorite's matches first in theirs.
  const groups = useMemo(() => {
    const out: { key: string; label: string; matches: Match[] }[] = [];
    const mine = matches.filter(isMine);
    const rest = matches.filter(m => !isMine(m));
    if (viewMode === 'daily') {
      if (mine.length) out.push({ key: 'mine', label: favIds.length > 1 ? 'My Teams' : 'My Team', matches: mine });
      const by: [string, string, MatchStatus[]][] = [
        ['live', 'Live', [MatchStatus.LIVE, MatchStatus.HALFTIME]],
        ['pre', isToday ? 'Later today' : 'Upcoming', [MatchStatus.SCHEDULED]],
        ['final', 'Full time', [MatchStatus.FINAL]],
        ['off', 'Called off', [MatchStatus.OFF]],
      ];
      for (const [key, label, statuses] of by) {
        const list = rest.filter(m => statuses.includes(m.status));
        if (list.length) out.push({ key, label, matches: list });
      }
    } else {
      // A card shows only the time, so the favorite's matches stay in their day (first in it).
      for (const m of matches) {
        const kickoff = new Date(m.startTime);
        const key = kickoff.toDateString();
        let g = out.find(x => x.key === key);
        if (!g) {
          g = { key, label: `${kickoff.toLocaleDateString('en-US', { weekday: 'long' })} ${formatDisplayDate(kickoff)}`, matches: [] };
          out.push(g);
        }
        g.matches.push(m);
      }
      for (const g of out) g.matches = [...g.matches.filter(isMine), ...g.matches.filter(m => !isMine(m))];
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matches, viewMode, isToday, favorites]);

  const selectedMatch = matches.find(m => m.id === selectedMatchId);
  const card = (m: Match) => <MatchCard key={m.id} match={m} favIds={favIds} rowOf={rowOf} onClick={() => setSelectedMatchId(m.id)} />;
  const showThisWeek = () => { setViewMode('weekly'); setCurrentDate(getScoreboardToday()); };
  const thisWeekShown = viewMode === 'weekly' && includesToday;

  return (
    <>
      {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}
      <header className="top">
        <div className="wrap">
          <div className="head-row">
            <div className="brand">
              <h1>Pitch <b>Live</b></h1>
              <span className="season">{seasonLabel} {league.name}</span>
            </div>
            <span className="sync">Last sync {lastUpdate.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}</span>
            <div className="seg" role="group" aria-label="View">
              <button aria-pressed={view === 'matches'} onClick={() => pickView('matches')}>Matches</button>
              <button aria-pressed={view === 'team'} onClick={() => pickView('team')}>
                {mainFav?.logo && <TeamLogo id={mainFav.id} logo={mainFav.logo} abbreviation={mainFav.abbr || ''} color={mainFav.color || '#6b7280'} />}My Team
              </button>
            </div>
          </div>
          <nav className="leagues" aria-label="League">
            {LEAGUES.map(l => (
              <button key={l.slug} aria-pressed={l.slug === league.slug} onClick={() => pickLeague(l)}>
                {favorites.some(f => f.league === l.slug) && <><span className="st">★</span> </>}{l.name}
              </button>
            ))}
          </nav>
          {view === 'matches' && (
            <div className="nav-row">
              <nav className="daynav" aria-label="Dates">
                <button onClick={() => shift('weekly', -7)}>« Prev week</button>
                <button onClick={() => shift('daily', -1)}>‹ Prev day</button>
                <button aria-pressed={isToday} onClick={resetToToday}>Today</button>
                <button onClick={() => shift('daily', 1)}>Next day ›</button>
                <button onClick={() => shift('weekly', 7)}>Next week »</button>
              </nav>
              <div className="range">
                <div className="seg" role="group" aria-label="Range">
                  <button aria-pressed={viewMode === 'daily'} onClick={() => setViewMode('daily')}>Daily</button>
                  <button aria-pressed={viewMode === 'weekly'} onClick={() => setViewMode('weekly')}>Weekly</button>
                </div>
                <span>{displayRange}</span>
              </div>
            </div>
          )}
        </div>
      </header>

      <main className="wrap layout">
        <div style={{ minWidth: 0 }}>
          {view === 'team' ? (
            <TeamView league={league} favId={favId} favIds={favIds} known={known} onView={viewFav} onSetFavs={setFavIds}
              teams={teams} table={table} matches={teamMatches}
              liveCard={favMatch && isToday ? card(favMatch) : null} />
          ) : (
            <>
              <div className="view-title">
                <h2>{displayLabel}</h2>
                <p>{league.name}{!isLoading && matches.length > 0 ? ` · ${matches.length} match${matches.length > 1 ? 'es' : ''}` : ''}</p>
              </div>
              {isLoading ? (
                <div className="grid">{[...Array(6)].map((_, i) => <div key={i} className="skel" />)}</div>
              ) : matches.length > 0 ? (
                groups.map(g => (
                  <section key={g.key} className="group">
                    <h3 className="group-h">{g.label} <span className="cnt">{g.matches.length}</span></h3>
                    <div className="grid">{g.matches.map(card)}</div>
                  </section>
                ))
              ) : (
                <div className="empty">
                  <h4>No matches</h4>
                  <p>There are no {league.name} matches {viewMode === 'weekly' ? 'this week' : 'on this date'}. Try another {viewMode === 'weekly' ? 'week' : 'day'}.</p>
                  {!thisWeekShown && <button onClick={showThisWeek}>Show this week</button>}
                </div>
              )}
            </>
          )}
        </div>
        <aside>
          <MyTeamPanel league={league} team={favTeam} table={table} matches={teamMatches} onOpen={() => pickView('team')} favIds={favIds} known={known} onView={viewFav} />
          <TablePanel key={league.slug} league={league} table={table} favIds={favIds} />
        </aside>
      </main>
      <footer className="note wrap">Scores, fixtures, tables and lines from ESPN. Home team first. Kickoff times in your time zone. The board refreshes every 30 seconds while a match is live.</footer>

      {selectedMatch && <MatchDetail league={league} match={selectedMatch} onClose={closeDetail} rowOf={rowOf} />}
    </>
  );
}

export default App;
