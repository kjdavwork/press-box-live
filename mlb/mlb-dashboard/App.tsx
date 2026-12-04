import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Game, GameDetailData, GameStatus, ScheduleEntry, Standings } from './types';
import { fetchGameDetail, fetchScoreboard, fetchStandings, fetchTeamSchedule, fetchTeams } from './services/espnService';
import { isLive, stateOrder } from './utils/baseball';
import { addDays, formatDayButton, formatDayHeading } from './utils/date';
import GameCard from './components/GameCard';
import GameDetail from './components/GameDetail';
import TeamView from './components/TeamView';
import { readFavList } from './components/FavBar';
import { League, MyTeamMini, StMode, StandingsPanel } from './components/SidePanels';


// Opened through Press Box Live's front door (:3016/<sport>/): show a way back to
// its front page. Hidden on the app's own port, where it looks as it always has.
const UNDER_PRESS_BOX = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)\//.test(window.location.pathname);

type View = 'games' | 'team';
const FAV_KEY = 'diamond-live.fav';
const VIEW_KEY = 'diamond-live.view';

// Storage can be unavailable (private windows, blocked site data): then
// nothing is remembered and the app starts on Games with no favorite.
const readStored = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* not remembered */ } };

// Baseball moves a pitch at a time (about every 20 seconds), so the board
// refreshes every 30s while anything is live and 60s otherwise; an open live
// game every 15s. From the NHL app: twice as slow while the tab is hidden,
// back off on errors, refresh two seconds after the tab comes back.
const LIVE_POLL_MS = 30_000;
const IDLE_POLL_MS = 60_000;
const DETAIL_POLL_MS = 15_000;
const MAX_BACKOFF_MS = 120_000;
const STANDINGS_TTL_MS = 10 * 60_000;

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
  // The day being viewed; null means today.
  // `#day-YYYYMMDD` in the address opens that day.
  const [viewedDay, setViewedDay] = useState<string | null>(() => /^#day-(\d{8})$/.exec(location.hash)?.[1] ?? null);
  const [details, setDetails] = useState<Record<string, GameDetailData>>({});
  const [detailTried, setDetailTried] = useState<Record<string, boolean>>({});
  const [standings, setStandings] = useState<Standings | null | undefined>(undefined);
  const [schedule, setSchedule] = useState<ScheduleEntry[] | null | undefined>(undefined);
  const [leaguePick, setLeaguePick] = useState<League | null>(null);
  const [stMode, setStMode] = useState<StMode>('div');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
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
  const viewKey = viewedDay ?? 'today';
  const latestViewKeyRef = useRef(viewKey);
  latestViewKeyRef.current = viewKey;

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
          console.warn('[Diamond Live] Keeping games missing from refresh:', retained.map(g => g.id));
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
    return { games: next, ok: !!result };
  }, [viewedDay, viewKey]);

  // Self-rescheduling poll (Gridiron Live V22) for today's board. Other days load once.
  useEffect(() => {
    let cancelled = false, failures = 0, lastGames: Game[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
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
    return () => { cancelled = true; if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [loadBoard, viewedDay]);

  // The open game: its play-by-play, every 15s while it's live, once otherwise.
  const selected = games.find(g => g.id === selectedId);
  const selectedLive = !!selected && isLive(selected);
  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      const d = await fetchGameDetail(selectedId);
      if (cancelled) return;
      if (d) setDetails(prev => ({ ...prev, [selectedId]: d })); // a failed fetch keeps what's there
      setDetailTried(prev => ({ ...prev, [selectedId]: true }));
      if (selectedLive) timer = setTimeout(load, document.hidden ? DETAIL_POLL_MS * 2 : DETAIL_POLL_MS);
    };
    load();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [selectedId, selectedLive]);

  // "Delayed" for a game past its first-pitch time is time-based.
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  // Teams and standings: on load, then every 10 minutes.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const teams = (await fetchTeams()) || {};
      const s = await fetchStandings(teams);
      if (!cancelled) setStandings(prev => s ?? (prev === undefined ? null : prev));
    };
    load();
    const t = setInterval(load, STANDINGS_TTL_MS);
    return () => { cancelled = true; clearInterval(t); };
  }, []);

  // The favorite's season schedule, for My Team.
  const season = Number((shownDay || String(new Date().getFullYear())).slice(0, 4));
  const teamsReady = !!standings;
  useEffect(() => {
    if (!favId || !standings) { setSchedule(undefined); return; }
    let cancelled = false;
    setSchedule(undefined);
    fetchTeamSchedule(favId, standings.teams, season).then(s => { if (!cancelled) setSchedule(s); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [favId, teamsReady, season]);

  const setFavs = (ids: string[]) => { setFavIds(ids); setLeaguePick(null); store(FAV_KEY, JSON.stringify(ids)); };
  const pickView = (v: View) => { setView(v); store(VIEW_KEY, v); window.scrollTo(0, 0); };
  const goToDay = (key: string) => {
    setSelectedId(null);
    const day = key === currentDay ? null : key;
    setViewedDay(day);
    history.replaceState(null, '', day ? `#day-${day}` : location.pathname + location.search);
  };

  const favLeague = mainId && standings ? standings.divisions.find(d => d.rows.some(r => r.teamId === mainId))?.league : undefined;
  const league: League = leaguePick ?? favLeague ?? 'AL';

  const isMine = (g: Game) => favIds.includes(g.home.team.id) || favIds.includes(g.away.team.id);
  const groups = useMemo(() => {
    const sorted = [...games].sort((a, b) => stateOrder(a) - stateOrder(b) || Date.parse(a.startTime) - Date.parse(b.startTime));
    const mine = sorted.filter(isMine);
    const rest = sorted.filter(g => !mine.includes(g));
    const out: { key: string; title: string; games: Game[] }[] = [];
    if (mine.length) out.push({ key: 'mine', title: favIds.length > 1 ? 'My Teams' : 'My Team', games: mine });
    const live = rest.filter(isLive);
    const pre = rest.filter(g => g.status === GameStatus.SCHEDULED || g.status === GameStatus.DELAYED);
    const done = rest.filter(g => !live.includes(g) && !pre.includes(g));
    if (live.length) out.push({ key: 'live', title: 'Live', games: live });
    if (pre.length) out.push({ key: 'pre', title: 'Upcoming', games: pre });
    if (done.length) out.push({ key: 'post', title: 'Final', games: [...done].reverse() });
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [games, favIds]);

  const card = (g: Game) => (
    <GameCard key={g.id} game={g} detail={details[g.id]} now={now} mine={isMine(g)} onOpen={() => setSelectedId(g.id)} />
  );
  const favToday = isToday && favId ? games.find(g => g.home.team.id === favId || g.away.team.id === favId) : undefined;
  const nextFavGame = schedule?.find(e => e.state === 'pre' && !e.postponed && Date.parse(e.date) > Date.now());
  const closeDetail = useCallback(() => setSelectedId(null), []);
  const nLive = games.filter(isLive).length;

  return (
    <>
      {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}
      <header className="band">
        <div className="wrap band-row">
          <div className="brand"><b>Diamond <span>Live</span></b><small>MLB</small></div>
          <span className="updated">{lastUpdate ? `Updated ${lastUpdate.toLocaleTimeString()}` : ''}</span>
        </div>
      </header>
      <nav className="sub" aria-label="View and day">
        <div className="wrap sub-row">
          <div className="seg" role="group" aria-label="View">
            <button type="button" aria-pressed={view === 'games'} onClick={() => pickView('games')}>Games</button>
            <button type="button" aria-pressed={view === 'team'} onClick={() => pickView('team')}>My Team</button>
          </div>
          {view === 'games' && (
            <div className="days">
              <button type="button" disabled={!shownDay} onClick={() => shownDay && goToDay(addDays(shownDay, -1))}>◀ {shownDay ? formatDayButton(addDays(shownDay, -1)) : 'Prev'}</button>
              <button type="button" aria-pressed={isToday} disabled={isToday} onClick={() => goToDay(currentDay ?? '')}>{currentDay ? `Today · ${formatDayButton(currentDay)}` : 'Today'}</button>
              <button type="button" disabled={!shownDay} onClick={() => shownDay && goToDay(addDays(shownDay, 1))}>{shownDay ? formatDayButton(addDays(shownDay, 1)) : 'Next'} ▶</button>
            </div>
          )}
        </div>
      </nav>

      <main className="wrap layout">
        <section aria-live="polite" style={{ minWidth: 0 }}>
          {view === 'team' ? (
            <TeamView standings={standings} favId={favId} favIds={favIds} onView={setViewId} onSetFavs={setFavs} schedule={schedule} todayCard={favToday ? card(favToday) : null} />
          ) : (
            <>
              <div className="dayhead">
                <h1>{shownDay ? formatDayHeading(shownDay) : 'Today'}</h1>
                {!isLoading && <span className="muted">{games.length} game{games.length === 1 ? '' : 's'}{nLive ? ` · ${nLive} live` : ''}</span>}
              </div>
              {isLoading ? (
                <div className="grid">{[...Array(6)].map((_, i) => <div key={i} className="card-skeleton" />)}</div>
              ) : loadFailed ? (
                <div className="empty"><h4>Couldn’t reach ESPN</h4><p>The scoreboard didn’t load. Check your connection and try again.</p><button type="button" onClick={() => loadBoard()}>Try again</button></div>
              ) : groups.length === 0 ? (
                <div className="empty"><h4>No games this day</h4><p>Try another day. In the offseason, spring training starts in late February.</p>{!isToday && <button type="button" onClick={() => goToDay(currentDay ?? '')}>Back to today</button>}</div>
              ) : groups.map(group => (
                <section className="group" key={group.key}>
                  <h2>{group.title} <span className="ct">{group.games.length}</span></h2>
                  <div className="grid">{group.games.map(card)}</div>
                </section>
              ))}
            </>
          )}
        </section>
        <aside className="rail">
          {view === 'games' && (favId
            ? <MyTeamMini standings={standings} favId={favId} favIds={favIds} onView={setViewId} today={favToday} next={nextFavGame} onOpen={() => pickView('team')} />
            : <section className="panel"><div className="panel-h"><h3>My Team</h3></div><p className="note">Pick up to 5 teams to pin their games to the top and follow their seasons. <button type="button" className="linkbtn" onClick={() => pickView('team')}>Pick teams ▶</button></p></section>)}
          <StandingsPanel standings={standings} league={league} onLeague={setLeaguePick} mode={stMode} onMode={setStMode} favIds={favIds} />
        </aside>
      </main>

      {selected && <GameDetail key={selected.id} game={selected} detail={details[selected.id]} detailLoaded={!!detailTried[selected.id]} onClose={closeDetail} />}
    </>
  );
}

export default App;
