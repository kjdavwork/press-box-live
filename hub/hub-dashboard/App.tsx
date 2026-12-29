import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GolfEvent, NextDay, SportKey, Tile } from './types';
import { fetchGolf, fetchNextDay, fetchSportDay } from './services/espnService';
import { SPORT, SPORTS, hasAnyFavorite, isFavorite, readFavorites, sportOn } from './utils/links';
import { HIDDEN_KEY, hiddenCount, isHidden, readHidden, saveHidden } from './utils/leagues';
import { GameTile, GolfTile } from './components/GameTile';
import { LeaguePicker } from './components/LeaguePicker';

// Press Box Live: today across every sport, as a front door to each app
// (approved mockup).

type TeamSport = Exclude<SportKey, 'golf'>;
// V8: worked out when used, after index.tsx has applied the single container's SPORTS= list.
const teamSports = () => SPORTS.map(s => s.key).filter(k => k !== 'golf') as TeamSport[];

// Scores refresh every 30s while anything is live, every 3 minutes
// otherwise; twice as slow in a hidden tab, back off on errors.
const LIVE_POLL_MS = 30_000;
const IDLE_POLL_MS = 180_000;
const MAX_BACKOFF_MS = 300_000;
const NEXT_TTL_MS = 60 * 60_000;
// After a change in the league picker, so several in a row make one refresh.
const PICK_DELAY_MS = 400;
const SHOW_FIRST = 12;

const pad = (n: number) => String(n).padStart(2, '0');
const dayKey = (d: Date) => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const WEEKDAY = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
const WEEKDAY_LONG = new Intl.DateTimeFormat('en-US', { weekday: 'long' });
const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
const fmtDate = (d: Date) => `${pad(d.getMonth() + 1)}/${pad(d.getDate())}/${d.getFullYear()}`;
const fmtShort = (d: Date) => `${WEEKDAY.format(d)} ${pad(d.getMonth() + 1)}/${pad(d.getDate())}`;
const order = (t: Tile) => (t.state === 'in' ? 0 : t.state === 'pre' ? 1 : 2);

function App() {
  const [tiles, setTiles] = useState<Partial<Record<TeamSport, Tile[]>>>({});
  const [failed, setFailed] = useState<Partial<Record<TeamSport, boolean>>>({});
  const [next, setNext] = useState<Partial<Record<TeamSport, NextDay | null>>>({});
  const [golfEvent, setGolf] = useState<GolfEvent | null | undefined>(undefined);
  const [loaded, setLoaded] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [liveOnly, setLiveOnly] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [league, setLeague] = useState('All');
  const [favorites, setFavorites] = useState(readFavorites);
  const [hidden, setHidden] = useState(readHidden);
  const picker = useRef<HTMLDialogElement>(null);
  const nextFetched = useRef<Partial<Record<TeamSport, number>>>({});
  const lastLoad = useRef(0);
  const started = useRef(false);

  const applyHidden = useCallback((h: string[]) => {
    setHidden(h);
    // Soccer's next day with games depends on which of its leagues show: look it up again.
    delete nextFetched.current.soccer;
    setNext(prev => ({ ...prev, soccer: undefined }));
  }, []);
  const changeHidden = (h: string[]) => { saveHidden(h); applyHidden(h); };
  // Leagues changed in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === HIDDEN_KEY) applyHidden(readHidden()); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [applyHidden]);

  /**
   * Today's games for every sport; before 6 AM, also yesterday's games still going (late West Coast games).
   * V9: a hidden league isn't requested, unless the user has a team in that sport (My Teams still shows its games).
   */
  const load = useCallback(async (): Promise<{ ok: boolean; live: boolean }> => {
    const id = ++lastLoad.current;
    const favs = readFavorites();
    const wanted = teamSports().filter(s => !hidden.includes(s) || favs[s].length > 0);
    const skip = favs.soccer.length ? [] : hidden;
    const now = new Date();
    const today = dayKey(now);
    const yesterday = now.getHours() < 6 ? dayKey(new Date(now.getTime() - 86_400_000)) : null;
    const results = await Promise.all(wanted.map(async s => {
      const [t, y] = await Promise.all([fetchSportDay(s, today, skip), yesterday ? fetchSportDay(s, yesterday, skip) : Promise.resolve([])]);
      const late = (y || []).filter(g => g.state === 'in' && !(t || []).some(x => x.id === g.id));
      return [s, t === null ? null : [...late, ...t]] as const;
    }));
    const g = sportOn('golf') && !hidden.includes('golf') ? await fetchGolf() : null;
    // A newer load has started (the leagues changed): its answer is the one to show.
    if (id !== lastLoad.current) return { ok: true, live: false };
    setTiles(prev => {
      const out = { ...prev };
      // A failed fetch keeps what's on screen (Gridiron Live V28's rule).
      for (const [s, list] of results) if (list) out[s] = list;
      return out;
    });
    setFailed(Object.fromEntries(results.map(([s, list]) => [s, list === null])));
    setGolf(prev => g ?? (prev === undefined ? null : prev));
    setLoaded(true);
    setLastUpdate(new Date());
    // A sport with no games today: when's the next one (looked up once an hour).
    for (const [s, list] of results) {
      if (list && !hidden.includes(s) && list.every(t => isHidden(t, hidden)) && Date.now() - (nextFetched.current[s] || 0) > NEXT_TTL_MS) {
        const at = nextFetched.current[s] = Date.now();
        fetchNextDay(s, today, hidden).then(n => { if (nextFetched.current[s] === at) setNext(prev => ({ ...prev, [s]: n })); });
      }
    }
    const ok = !results.length || results.some(([, list]) => list !== null);
    const live = results.some(([, list]) => (list || []).some(x => x.state === 'in' && (!isHidden(x, hidden) || isFavorite(x, favs)))) || g?.state === 'in';
    return { ok, live };
  }, [hidden]);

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
        const r = await load();
        failures = r.ok ? 0 : failures + 1;
        live = r.live;
        plan(delay());
      }, ms);
    };
    plan(started.current ? PICK_DELAY_MS : 0);
    started.current = true;
    // Coming back to the tab (perhaps after picking a team in an app): fresh scores and favorites.
    const onVisible = () => { if (!document.hidden) { setFavorites(readFavorites()); plan(2000); } };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    return () => { cancelled = true; if (timer) clearTimeout(timer); document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('focus', onVisible); };
  }, [load]);

  const sections = useMemo(() => teamSports().map(s => {
    const all = [...(tiles[s] || [])].sort((a, b) => order(a) - order(b) || Date.parse(a.start) - Date.parse(b.start) || ((b.away.rank || b.home.rank ? 1 : 0) - (a.away.rank || a.home.rank ? 1 : 0)));
    const list = all.filter(t => !isHidden(t, hidden));
    return { s, all, list, live: list.filter(t => t.state === 'in').length, pre: list.filter(t => t.state === 'pre').length, post: list.filter(t => t.state === 'post').length };
  }), [tiles, hidden]);
  const golf = hidden.includes('golf') ? null : golfEvent;
  const golfLive = golf?.state === 'in';
  const sorted = sections.filter(x => !hidden.includes(x.s)).sort((a, b) => (b.list.length > 0 ? 1 : 0) - (a.list.length > 0 ? 1 : 0) || b.live - a.live || (a.list[0] ? Date.parse(a.list[0].start) : 0) - (b.list[0] ? Date.parse(b.list[0].start) : 0));
  // My Teams and the counts at the top include a favorite's game in a hidden league.
  const mine = sections.flatMap(x => x.all.filter(t => isFavorite(t, favorites)));
  const total = { live: 0, pre: 0, post: 0 };
  for (const t of [...sections.flatMap(x => x.list), ...mine.filter(t => isHidden(t, hidden))]) total[t.state === 'in' ? 'live' : t.state]++;
  // A game shown in My Teams isn't repeated in its sport's section below.
  const mineKeys = new Set(mine.map(t => `${t.sport}-${t.id}`));
  const hasFavorites = hasAnyFavorite(favorites);
  const hiddenLeagues = hiddenCount(hidden);
  const now = new Date();

  const golfSection = golf ? (
    <section className="sec s-golf" id="sec-golf" key="golf">
      <div className="sec-h"><h2>Golf</h2><span className="cnt">PGA Tour</span><a className="app" href={SPORT.golf.path}>Fairway Live ▶</a></div>
      <div className="tiles"><GolfTile g={golf} mine={favorites.golfPlayers} /></div>
    </section>
  ) : null;

  const body: React.ReactNode[] = [];
  let golfPlaced = false;
  for (const x of sorted) {
    // Golf sits among the busy sports while its event is on.
    if (!golfPlaced && golf && (golfLive ? x.live === 0 : x.list.length === 0)) { if (!liveOnly || golfLive) body.push(golfSection); golfPlaced = true; }
    const info = SPORT[x.s];
    if (!x.list.length) {
      if (liveOnly) continue;
      const n = next[x.s];
      body.push(
        <section className={`sec s-${x.s}`} id={`sec-${x.s}`} key={x.s}>
          <div className="quiet">
            <b>{info.sport}</b>
            <span className="muted">{failed[x.s] ? 'Couldn’t reach ESPN' : tiles[x.s] ? 'No games today' : 'Loading today’s games…'}{n ? ` · next: ${fmtShort(new Date(n.first))}, ${n.count} game${n.count === 1 ? '' : 's'} from ${TIME.format(new Date(n.first))}` : n === null ? ' · none in the next week' : ''}</span>
            <a href={info.path}>{info.app} ▶</a>
          </div>
        </section>,
      );
      continue;
    }
    let list = x.list.filter(t => !mineKeys.has(`${t.sport}-${t.id}`));
    if (!list.length) {
      // Every game today is one of the user's, already in My Teams.
      if (liveOnly && !x.live) continue;
      body.push(
        <section className={`sec s-${x.s}`} id={`sec-${x.s}`} key={x.s}>
          <div className="quiet">
            <b>{info.sport}</b>
            <span className="muted">{x.list.length === 1 ? 'Today’s game is' : `All ${x.list.length} games today are`} in My Teams above</span>
            <a href={info.path}>{info.app} ▶</a>
          </div>
        </section>,
      );
      continue;
    }
    let leagues: React.ReactNode = null;
    if (x.s === 'soccer') {
      const counts: Record<string, number> = {};
      list.forEach(t => { counts[t.league] = (counts[t.league] || 0) + 1; });
      const pick = counts[league] ? league : 'All';
      leagues = (
        <div className="leagues" role="group" aria-label="League">
          {['All', ...Object.keys(counts)].map(l => <button type="button" key={l} aria-pressed={l === pick} onClick={() => setLeague(l)}>{l}{l === 'All' ? '' : ` ${counts[l]}`}</button>)}
        </div>
      );
      if (pick !== 'All') list = list.filter(t => t.league === pick);
    }
    if (liveOnly) list = list.filter(t => t.state === 'in');
    if (liveOnly && !list.length) continue;
    const cap = expanded.has(x.s) ? list.length : SHOW_FIRST;
    body.push(
      <section className={`sec s-${x.s}`} id={`sec-${x.s}`} key={x.s}>
        <div className="sec-h">
          <h2>{info.sport}</h2>
          <span className="cnt">{x.live > 0 && <><span className="lv">{x.live} live</span> · </>}{x.pre > 0 && `${x.pre} later · `}{x.post} final</span>
          <a className="app" href={info.path}>{info.app} ▶</a>
        </div>
        {leagues}
        <div className="tiles">{list.slice(0, cap).map(t => <GameTile key={`${t.sport}-${t.id}`} t={t} />)}</div>
        {list.length > cap && <button type="button" className="more" onClick={() => setExpanded(prev => new Set(prev).add(x.s))}>Show all {list.length}</button>}
      </section>,
    );
  }
  if (!golfPlaced && golfSection && (!liveOnly || golfLive)) body.push(golfSection);
  if (SPORTS.every(s => hidden.includes(s.key))) {
    body.push(<div className="none" key="none"><span className="muted">Every league is hidden.</span><button type="button" className="more" onClick={() => picker.current?.showModal()}>Choose leagues</button></div>);
  }

  return (
    <>
      <header className="band">
        <div className="wrap band-row">
          <div className="brand"><b><i />Press Box Live</b><span>{WEEKDAY_LONG.format(now)} · {fmtDate(now)}{lastUpdate ? ` · updated ${TIME.format(lastUpdate)}` : ''}</span></div>
          {loaded && <div className="tally"><span className="lv"><b>{total.live}</b>live</span><span><b>{total.pre}</b>later</span><span><b>{total.post}</b>final</span></div>}
        </div>
      </header>
      <nav className="chips" aria-label="Sports">
        <div className="wrap chip-bar">
          <div className="chip-row">
            <button type="button" aria-pressed={liveOnly} onClick={() => setLiveOnly(v => !v)}>Live now</button>
            {sorted.map(x => (
              <a key={x.s} className={`s-${x.s}`} href={`#sec-${x.s}`}>{SPORT[x.s].sport} <span className={`n${x.live ? ' lv' : ''}`}>{x.live ? `${x.live} live` : x.list.length || '–'}</span></a>
            ))}
            {golf && <a className="s-golf" href="#sec-golf">Golf <span className={`n${golfLive ? ' lv' : ''}`}>{golfLive ? 'live' : ''}</span></a>}
          </div>
          <button type="button" className="pick" aria-haspopup="dialog" onClick={() => picker.current?.showModal()}>Leagues{hiddenLeagues > 0 && <> <span className="n">{hiddenLeagues} hidden</span></>}</button>
        </div>
      </nav>
      <LeaguePicker dialog={picker} hidden={hidden} onChange={changeHidden} />
      <main className="wrap">
        {!loaded ? <div className="loading">Loading today’s games…</div> : (
          <>
            <section className="mine">
              <div className="sec-h"><h2>My Teams</h2><span className="cnt">From each app’s My Team</span></div>
              {mine.length > 0 && <div className="tiles">{mine.map(t => <GameTile key={`m-${t.sport}-${t.id}`} t={t} showSport />)}</div>}
              <p className="src">
                {!hasFavorites ? 'Pick teams in any app’s My Team, or players in Fairway Live, and they show up here.'
                  : !mine.length ? 'Your teams don’t play today.' : ''}
              </p>
            </section>
            {body}
          </>
        )}
      </main>
    </>
  );
}

export default App;
