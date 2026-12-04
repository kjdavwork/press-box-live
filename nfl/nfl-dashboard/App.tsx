
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Division, Game, GameStatus, TeamSchedule } from './types';
import { fetchNflScoreboard, fetchStandings, fetchTeamSchedule } from './services/espnService';
import { getNflToday, formatDisplayDate } from './utils/nflDate';
import GameCard from './components/GameCard';
import GameDetail from './components/GameDetail';
import TeamView, { MAX_FAVS, MyTeamPanel, StandingsPanel } from './components/TeamView';
import TeamLogo from './components/TeamLogo';


// Opened through Press Box Live's front door (:3016/<sport>/): show a way back to
// its front page. Hidden on the app's own port, where it looks as it always has.
const UNDER_PRESS_BOX = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)\//.test(window.location.pathname);

// My Team (V34): favorite teams (V37: up to 5) and the view, kept in the browser. Storage can
// be unavailable (private windows): then nothing is remembered.
const FAV_KEY = 'gridiron-live.fav';
const VIEW_KEY = 'gridiron-live.view';
const readStored = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* not remembered */ } };
const STANDINGS_TTL_MS = 10 * 60_000;
// V37: up to 5 favorites, kept as a JSON list (["12","5"]); the first is the
// main team. The old single id (V34–V36) reads as a one-team list.
const readFavs = (): string[] => {
  const raw = readStored(FAV_KEY)?.trim();
  if (!raw) return [];
  if (!raw.startsWith('[')) return [raw];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? [...new Set(v.map(String).filter(Boolean))].slice(0, MAX_FAVS) : [];
  } catch { return []; }
};

function App() {
  const [view, setView] = useState<'games' | 'team'>(() => (readStored(VIEW_KEY) === 'team' ? 'team' : 'games'));
  const [favIds, setFavIds] = useState<string[]>(readFavs);
  // The team My Team shows: the main team until another logo is tapped.
  const [viewId, setViewId] = useState<string | null>(null);
  const favId = viewId && favIds.includes(viewId) ? viewId : favIds[0] ?? null;
  const mainId = favIds[0] ?? null;
  const [standings, setStandings] = useState<Division[] | null | undefined>(undefined);
  const [schedule, setSchedule] = useState<TeamSchedule | null | undefined>(undefined);
  const [games, setGames] = useState<Game[]>([]);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date>(new Date());
  const [isLoading, setIsLoading] = useState(true);
  
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [currentDate, setCurrentDate] = useState<Date>(getNflToday);

  const formatDate = (date: Date) => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
  };

  const getThursdayOfWeek = (date: Date) => {
    const result = new Date(date);
    const day = result.getDay();
    const diffToThursday = (day + 3) % 7;
    result.setDate(result.getDate() - diffToThursday);
    return result;
  };

  const apiDateParam = useMemo(() => {
    if (viewMode === 'daily') {
      return formatDate(currentDate);
    } else {
      const start = getThursdayOfWeek(currentDate);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return `${formatDate(start)}-${formatDate(end)}`;
    }
  }, [currentDate, viewMode]);

  // Display-only twin of apiDateParam — that one has to stay YYYYMMDD for
  // ESPN's query string.
  const displayRange = useMemo(() => {
    if (viewMode === 'daily') return formatDisplayDate(currentDate);
    const start = getThursdayOfWeek(currentDate);
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    return `${formatDisplayDate(start)} - ${formatDisplayDate(end)}`;
  }, [currentDate, viewMode]);

  const displayLabel = useMemo(() => {
    if (viewMode === 'daily') {
      if (currentDate.toDateString() === getNflToday().toDateString()) return "Today's Games";
      return `${currentDate.toLocaleDateString('en-US', { weekday: 'long' })}, ${formatDisplayDate(currentDate)}`;
    } else {
      const start = getThursdayOfWeek(currentDate);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return `Week of ${formatDisplayDate(start)} - ${formatDisplayDate(end)}`;
    }
  }, [currentDate, viewMode]);

  // Refs (not state) so loadGames can read the latest values without them
  // being effect dependencies — see the stale-closure note on the poll below.
  const gamesRef = useRef<Game[]>([]);
  const latestDateParamRef = useRef(apiDateParam);
  latestDateParamRef.current = apiDateParam;

  const loadGames = useCallback(async (isBackgroundRefresh = false) => {
    console.log('[Dashboard] Loading games for:', apiDateParam);
    // Background auto-refreshes update games in place without flipping the
    // grid to skeleton placeholders — that swap was causing a visible blink
    // every 60s. Only show the skeleton for a genuinely new load (initial
    // mount or the user changing date/week).
    if (!isBackgroundRefresh) {
      setIsLoading(true);
    }
    const data = await fetchNflScoreboard(apiDateParam);
    // The user moved to a different day/week while this was in flight —
    // drop it rather than let it land on (or merge into) the new view.
    if (latestDateParamRef.current !== apiDateParam) return [];

    let nextGames: Game[] = data || [];
    if (isBackgroundRefresh) {
      // A background poll may only update or add games, never take one off
      // the board: a failed fetch (null) keeps the previous list as-is, and
      // a game missing from the new response keeps its last known state.
      // Without this, one bad poll blanked the whole grid, and anything ESPN
      // left out of a later response vanished from a Sunday slate mid-day.
      const previous = gamesRef.current;
      if (!data) {
        nextGames = previous;
      } else {
        const freshIds = new Set(data.map(g => g.id));
        const retained = previous.filter(g => !freshIds.has(g.id));
        if (retained.length > 0) {
          console.warn('[Dashboard] Keeping games missing from refresh:', retained.map(g => g.id));
          nextGames = [...data, ...retained].sort(
            (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
          );
        }
      }
    }

    gamesRef.current = nextGames;
    setGames(nextGames);
    if (data) setLastUpdate(new Date());
    console.log('[Dashboard] Updated at:', new Date().toLocaleTimeString());
    setIsLoading(false);
    return nextGames;
  }, [apiDateParam]);

  useEffect(() => {
    let cancelled = false;
    let timer: any;
    const isToday = currentDate.toDateString() === getNflToday().toDateString();

    // Re-derives the poll delay from each fetch's own result (rather than a
    // fixed setInterval) so a game going LIVE speeds polling up to 30s, and
    // it slowing back down to 60s once nothing's live, without stale closure
    // state.
    const scheduleNext = (latestGames: Game[]) => {
      if (cancelled || !(isToday || viewMode === 'weekly')) return;
      const hasLiveGame = latestGames.some(g => g.status === GameStatus.LIVE || g.status === GameStatus.HALFTIME);
      const intervalMs = hasLiveGame ? 30000 : 60000;
      console.log(`[Dashboard] Next refresh in ${intervalMs / 1000}s`);
      timer = setTimeout(async () => {
        console.log('[Dashboard] Auto-refresh triggered');
        const fresh = await loadGames(true);
        scheduleNext(fresh);
      }, intervalMs);
    };

    loadGames().then(scheduleNext);

    return () => {
      cancelled = true;
      if (timer) {
        console.log('[Dashboard] Clearing refresh timer');
        clearTimeout(timer);
      }
    };
  }, [loadGames, currentDate, viewMode]);

  const goToPastWeek = () => {
    setViewMode('weekly');
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() - 7);
    setCurrentDate(newDate);
  };

  const goToFutureWeek = () => {
    setViewMode('weekly');
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + 7);
    setCurrentDate(newDate);
  };

  const goToPrevDay = () => {
    setViewMode('daily');
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() - 1);
    setCurrentDate(newDate);
  };

  const goToNextDay = () => {
    setViewMode('daily');
    const newDate = new Date(currentDate);
    newDate.setDate(newDate.getDate() + 1);
    setCurrentDate(newDate);
  };

  const resetToToday = () => {
    setViewMode('daily');
    setCurrentDate(getNflToday());
  };

  // Press Box Live's tiles link here as `#game-<id>`: open that game once it's on the board.
  const [linkedGame, setLinkedGame] = useState<string | null>(() => /^#game-(\d+)$/.exec(window.location.hash)?.[1] ?? null);
  useEffect(() => {
    const onHash = () => { const id = /^#game-(\d+)$/.exec(window.location.hash)?.[1]; if (id) setLinkedGame(id); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (!linkedGame || !games.some(g => g.id === linkedGame)) return;
    setSelectedGameId(linkedGame);
    setLinkedGame(null);
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [linkedGame, games]);

  // Standings: on load, then every 10 minutes (a failed refresh keeps what's there).
  useEffect(() => {
    let cancelled = false;
    const load = () => fetchStandings().then(s => { if (!cancelled) setStandings(prev => s ?? (prev === undefined ? null : prev)); });
    load();
    const t = setInterval(load, STANDINGS_TTL_MS);
    return () => { cancelled = true; clearInterval(t); };
  }, []);
  // The favorite's season, on pick and every 10 minutes.
  useEffect(() => {
    if (!favId) { setSchedule(undefined); return; }
    let cancelled = false;
    setSchedule(undefined);
    const load = () => fetchTeamSchedule(favId).then(s => { if (!cancelled) setSchedule(prev => s ?? (prev === undefined ? null : prev)); });
    load();
    const t = setInterval(load, STANDINGS_TTL_MS);
    return () => { cancelled = true; clearInterval(t); };
  }, [favId]);
  const setFavs = (ids: string[]) => { setFavIds(ids); store(FAV_KEY, JSON.stringify(ids)); };
  const pickView = (v: 'games' | 'team') => { setView(v); store(VIEW_KEY, v); window.scrollTo(0, 0); };
  const isMine = (g: Game) => favIds.includes(g.homeTeam.id) || favIds.includes(g.awayTeam.id);
  const plays = (g: Game, id: string | null) => !!id && (g.homeTeam.id === id || g.awayTeam.id === id);
  // The favorite's games first; the rest in ESPN's order.
  const shownGames = useMemo(() => [...games.filter(isMine), ...games.filter(g => !isMine(g))],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [games, favIds]);
  const favGameThisWeek = games.find(g => plays(g, favId));

  const selectedGame = games.find(g => g.id === selectedGameId);

  // V36: the rail's standings show the favorite's conference first.
  const [conf, setConf] = useState<'AFC' | 'NFC'>('AFC');
  const favConf = standings?.find(d => d.rows.some(r => r.teamId === mainId))?.conference;
  useEffect(() => { if (favConf) setConf(favConf); }, [favConf]);

  const isToday = viewMode === 'daily' && currentDate.toDateString() === getNflToday().toDateString();
  const dayKey = (iso: string) => new Date(iso).toDateString();
  // V36: the games in groups — My Team first, then Live / Later today / Final
  // (Daily), or one group per day (Weekly). Kickoff order within a group.
  const groups = useMemo(() => {
    const byKick = (a: Game, b: Game) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
    const mine = shownGames.filter(isMine);
    const rest = shownGames.filter(g => !isMine(g)).sort(byKick);
    const out: [string, Game[]][] = [];
    if (mine.length) out.push([favIds.length > 1 ? 'My Teams' : 'My Team', mine]);
    if (viewMode === 'daily') {
      const live = rest.filter(g => g.status === GameStatus.LIVE || g.status === GameStatus.HALFTIME);
      const pre = rest.filter(g => g.status === GameStatus.SCHEDULED);
      const fin = rest.filter(g => g.status === GameStatus.FINAL);
      if (live.length) out.push(['Live', live]);
      if (pre.length) out.push([isToday ? 'Later today' : 'Upcoming', pre]);
      if (fin.length) out.push(['Final', fin]);
    } else {
      const days = [...new Set<string>(rest.map(g => dayKey(g.startTime)))];
      for (const d of days) {
        const date = new Date(d);
        out.push([`${date.toLocaleDateString('en-US', { weekday: 'long' })} ${formatDisplayDate(date)}`, rest.filter(g => dayKey(g.startTime) === d)]);
      }
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownGames, viewMode, isToday, favIds]);

  const weekNo = games.find(g => g.week)?.week;
  const subtitle = games.length ? `${games.length} game${games.length > 1 ? 's' : ''}${weekNo && games[0]?.seasonType !== 3 ? ` · Week ${weekNo}` : ''}` : '';
  const favRow = standings?.flatMap(d => d.rows).find(r => r.teamId === mainId);
  const openGame = (id: string) => setSelectedGameId(id);

  return (
    <div className="app">
      {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}
      <header className="top">
        <div className="wrap">
          <div className="head-row">
            <div className="brand">
              <h1>Gridiron <b>Live</b></h1>
              <span className="season">{games[0]?.seasonYear ?? new Date().getFullYear()} NFL season</span>
            </div>
            <span className="sync">Last sync {lastUpdate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</span>
            <div className="seg" role="group" aria-label="View">
              <button onClick={() => pickView('games')} aria-pressed={view === 'games'}>Games</button>
              <button onClick={() => pickView('team')} aria-pressed={view === 'team'}>
                {favRow && <TeamLogo logo={favRow.logo} abbreviation={favRow.abbreviation} color={favRow.color} />}My Team
              </button>
            </div>
          </div>
          {view === 'games' && (
            <div className="nav-row">
              <nav className="daynav" aria-label="Dates">
                <button onClick={goToPastWeek} title="NFL week (Thu–Wed)">« Past week</button>
                <button onClick={goToPrevDay}>‹ Prev day</button>
                <button onClick={resetToToday} aria-pressed={isToday}>Today</button>
                <button onClick={goToNextDay}>Next day ›</button>
                <button onClick={goToFutureWeek} title="NFL week (Thu–Wed)">Future week »</button>
              </nav>
              <div className="range">
                <div className="seg">
                  <button onClick={() => setViewMode('daily')} aria-pressed={viewMode === 'daily'}>Daily</button>
                  <button onClick={() => setViewMode('weekly')} aria-pressed={viewMode === 'weekly'}>Weekly</button>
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
            <TeamView standings={standings} favIds={favIds} favId={favId} onView={setViewId} onSetFavs={setFavs} schedule={schedule}
              weekCard={favGameThisWeek ? <GameCard game={favGameThisWeek} mine favIds={favIds} onClick={() => openGame(favGameThisWeek.id)} /> : null} />
          ) : (
            <>
              <div className="view-title"><h2>{displayLabel}</h2>{subtitle && <p>{subtitle}</p>}</div>
              {isLoading ? (
                <div className="grid">{[...Array(6)].map((_, i) => <div key={i} className="skel" />)}</div>
              ) : games.length > 0 ? (
                groups.map(([name, list]) => (
                  <section key={name} className="group">
                    <h3 className="group-h">{name} <span className="cnt">{list.length}</span></h3>
                    <div className="grid">
                      {list.map(game => <GameCard key={game.id} game={game} mine={isMine(game)} favIds={favIds} onClick={() => openGame(game.id)} />)}
                    </div>
                  </section>
                ))
              ) : (
                <div className="empty">
                  <h4>No games scheduled</h4>
                  <p>There are no games scheduled for this {viewMode === 'daily' ? 'day' : 'week'}. Try moving to a different week or day.</p>
                  <button onClick={resetToToday}>Jump to current week</button>
                </div>
              )}
            </>
          )}
        </div>
        <aside>
          <MyTeamPanel standings={standings} favIds={favIds} favId={favId} onView={setViewId} schedule={schedule} onOpen={() => pickView('team')} />
          <StandingsPanel standings={standings} favIds={favIds} conf={conf} onConf={setConf} />
        </aside>
      </main>
      <footer className="note wrap">Scores, schedules, standings and lines from ESPN. Kickoff times in your time zone. The board refreshes every 30 seconds while a game is live.</footer>

      {selectedGame && <GameDetail game={selectedGame} onClose={() => setSelectedGameId(null)} />}
    </div>
  );
}

export default App;
