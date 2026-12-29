import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Board, Celebration, Notice, PastWinner, Tournament } from './types';
import { fetchBoard, fetchPastWinners, SCHEDULE_SPAN } from './services/espnService';
import { celebrationsFrom, detectNotices, projectedCut, seedNotices } from './utils/golf';
import { formatDateRange, formatEventDate, formatTimeZone, formatWeekday } from './utils/date';
import Leaderboard from './components/Leaderboard';
import Scorecard from './components/Scorecard';
import { CoursePanel, FeedPanel, nextEvent, PlayoffBanner, RECENT_MS, SchedulePanel } from './components/Panels';
import { AceCard, EagleBanner } from './components/Celebrations';
import { CupMatches, CupScoreCard, GlossaryPanel, LedgerPanel } from './components/CupView';
import { currentSession, detectCupNotices, fmtPts, seedCupNotices, teamName, toWin } from './utils/cup';


// Opened through Press Box Live's front door (:3016/<sport>/): show a way back to
// its front page. Hidden on the app's own port, where it looks as it always has.
const UNDER_PRESS_BOX = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)\//.test(window.location.pathname);

// Storage can be unavailable (private windows, blocked site data): then
// nothing is remembered and My Players starts empty.
const FAV_KEY = 'fairway-live.my-players';
const readFavorites = (): string[] | null => {
  try { const v = JSON.parse(localStorage.getItem(FAV_KEY) || 'null'); return Array.isArray(v) ? v.map(String) : null; } catch { return null; }
};
// V8: My Players holds up to 5 (like the team apps' favorites). A longer list
// saved earlier is kept; the empty stars are off until it's under 5.
const MAX_PLAYERS = 5;
const storeFavorites = (ids: string[]) => { try { localStorage.setItem(FAV_KEY, JSON.stringify(ids)); } catch { /* not remembered */ } };
// Celebrations on (default) or off, per browser.
const CEL_KEY = 'fairway-live.celebrations';
const readCelebrate = (): boolean => { try { return localStorage.getItem(CEL_KEY) !== 'off'; } catch { return true; } };
const storeCelebrate = (on: boolean) => { try { localStorage.setItem(CEL_KEY, on ? 'on' : 'off'); } catch { /* not remembered */ } };
/** How long a row flashes and counts down after a celebration. */
const FLASH_MS = 5000;

// Golf scores change a hole at a time (a group plays a hole in ~14 minutes),
// so a minute is plenty while play is on; 5 minutes otherwise. From the NHL
// app: twice as slow while the tab is hidden, back off on errors, refresh
// two seconds after the tab comes back.
const LIVE_POLL_MS = 60_000;
const IDLE_POLL_MS = 5 * 60_000;
const MAX_BACKOFF_MS = 5 * 60_000;
const MAX_NOTICES = 120;

type Pane = 'board' | 'feed' | 'course' | 'sched';

/**
 * Gridiron Live V28's rule, for golf: a background refresh never takes a
 * player off the board. If ESPN briefly sends a shorter field for the same
 * event, the missing players keep their last known line.
 */
const mergeRefresh = (prev: Tournament | null, next: Tournament): Tournament => {
  if (!prev || prev.id !== next.id) return next;
  const fresh = new Set(next.players.map(p => p.id));
  const kept = prev.players.filter(p => !fresh.has(p.id));
  if (!kept.length) return next;
  console.warn('[Fairway Live] Keeping players missing from refresh:', kept.map(p => p.id));
  return { ...next, players: [...next.players, ...kept].sort((a, b) => a.sortOrder - b.sortOrder) };
};

function App() {
  const [board, setBoard] = useState<Board | null>(null);
  // null = ESPN's current event. `#event-<id>` in the address opens a specific one
  // (a past event, or a link from elsewhere).
  const [eventId, setEventId] = useState<string | null>(() => /^#event-(\d+)$/.exec(location.hash)?.[1] ?? null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [winners, setWinners] = useState<PastWinner[]>([]);
  const [favorites, setFavorites] = useState<string[]>(() => readFavorites() ?? []);
  const [find, setFind] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [pane, setPane] = useState<Pane>('board');
  const [now, setNow] = useState(() => Date.now());
  const [celebrate, setCelebrate] = useState(readCelebrate);
  const [flashes, setFlashes] = useState<Map<string, Celebration>>(() => new Map());
  const [ace, setAce] = useState<Celebration | null>(null);
  const [eagles, setEagles] = useState<Celebration[] | null>(null);
  // Team match play: the session tab picked; null follows the session being played.
  const [cupSession, setCupSession] = useState<number | null>(null);
  const celRef = useRef(celebrate);
  celRef.current = celebrate;

  const tournament = board?.tournament ?? null;
  const prevRef = useRef<Tournament | null>(null);
  const favRef = useRef(new Set(favorites));
  favRef.current = new Set(favorites);
  const eventKeyRef = useRef(eventId);
  eventKeyRef.current = eventId;

  const load = useCallback(async (background: boolean): Promise<{ ok: boolean; live: boolean }> => {
    const asked = eventId;
    const result = await fetchBoard(asked ?? undefined);
    if (eventKeyRef.current !== asked) return { ok: true, live: false }; // the user switched events meanwhile
    if (!result) {
      if (!background) setLoadFailed(true);
      return { ok: false, live: prevRef.current?.state === 'in' };
    }
    const merged = mergeRefresh(prevRef.current, result.tournament);
    const prev = prevRef.current;
    const t = Date.now();
    if (!prev || prev.id !== merged.id) setNotices(merged.cup ? seedCupNotices(merged) : seedNotices(merged));
    else {
      const fresh = merged.cup ? detectCupNotices(prev, merged, t) : detectNotices(prev, merged, t, favRef.current);
      if (fresh.length) setNotices(old => {
        const seen = new Set(old.map(n => n.id));
        return [...old, ...fresh.filter(n => !seen.has(n.id))].slice(-MAX_NOTICES);
      });
      // Celebrations only while the tab is in view: a banner for a putt from
      // an hour ago isn't a celebration. The chips and Live feed still show it.
      const cels = celRef.current && !document.hidden && !merged.cup ? celebrationsFrom(prev, merged, fresh) : [];
      if (cels.length) {
        setFlashes(old => { const m = new Map(old); cels.forEach(c => m.set(c.playerId, c)); return m; });
        const big = cels.find(c => c.kind === 'ace' || c.kind === 'albatross');
        if (big) setAce(big);
        const eg = cels.filter(c => c.kind === 'eagle');
        if (eg.length) setEagles(eg);
      }
    }
    prevRef.current = merged;
    setBoard({ ...result, tournament: merged });
    setLoadFailed(false);
    setLastUpdate(new Date(t));
    return { ok: true, live: merged.state === 'in' };
  }, [eventId]);

  useEffect(() => {
    // Opening an event from the Schedule panel: show its leaderboard from the top.
    const onHash = () => {
      const id = /^#event-(\d+)$/.exec(location.hash)?.[1] ?? null;
      setOpenId(null); setEventId(id); setFind(''); setPane('board');
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Self-rescheduling poll (Gridiron Live V22 / Hardwood Live).
  useEffect(() => {
    let cancelled = false, failures = 0, live = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const delay = () => {
      let d = failures ? Math.min(MAX_BACKOFF_MS, LIVE_POLL_MS * 2 ** failures) : live ? LIVE_POLL_MS : IDLE_POLL_MS;
      if (document.hidden) d *= 2;
      return d;
    };
    const plan = (ms: number) => {
      if (cancelled) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(async () => {
        const r = await load(true);
        failures = r.ok ? 0 : failures + 1;
        live = r.live;
        plan(delay());
      }, ms);
    };
    prevRef.current = null;
    load(false).then(r => { live = r.live; failures = r.ok ? 0 : 1; plan(delay()); });
    const onVisible = () => { if (!document.hidden) plan(2000); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { cancelled = true; if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, [load]);

  // Row flashes end after a few seconds.
  useEffect(() => {
    if (!flashes.size) return;
    const first = Math.min(...[...flashes.values()].map(c => c.at));
    const t = setTimeout(() => setFlashes(old => {
      const m = new Map(old), cutoff = Date.now() - FLASH_MS + 50;
      for (const [k, c] of m) if (c.at <= cutoff) m.delete(k);
      return m;
    }), Math.max(50, first + FLASH_MS - Date.now()));
    return () => clearTimeout(t);
  }, [flashes]);
  // A new event drops anything pending from the old one.
  useEffect(() => { setFlashes(new Map()); setAce(null); setEagles(null); setCupSession(null); }, [eventId]);

  const toggleCelebrate = (on: boolean) => {
    setCelebrate(on); storeCelebrate(on);
    if (!on) { setFlashes(new Map()); setAce(null); setEagles(null); }
  };
  const showPlayer = (id: string) => {
    setPane('board'); setFind('');
    requestAnimationFrame(() => document.getElementById(`row-${id}`)?.scrollIntoView({
      block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
  };

  // Notice chips and "new" marks are time-based.
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Winners of the last few events, once per event shown.
  const shownId = tournament?.id;
  const before = useMemo(() => {
    if (!board || !shownId) return [];
    const all = [...board.lastSeason, ...board.schedule];
    const i = all.findIndex(s => s.id === shownId);
    return (i >= 0 ? all.slice(0, i) : all.filter(s => Date.parse(s.end) < Date.now())).slice(-SCHEDULE_SPAN);
  }, [board, shownId]);
  // Changes with the event, or when last season's events arrive on a later refresh.
  const beforeKey = before.map(s => s.id).join();
  useEffect(() => {
    if (!board || !shownId) return;
    let cancelled = false;
    setWinners([]);
    fetchPastWinners(before).then(w => { if (!cancelled) setWinners(w); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownId, !!board, beforeKey]);

  const toggleFavorite = (id: string) => setFavorites(prev => {
    if (!prev.includes(id) && prev.length >= MAX_PLAYERS) return prev;
    const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
    storeFavorites(next);
    return next;
  });

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const chips = useMemo(() => {
    const m = new Map<string, Notice>();
    for (const n of notices) if (n.t != null && n.chip && n.playerId && now - n.t < RECENT_MS) m.set(n.playerId, n);
    return m;
  }, [notices, now]);
  const cut = tournament ? projectedCut(tournament) : null;
  const opened = tournament?.players.find(p => p.id === openId) || null;

  useEffect(() => {
    if (!openId) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpenId(null); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openId]);

  const statusPill = () => {
    if (!tournament) return null;
    const live = tournament.state === 'in';
    const cup = tournament.cup;
    const label = tournament.state === 'post' ? 'Final'
      : cup && tournament.state === 'in' ? `Live · ${cup.sessions[currentSession(cup)]?.name || 'In progress'}`
      : tournament.state === 'pre' ? `Starts ${formatEventDate(tournament.start)}`
      : tournament.players.some(p => p.playoff) ? 'Playoff'
      : tournament.detail || `Round ${tournament.round}`;
    return <span className={`pill ${live ? 'live' : tournament.state === 'post' ? 'final' : ''}`}>{label}</span>;
  };

  const t = tournament;
  // Above a finished leaderboard: what's on next.
  const upNext = board && t?.state === 'post' && eventId == null ? nextEvent(t, board.schedule, board.nextSeason, now) : null;
  return (
    <>
      {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}
      <header className="band">
        <div className="wrap band-row">
          <div className="brand"><b>Fairway <span>Live</span></b><small>PGA Tour</small></div>
          <div className="updated">{lastUpdate ? `Updated ${formatWeekday(lastUpdate)} ${formatTimeZone(lastUpdate)}` : ''}</div>
        </div>
      </header>

      <section className="tbar">
        <div className="wrap">
          <div className="tbar-row">
            <div className="tname">
              <h1>{t ? t.name : loadFailed ? 'Fairway Live' : 'Loading…'}</h1>
              {t && <p>{[t.course?.name, t.course?.location, `${formatEventDate(t.start)} – ${formatEventDate(t.end)}`].filter(Boolean).join(' · ')}</p>}
            </div>
            {t?.cup && (
              <div className="facts">
                <div className="fact"><span>Format</span><b>Team match play</b></div>
                <div className="fact optional"><span>Matches</span><b>{t.cup.total} · {t.cup.sessions.length} sessions</b></div>
                <div className="fact"><span>To win</span><b>{fmtPts(toWin(t.cup))}</b></div>
                {t.cup.holder && <div className="fact optional"><span>Holder</span><b>{teamName(t.cup.holder)} ({fmtPts(t.cup.total / 2)} retains)</b></div>}
                {t.tv.length > 0 && <div className="fact optional"><span>TV</span><b>{t.tv.join(', ')}</b></div>}
              </div>
            )}
            {t && !t.cup && (
              <div className="facts">
                {t.purse && <div className="fact"><span>Purse</span><b>{t.purse}</b></div>}
                {t.course && <div className="fact optional"><span>Par</span><b>{t.course.par}{t.course.yards ? ` · ${t.course.yards.toLocaleString('en-US')} yds` : ''}</b></div>}
                {t.tv.length > 0 && <div className="fact optional"><span>TV</span><b>{t.tv.join(', ')}</b></div>}
                {t.defending && <div className="fact optional"><span>Defending</span><b>{t.defending}</b></div>}
              </div>
            )}
          </div>
          {board && board.others.length > 0 && (
            <div className="events" role="group" aria-label="Event">
              {[{ id: t!.id, name: t!.name }, ...board.others].map(e => (
                <button type="button" key={e.id} aria-pressed={e.id === t!.id} onClick={() => { if (e.id !== t!.id) { setOpenId(null); setEventId(e.id); } }}>{e.name}</button>
              ))}
            </div>
          )}
          <nav className="panes" aria-label="Sections">
            {([['board', t?.cup ? 'Matches' : 'Leaderboard'], ['feed', 'Live'], ['course', 'Course'], ['sched', 'Schedule']] as [Pane, string][]).map(([k, l]) => (
              <button type="button" key={k} aria-pressed={pane === k} onClick={() => setPane(k)}>{l}</button>
            ))}
          </nav>
        </div>
      </section>

      <main className="wrap layout" data-pane={pane}>
        <div data-pane-id="board" className="board-col">
          {!t && loadFailed && <div className="panel empty-state"><b>Couldn’t load the leaderboard from ESPN.</b><p>The page tries again every few minutes. Check the connection, or reload.</p></div>}
          {!t && !loadFailed && <div className="panel empty-state"><p>Loading the leaderboard…</p></div>}
          {t && eventId != null && (
            <div className="past-note">
              <span>{t.state === 'post' ? 'A past event, opened from the schedule.' : 'Opened from the schedule.'}</span>
              <a href="#">Back to this week</a>
            </div>
          )}
          {upNext && (
            <div className="past-note"><span>Next: <b>{upNext.name}</b>, {formatDateRange(upNext.start, upNext.end, true)}</span></div>
          )}
          {t?.cup && <CupScoreCard tournament={t} cup={t.cup} />}
          {t?.cup && (
            <CupMatches tournament={t} cup={t.cup} session={cupSession ?? currentSession(t.cup)} onSession={setCupSession} pill={statusPill()} />
          )}
          {t && !t.cup && <PlayoffBanner tournament={t} />}
          {t && !t.cup && t.players.length === 0 && (
            <div className="panel empty-state">
              <b>The field for the {t.name} isn’t posted yet.</b>
              <p>Pairings and tee times usually appear on Tuesday or Wednesday. Play starts {formatEventDate(t.start)}{t.course ? ` at ${t.course.name}` : ''}.</p>
            </div>
          )}
          {t && !t.cup && t.players.length > 0 && (
            <section className="panel">
              <div className="panel-h">
                <h2>Leaderboard</h2>
                <div className="panel-h-r">
                  <div className="seg" role="group" aria-label="Celebrations for aces, eagles and My Players' birdies">
                    <span>Celebrations</span>
                    <button type="button" aria-pressed={celebrate} onClick={() => toggleCelebrate(true)}>On</button>
                    <button type="button" aria-pressed={!celebrate} onClick={() => toggleCelebrate(false)}>Off</button>
                  </div>
                  {statusPill()}
                </div>
              </div>
              <div className="board-tools">
                <input id="find" type="search" placeholder="Find a player" aria-label="Find a player" autoComplete="off"
                  value={find} onChange={e => setFind(e.target.value)} />
                <small>* started on the 10th tee · ☆ adds a player to My Players (up to 5)</small>
              </div>
              <Leaderboard tournament={t} cut={cut} favorites={favoriteSet} full={favorites.length >= MAX_PLAYERS} favoritesAreExamples={false} chips={chips} flashes={flashes}
                find={find} onToggleFavorite={toggleFavorite} onOpen={setOpenId} />
            </section>
          )}
        </div>
        {t && (
          <aside className="rail">
            <FeedPanel notices={notices} now={now} live={t.state === 'in'} cup={!!t.cup} />
            {t.cup && <LedgerPanel cup={t.cup} />}
            {t.cup && <GlossaryPanel />}
            <CoursePanel tournament={t} />
            {board && <SchedulePanel tournament={t} schedule={board.schedule} lastSeason={board.lastSeason} nextSeason={board.nextSeason} winners={winners} pastView={eventId != null} />}
          </aside>
        )}
      </main>

      {opened && t && <Scorecard key={opened.id} player={opened} tournament={t} onClose={() => setOpenId(null)}
        draw={(() => { const f = flashes.get(opened.id); return f && f.kind !== 'ace' && f.kind !== 'albatross' ? { round: f.round, hole: f.hole } : undefined; })()} />}
      {/* An ace card goes first; that refresh's eagles get their banner once it closes. */}
      {t && ace && <AceCard key={ace.id} c={ace} tournament={t} onClose={() => setAce(null)} />}
      {t && !ace && eagles && <EagleBanner items={eagles} tournament={t} onShow={showPlayer} onDone={() => setEagles(null)} />}
    </>
  );
}

export default App;
