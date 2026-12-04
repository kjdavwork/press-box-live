import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Conference, Game, GameDetailData, GameStatus, ScheduleEntry, Standings } from './types';
import { fetchGameDetail, fetchScoreboard, fetchStandings, fetchTeamSchedule } from './services/espnService';
import { isLive, liveState, stateOrder } from './utils/games';
import { addDays, formatDayButton, formatDayHeading } from './utils/date';
import GameCard from './components/GameCard';
import GameDetail from './components/GameDetail';
import TeamLogo from './components/TeamLogo';
import { readFavList } from './components/FavBar';
import TeamView from './components/TeamView';
import { MyTeamMini, StandingsPanel } from './components/SidePanels';


// Opened through Press Box Live's front door (:3016/<sport>/): show a way back to
// its front page. Hidden on the app's own port, where it looks as it always has.
const UNDER_PRESS_BOX = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)\//.test(window.location.pathname);

type View = 'games' | 'team';
const FAV_KEY = 'hardwood-live.fav';
const VIEW_KEY = 'hardwood-live.view';

// Storage can be unavailable (private windows, blocked site data): then
// nothing is remembered and the app starts on Games with no favorite.
const readStored = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* not remembered */ } };

const LIVE_POLL_MS = 30_000;
const IDLE_POLL_MS = 60_000;
const MAX_BACKOFF_MS = 120_000;
const PRE_GAME_DETAIL_TTL_MS = 10 * 60_000; // odds/injuries for upcoming games
const STANDINGS_TTL_MS = 10 * 60_000;
const DETAIL_CONCURRENCY = 4;

/** "2026-27", from the day being shown (the season starts in October). */
const seasonLabel = (dayKey: string): string => {
  const y = Number(dayKey.slice(0, 4)), m = Number(dayKey.slice(4, 6));
  const start = m >= 7 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};

/** Run `fn` over `items`, at most `n` at a time. */
const pooled = async <T,>(items: T[], n: number, fn: (t: T) => Promise<void>) => {
  const queue = [...items];
  await Promise.all(Array.from({ length: Math.min(n, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift() as T);
  }));
};

function App() {
  const [view, setView] = useState<View>(() => (readStored(VIEW_KEY) === 'team' ? 'team' : 'games'));
  // Up to 5 favorites (a JSON list; the old single id reads as one); the first
  // is the main team. My Team shows the main team until another is tapped.
  const [favIds, setFavIds] = useState<string[]>(() => readFavList(readStored(FAV_KEY)));
  const [viewId, setViewId] = useState<string | null>(null);
  const favId = viewId && favIds.includes(viewId) ? viewId : favIds[0] ?? null;
  const mainId = favIds[0] ?? null;
  const [games, setGames] = useState<Game[]>([]);
  // ESPN's current day, learned from the date-less fetch.
  const [currentDay, setCurrentDay] = useState<string | null>(null);
  // The day being viewed; null means "ESPN's current day".
  const [viewedDay, setViewedDay] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, GameDetailData>>({});
  const [detailTried, setDetailTried] = useState<Record<string, boolean>>({});
  const [standings, setStandings] = useState<Standings | null | undefined>(undefined);
  const [schedule, setSchedule] = useState<ScheduleEntry[] | null | undefined>(undefined);
  const [confPick, setConfPick] = useState<Conference | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  // Re-render clock for notice windows (45s / until play resumes).
  const [now, setNow] = useState(() => Date.now());

  // Press Box Live's tiles link here as `#game-<id>`: open that game once it's on the board.
  const [linkedGame, setLinkedGame] = useState<string | null>(() => /^#game-(\d+)$/.exec(window.location.hash)?.[1] ?? null);
  useEffect(() => {
    const onHash = () => { const id = /^#game-(\d+)$/.exec(window.location.hash)?.[1]; if (id) setLinkedGame(id); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  useEffect(() => {
    if (!linkedGame || !games.some(g => g.id === linkedGame)) return;
    setSelectedId(linkedGame);
    setLinkedGame(null);
    history.replaceState(null, '', window.location.pathname + window.location.search);
  }, [linkedGame, games]);

  const isToday = viewedDay === null || viewedDay === currentDay;
  const shownDay = viewedDay ?? currentDay;

  // Refs so the loaders read the latest values without being effect
  // dependencies (Gridiron Live V22's stale-closure lesson).
  const gamesRef = useRef<Game[]>([]);
  const detailsRef = useRef<Record<string, GameDetailData>>({});
  detailsRef.current = details;
  const viewKey = viewedDay ?? 'today';
  const latestViewKeyRef = useRef(viewKey);
  latestViewKeyRef.current = viewKey;

  const loadDetail = useCallback(async (id: string) => {
    const d = await fetchGameDetail(id);
    if (d) setDetails(prev => ({ ...prev, [id]: d }));  // a failed fetch keeps what's there
    setDetailTried(prev => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  /**
   * Summaries the board needs: every live game (timeouts, fouls, notices) on
   * each refresh, and upcoming games (the line on the card) at most
   * every 10 minutes. Finals use the scoreboard's own leaders.
   */
  const refreshDetails = useCallback(async (list: Game[]) => {
    const t = Date.now();
    const ids = list.filter(g => isLive(g)
      || (g.status === GameStatus.SCHEDULED && (t - (detailsRef.current[g.id]?.fetchedAt ?? 0)) > PRE_GAME_DETAIL_TTL_MS))
      .map(g => g.id);
    await pooled(ids, DETAIL_CONCURRENCY, loadDetail);
  }, [loadDetail]);

  const loadBoard = useCallback(async (isBackgroundRefresh = false): Promise<{ games: Game[]; ok: boolean }> => {
    // Only real navigation shows the skeleton (Gridiron Live V16).
    if (!isBackgroundRefresh) setIsLoading(true);
    const result = await fetchScoreboard(viewedDay ?? undefined);
    // The user moved to another day while this was in flight — drop it.
    if (latestViewKeyRef.current !== viewKey) return { games: gamesRef.current, ok: true };

    let next: Game[] = result ? result.games : [];
    if (isBackgroundRefresh) {
      // Gridiron Live V28: a background poll may update or add games but
      // never take one off the board. A failed fetch keeps the whole list.
      const previous = gamesRef.current;
      if (!result) next = previous;
      else {
        const fresh = new Set(result.games.map(g => g.id));
        const retained = previous.filter(g => !fresh.has(g.id));
        if (retained.length) {
          console.warn('[Dashboard] Keeping games missing from refresh:', retained.map(g => g.id));
          next = [...result.games, ...retained];
        }
      }
    }
    if (result) {
      setLastUpdate(new Date());
      if (!viewedDay) setCurrentDay(result.dayKey);
    }
    setLoadFailed(!result && !isBackgroundRefresh);
    gamesRef.current = next;
    setGames(next);
    setIsLoading(false);
    await refreshDetails(next);
    return { games: next, ok: !!result };
  }, [viewedDay, viewKey, refreshDetails]);

  // Self-rescheduling poll (Gridiron Live V22) for today's board: 30s while
  // anything is live, 60s otherwise. From the NHL app: twice as slow while
  // the tab is hidden, back off on errors (30s → 60s → 120s), and refresh
  // two seconds after the tab comes back. Other days load once.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let failures = 0;
    let lastGames: Game[] = [];
    const delayFor = () => {
      let d = failures ? Math.min(MAX_BACKOFF_MS, LIVE_POLL_MS * 2 ** failures) : lastGames.some(isLive) ? LIVE_POLL_MS : IDLE_POLL_MS;
      if (document.hidden) d *= 2;
      return d;
    };
    const plan = (ms: number) => {
      if (cancelled || viewedDay) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const r = await loadBoard(true);
        lastGames = r.games;
        failures = r.ok ? 0 : failures + 1;
        plan(delayFor());
      }, ms);
    };
    loadBoard().then(r => { lastGames = r.games; plan(delayFor()); });
    const onVisible = () => { if (!document.hidden) plan(2000); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadBoard, viewedDay]);

  // Notice windows are time-based, so re-render every 5s while anything is live.
  const anyLive = games.some(isLive);
  useEffect(() => {
    if (!anyLive) return;
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, [anyLive]);

  // Standings: on load, then every 10 minutes.
  useEffect(() => {
    const load = () => fetchStandings().then(s => setStandings(prev => s ?? (prev === undefined ? null : prev)));
    load();
    const t = setInterval(load, STANDINGS_TTL_MS);
    return () => clearInterval(t);
  }, []);

  // The favorite's season schedule, for My Team.
  useEffect(() => {
    if (!favId) { setSchedule(undefined); return; }
    let cancelled = false;
    setSchedule(undefined);
    fetchTeamSchedule(favId).then(s => { if (!cancelled) setSchedule(s); });
    return () => { cancelled = true; };
  }, [favId]);

  // Opening a game that isn't refreshed by the board (final, another day) fetches its summary once.
  useEffect(() => {
    if (!selectedId) return;
    const g = gamesRef.current.find(x => x.id === selectedId);
    if (g && !isLive(g)) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const setFavs = (ids: string[]) => { setFavIds(ids); setConfPick(null); store(FAV_KEY, JSON.stringify(ids)); };
  const pickView = (v: View) => { setView(v); store(VIEW_KEY, v); };
  const goToDay = (key: string) => { setSelectedId(null); setViewedDay(key === currentDay ? null : key); };

  const conference: Conference = confPick ?? (mainId ? standings?.teams[mainId]?.conference : undefined) ?? 'East';
  const favTeam = mainId ? standings?.teams[mainId] : undefined;

  const groups = useMemo(() => {
    const sorted = [...games].sort((a, b) => stateOrder(a) - stateOrder(b) || new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
    const mine = sorted.filter(g => favIds.includes(g.home.id) || favIds.includes(g.away.id));
    const rest = sorted.filter(g => !mine.includes(g));
    const out: { key: string; title: string; games: Game[] }[] = [];
    if (mine.length) out.push({ key: 'mine', title: favIds.length > 1 ? 'My Teams' : 'My Team', games: mine });
    const live = rest.filter(isLive), pre = rest.filter(g => g.status === GameStatus.SCHEDULED), done = rest.filter(g => !isLive(g) && g.status !== GameStatus.SCHEDULED);
    if (live.length) out.push({ key: 'live', title: 'Live', games: live });
    if (pre.length) out.push({ key: 'pre', title: 'Upcoming', games: pre });
    if (done.length) out.push({ key: 'post', title: 'Final', games: done });
    return out;
  }, [games, favIds]);

  const card = (g: Game) => (
    <GameCard key={g.id} game={g} detail={details[g.id]} live={liveState(g, details[g.id], now)} favIds={favIds} onClick={() => setSelectedId(g.id)} />
  );
  const favToday = isToday && favId ? games.find(g => g.home.id === favId || g.away.id === favId) : undefined;
  const nextFavGame = schedule?.find(e => e.state !== 'post');
  const selected = games.find(g => g.id === selectedId);
  const closeDetail = useCallback(() => setSelectedId(null), []);
  const nLive = games.filter(isLive).length;

  return (
    <>
      {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}
      <header className="top">
        <div className="wrap">
          <div className="head-row">
            <div className="brand">
              <h1>Hardwood <b>Live</b></h1>
              <span className="season">{shownDay ? `${seasonLabel(shownDay)} Season` : 'Loading…'}</span>
            </div>
            <span className="sync">{lastUpdate ? `Updated ${lastUpdate.toLocaleTimeString()}` : ''}</span>
            <div className="seg" role="group" aria-label="View">
              <button aria-pressed={view === 'games'} onClick={() => pickView('games')}>Games</button>
              <button aria-pressed={view === 'team'} onClick={() => pickView('team')}>
                {favTeam && <TeamLogo abbreviation={favTeam.abbreviation} logo={favTeam.logo} size="xs" />}My Team
              </button>
            </div>
          </div>
          {view === 'games' && (
            <nav className="daynav" aria-label="Day">
              <button disabled={!shownDay} onClick={() => shownDay && goToDay(addDays(shownDay, -1))}>◀ {shownDay ? formatDayButton(addDays(shownDay, -1)) : 'Prev'}</button>
              <button aria-pressed={isToday} disabled={isToday} onClick={() => goToDay(currentDay ?? '')}>{currentDay ? `Today · ${formatDayButton(currentDay)}` : 'Today'}</button>
              <button disabled={!shownDay} onClick={() => shownDay && goToDay(addDays(shownDay, 1))}>{shownDay ? formatDayButton(addDays(shownDay, 1)) : 'Next'} ▶</button>
            </nav>
          )}
        </div>
      </header>

      <main className="wrap">
        <div className="layout">
          <section aria-live="polite">
            {view === 'team' ? (
              <TeamView standings={standings} favId={favId} favIds={favIds} onView={setViewId} onSetFavs={setFavs} schedule={schedule} todayCard={favToday ? card(favToday) : null} />
            ) : (
              <>
                <div className="view-title">
                  <h2>{shownDay ? formatDayHeading(shownDay) : 'Today'}</h2>
                  {!isLoading && <p>{games.length} game{games.length === 1 ? '' : 's'}{nLive ? ` · ${nLive} in progress` : ''}</p>}
                </div>
                {isLoading ? (
                  <div className="grid">{[...Array(6)].map((_, i) => <div key={i} className="card-skeleton" />)}</div>
                ) : loadFailed ? (
                  <div className="empty">
                    <h4>Couldn't reach ESPN</h4>
                    <p>The scoreboard didn't load. Check your connection and try again.</p>
                    <button onClick={() => loadBoard()}>Try again</button>
                  </div>
                ) : groups.length === 0 ? (
                  <div className="empty">
                    <h4>No games this day</h4>
                    <p>Try the day before or after.</p>
                    {!isToday && <button onClick={() => goToDay(currentDay ?? '')}>Back to today</button>}
                  </div>
                ) : groups.map(group => (
                  <div className="group" key={group.key}>
                    <h3 className="group-h">{group.title} <span className="cnt">{group.games.length}</span></h3>
                    <div className="grid">{group.games.map(card)}</div>
                  </div>
                ))}
              </>
            )}
          </section>
          <aside>
            {view === 'games' && (favId
              ? <MyTeamMini standings={standings} favId={favId} favIds={favIds} onView={setViewId} todayGame={favToday} nextGame={nextFavGame} onOpen={() => pickView('team')} />
              : (
                <div className="panel">
                  <div className="panel-h"><h3>My Team</h3></div>
                  <div className="mini"><span className="muted">Pick up to 5 teams to pin their games to the top and follow their seasons.</span>
                    <button className="linkbtn" onClick={() => pickView('team')}>Pick teams ▶</button></div>
                </div>
              ))}
            <StandingsPanel standings={standings} conference={conference} onConference={setConfPick} favIds={favIds} />
          </aside>
        </div>
      </main>

      {selected && (
        <GameDetail game={selected} detail={details[selected.id]} detailLoaded={!!detailTried[selected.id]}
          live={liveState(selected, details[selected.id], now)} favIds={favIds} onClose={closeDetail} />
      )}
    </>
  );
}

export default App;
