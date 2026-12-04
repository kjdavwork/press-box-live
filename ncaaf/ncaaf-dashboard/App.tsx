import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FbsTeam, Game, Rankings, Scoreboard, TeamSchedule } from './types';
import { CONFERENCES, conferenceById, fetchFbsTeams, fetchRankings, fetchScoreboard, fetchTeamSchedule } from './services/espnService';
import {
  BoardFilter, filterGames, groupByConference, groupByDay, groupForConference, isConferenceGame, isLive,
} from './utils/games';
import { formatDisplayDate } from './utils/date';
import GameCard from './components/GameCard';
import GameDetail from './components/GameDetail';
import { RankingsPanel, StandingsPanel } from './components/SidePanels';
import TeamView, { MyTeamMini } from './components/TeamView';
import { readFavList } from './components/FavBar';


// Opened through Press Box Live's front door (:3016/<sport>/): show a way back to
// its front page. Hidden on the app's own port, where it looks as it always has.
const UNDER_PRESS_BOX = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)\//.test(window.location.pathname);

const FILTER_STORAGE_KEY = 'ncaaf-live.filter';
// My Team (V6): the favorite (ESPN team id) and the view, kept in the browser.
const FAV_KEY = 'ncaaf-live.fav';
const VIEW_KEY = 'ncaaf-live.view';
const readStored = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const store = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* not remembered */ } };
const TEAM_TTL_MS = 10 * 60_000;

// Top 25 is the default (agreed 2026-11-07). A conference picked last time
// in this browser is remembered. Storage can be unavailable (private
// windows, blocked site data) — then it's always Top 25.
const readStoredFilter = (): BoardFilter => {
  try {
    const f = localStorage.getItem(FILTER_STORAGE_KEY);
    if (f === 'top25' || f === 'all' || CONFERENCES.some(c => c.id === f)) return f as BoardFilter;
  } catch { /* fall through */ }
  return 'top25';
};

interface WeekRef { season: number; week: number }

function App() {
  const [view, setView] = useState<'games' | 'team'>(() => (readStored(VIEW_KEY) === 'team' ? 'team' : 'games'));
  // V8: up to 5 favorites (a JSON list; the old single id reads as one); the
  // first is the main team. My Team shows the main team until another is tapped.
  const [favIds, setFavIds] = useState<string[]>(() => readFavList(readStored(FAV_KEY)));
  const [viewId, setViewId] = useState<string | null>(null);
  const favId = viewId && favIds.includes(viewId) ? viewId : favIds[0] ?? null;
  const [teams, setTeams] = useState<FbsTeam[] | null | undefined>(undefined);
  const [schedule, setSchedule] = useState<TeamSchedule | null | undefined>(undefined);
  const [filter, setFilter] = useState<BoardFilter>(readStoredFilter);
  const [board, setBoard] = useState<Scoreboard | null>(null);
  const [games, setGames] = useState<Game[]>([]);
  // The week ESPN calls current, learned from the first (week-less) fetch.
  const [currentWeek, setCurrentWeek] = useState<WeekRef | null>(null);
  // The week being viewed; null means "whatever is current".
  const [viewedWeek, setViewedWeek] = useState<WeekRef | null>(null);
  // undefined while loading, null if the fetch failed.
  const [rankings, setRankings] = useState<Rankings | null | undefined>(undefined);
  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const isCurrentWeek = !viewedWeek
    || (!!currentWeek && viewedWeek.season === currentWeek.season && viewedWeek.week === currentWeek.week);

  // Refs (not state) so loadBoard can read the latest values without them
  // being effect dependencies — the NFL app's stale-closure lesson (V22).
  const gamesRef = useRef<Game[]>([]);
  const viewKey = viewedWeek ? `${viewedWeek.season}-${viewedWeek.week}` : 'current';
  const latestViewKeyRef = useRef(viewKey);
  latestViewKeyRef.current = viewKey;

  const loadBoard = useCallback(async (isBackgroundRefresh = false): Promise<Game[]> => {
    // Only a real navigation shows the skeleton grid; background polls
    // update in place (NFL V16 — an unconditional skeleton reads as a blink).
    if (!isBackgroundRefresh) setIsLoading(true);
    const result = await fetchScoreboard(viewedWeek ?? undefined);
    // The user moved to another week while this was in flight — drop it.
    if (latestViewKeyRef.current !== viewKey) return gamesRef.current;

    let next: Game[] = result ? result.games : [];
    if (isBackgroundRefresh) {
      // NFL V28 hardening: a background poll may update or add games but
      // never take one off the board. A failed fetch (null) keeps the whole
      // list; a game missing from the response keeps its last state.
      const previous = gamesRef.current;
      if (!result) {
        next = previous;
      } else {
        const fresh = new Set(result.games.map(g => g.id));
        const retained = previous.filter(g => !fresh.has(g.id));
        if (retained.length > 0) {
          console.warn('[Dashboard] Keeping games missing from refresh:', retained.map(g => g.id));
          next = [...result.games, ...retained];
        }
      }
    }

    if (result) {
      setBoard(result);
      setLastUpdate(new Date());
      if (!viewedWeek) setCurrentWeek({ season: result.season, week: result.week });
    }
    setLoadFailed(!result && !isBackgroundRefresh);
    gamesRef.current = next;
    setGames(next);
    setIsLoading(false);
    return next;
  }, [viewedWeek, viewKey]);

  // Self-rescheduling poll (NFL V22): each fetch's own result picks the next
  // delay — 30s while anything is live, 60s otherwise. Only the current
  // week polls; past and future weeks don't change minute to minute.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleNext = (latest: Game[]) => {
      if (cancelled || !isCurrentWeek) return;
      timer = setTimeout(async () => {
        const fresh = await loadBoard(true);
        scheduleNext(fresh);
      }, latest.some(isLive) ? 30000 : 60000);
    };
    loadBoard().then(scheduleNext);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [loadBoard, isCurrentWeek]);

  // Rankings change weekly (committee on Tuesday night, AP and Coaches on
  // Sunday), so a screen left open re-checks every 15 minutes. A failed
  // refresh keeps what's on screen.
  useEffect(() => {
    let cancelled = false;
    const load = (first: boolean) => fetchRankings().then(r => {
      if (cancelled) return;
      if (r || first) setRankings(r);
    });
    load(true);
    const timer = setInterval(() => load(false), 15 * 60 * 1000);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);

  // FBS teams (for the picker and My Team), on load and every 10 minutes.
  useEffect(() => {
    let cancelled = false;
    const load = () => fetchFbsTeams().then(t => { if (!cancelled) setTeams(prev => t ?? (prev === undefined ? null : prev)); });
    load();
    const timer = setInterval(load, TEAM_TTL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, []);
  // The favorite's season, on pick and every 10 minutes.
  useEffect(() => {
    if (!favId) { setSchedule(undefined); return; }
    let cancelled = false;
    setSchedule(undefined);
    const load = () => fetchTeamSchedule(favId).then(s => { if (!cancelled) setSchedule(prev => s ?? (prev === undefined ? null : prev)); });
    load();
    const timer = setInterval(load, TEAM_TTL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [favId]);
  const setFavs = (ids: string[]) => { setFavIds(ids); store(FAV_KEY, JSON.stringify(ids)); };
  const pickView = (v: 'games' | 'team') => { setView(v); store(VIEW_KEY, v); window.scrollTo(0, 0); };
  const isMine = (g: Game) => favIds.includes(g.home.id) || favIds.includes(g.away.id);
  const favGame = games.find(g => !!favId && (g.home.id === favId || g.away.id === favId));

  const pickFilter = (f: BoardFilter) => {
    setFilter(f);
    try { localStorage.setItem(FILTER_STORAGE_KEY, f); } catch { /* not remembered */ }
  };

  const shownWeek: WeekRef | null = viewedWeek ?? currentWeek;
  const weeks = board?.weeks ?? [];
  const hasWeek = (w: number) => weeks.some(x => x.week === w);
  const goToWeek = (w: number) => {
    if (!shownWeek) return;
    setSelectedGameId(null);
    setViewedWeek({ season: shownWeek.season, week: w });
  };
  const goToCurrent = () => {
    setSelectedGameId(null);
    setViewedWeek(null);
  };

  const visible = useMemo(() => filterGames(games, filter), [games, filter]);
  const groups = useMemo(() => {
    const base = filter === 'top25' ? groupByDay(visible, true) : filter === 'all' ? groupByConference(visible) : groupForConference(visible, filter);
    // The favorite's game on top, whatever the filter (and still in its usual group).
    const mine = games.filter(g => favIds.includes(g.home.id) || favIds.includes(g.away.id));
    return mine.length ? [{ key: 'mine', title: favIds.length > 1 ? 'My Teams' : 'My Team', games: mine }, ...base] : base;
  }, [visible, filter, games, favIds]);

  const conf = filter !== 'top25' && filter !== 'all' ? conferenceById(filter) : undefined;
  const title = filter === 'top25' ? 'Top 25' : filter === 'all' ? 'All FBS' : conf?.name ?? '';
  const subtitle = (() => {
    if (filter === 'top25') return `${visible.length} game${visible.length === 1 ? '' : 's'} with a ranked team, ranked matchups first`;
    if (filter === 'all') return `${visible.length} games, grouped by conference`;
    const cg = visible.filter(isConferenceGame).length;
    return `${cg} conference game${cg === 1 ? '' : 's'} · ${visible.length - cg} non-conference`;
  })();

  const kickoffs = games.map(g => new Date(g.startTime).getTime()).filter(n => !Number.isNaN(n));
  const range = kickoffs.length
    ? `${formatDisplayDate(new Date(Math.min(...kickoffs)))} - ${formatDisplayDate(new Date(Math.max(...kickoffs)))}`
    : '';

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

  const selectedGame = games.find(g => g.id === selectedGameId);
  const closeDetail = useCallback(() => setSelectedGameId(null), []);

  const chip = (f: BoardFilter, label: string, extraClass = '') => {
    const list = filterGames(games, f);
    return (
      <button key={f} className={`chip ${extraClass}`} aria-pressed={filter === f} onClick={() => pickFilter(f)}>
        {list.some(isLive) && <span className="ld" title="Games in progress" />}
        {label}
        <span className="n">{list.length}</span>
      </button>
    );
  };

  return (
    <>
      {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}
      <header className="top">
        <div className="wrap">
          <div className="head-row">
            <div className="brand">
              <h1>NCAAF <b>LIVE</b></h1>
              <span className="season">
                {shownWeek ? `${shownWeek.season} Season · Week ${shownWeek.week}` : 'Loading season…'}
              </span>
            </div>
            <span className="sync">{lastUpdate ? `Updated ${lastUpdate.toLocaleTimeString()}` : ''}</span>
            <div className="seg" role="group" aria-label="View">
              <button aria-pressed={view === 'games'} onClick={() => pickView('games')}>Games</button>
              <button aria-pressed={view === 'team'} onClick={() => pickView('team')}>My Team</button>
            </div>
            <div className="seg" role="group" aria-label="Division">
              <button aria-pressed="true">FBS</button>
              <button disabled title="FCS comes in v2">FCS<small>v2</small></button>
            </div>
          </div>
          <nav className="weeknav" aria-label="Week">
            <button disabled={!shownWeek || !hasWeek(shownWeek.week - 1)} onClick={() => shownWeek && goToWeek(shownWeek.week - 1)}>
              ◀ {shownWeek && hasWeek(shownWeek.week - 1) ? `Week ${shownWeek.week - 1}` : 'Prev'}
            </button>
            <button className="cur" aria-current="true">{shownWeek ? `Week ${shownWeek.week}` : 'Week'}</button>
            <button disabled={!shownWeek || !hasWeek(shownWeek.week + 1)} onClick={() => shownWeek && goToWeek(shownWeek.week + 1)}>
              {shownWeek && hasWeek(shownWeek.week + 1) ? `Week ${shownWeek.week + 1}` : 'Next'} ▶
            </button>
            <button disabled={isCurrentWeek} onClick={goToCurrent}>This Week</button>
            {range && <span className="range">RANGE: {range}</span>}
          </nav>
        </div>
      </header>

      <main className="wrap">
        {view === 'team' ? (
          <div className="team-view">
            <TeamView teams={teams} favId={favId} favIds={favIds} onView={setViewId} onSetFavs={setFavs} schedule={schedule} rankings={rankings}
              weekCard={favGame ? <GameCard game={favGame} mine onClick={() => setSelectedGameId(favGame.id)} /> : null} />
          </div>
        ) : (<>
        <div className="rail" role="group" aria-label="Filter by conference">
          {chip('top25', '★ Top 25')}
          {chip('all', 'All FBS')}
          {CONFERENCES.map((c, i) => chip(c.id, c.name, i === 0 ? 'sep' : ''))}
        </div>

        <div className="layout">
          <section aria-live="polite">
            <div className="view-title">
              <h2>{title}</h2>
              {!isLoading && <p>{subtitle}</p>}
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
                <h4>No {title} games this week</h4>
                <p>
                  {filter === '15'
                    ? 'The MAC plays most of its November games on weeknights, so try the previous or next week.'
                    : 'Try another conference, or move to a different week.'}
                </p>
                {!isCurrentWeek && <button onClick={goToCurrent}>Jump to This Week</button>}
              </div>
            ) : (
              groups.map(group => (
                <div className="group" key={group.key}>
                  <h3 className="group-h">{group.title} <span className="cnt">{group.games.length}</span></h3>
                  <div className="grid">
                    {group.games.map(g => <GameCard key={g.id} game={g} mine={isMine(g)} onClick={() => setSelectedGameId(g.id)} />)}
                  </div>
                </div>
              ))
            )}
          </section>

          <aside>
            {favId ? <MyTeamMini teams={teams} favId={favId} favIds={favIds} onView={setViewId} schedule={schedule} rankings={rankings} onOpen={() => pickView('team')} />
              : teams && <div className="panel"><div className="panel-h"><h3>My Team</h3></div><p className="panel-note">Pick up to 5 teams to pin their games to the top and follow their seasons. <button className="linkbtn" onClick={() => pickView('team')}>Pick teams ▶</button></p></div>}
            {conf && shownWeek
              ? <StandingsPanel conferenceId={conf.id} season={shownWeek.season} />
              : <RankingsPanel rankings={rankings} games={games} week={shownWeek?.week ?? 0} />}
          </aside>
        </div>
        </>)}
      </main>

      {selectedGame && <GameDetail game={selectedGame} onClose={closeDetail} />}
    </>
  );
}

export default App;
