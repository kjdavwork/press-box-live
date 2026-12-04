import React from 'react';
import { ScheduleEntry, Standings } from '../types';
import { divisionOf, gbText, ord, wildCard } from '../utils/baseball';
import { formatGameDay, formatTime } from '../utils/date';
import { Logo } from './Charts';
import { FavBar, FavOption } from './FavBar';

/** The picker's teams, by division, A–Z. */
export const favOptions = (s: Standings | null | undefined): FavOption[] =>
  (s?.divisions ?? []).flatMap(d => d.rows.map(r => s!.teams[r.teamId]).filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(t => ({ id: t.id, name: t.name, abbr: t.abbreviation, group: d.name, logo: <Logo team={t} /> })));

/** My Team: the favorite's season at a glance, its game today, last 10 and next games.
 * Up to 5 favorites (FavBar); favId is the one shown, the main team unless another was tapped. */
const TeamView: React.FC<{ standings: Standings | null | undefined; favId: string | null; favIds: string[]; onView: (id: string) => void; onSetFavs: (ids: string[]) => void; schedule: ScheduleEntry[] | null | undefined; todayCard: React.ReactNode }> =
  ({ standings: s, favId, favIds, onView, onSetFavs, schedule, todayCard }) => {
  if (s === undefined) return <div className="panel"><p className="note" style={{ paddingTop: 12 }}>Loading teams…</p></div>;
  if (s === null) return <div className="panel"><p className="note" style={{ paddingTop: 12 }}>Couldn’t load teams from ESPN.</p></div>;
  const picker = <FavBar options={favOptions(s)} favIds={favIds} viewId={favId} onView={onView} onSetFavs={onSetFavs} />;
  if (!favId || !s.teams[favId]) {
    return (
      <div className="panel empty-pick">
        <h2>Pick your teams</h2>
        <p className="muted">Up to 5. Their games are pinned to the top of the scoreboard, and this page follows each one’s season. The first is your main team.</p>
        {picker}
      </div>
    );
  }
  const t = s.teams[favId];
  const where = divisionOf(s, favId);
  const row = where?.division.rows[where.place - 1];
  const wc = where ? wildCard(s, where.division.league) : null;
  const wci = wc ? wc.race.findIndex(r => r.teamId === favId) : -1;
  const wcText = where?.place === 1 ? 'Div. lead' : wci >= 0 && wci < 3 ? `WC${wci + 1}` : wci >= 0 ? `${gbText(wc!.race[wci].wcgb)} GB` : '–';
  const played = (schedule || []).filter(e => e.state === 'post' && e.rf != null && e.ra != null);
  const last10 = played.slice(-10).reverse();
  const next = (schedule || []).filter(e => e.state === 'pre' && !e.postponed && Date.parse(e.date) > Date.now()).slice(0, 6);
  const bg = `linear-gradient(120deg, #${t.color} 0%, color-mix(in srgb, #${t.color} 70%, #000) 100%)`;
  return (
    <>
      {picker}
      <div className="teamband" style={{ background: bg }}>
        <div className="tb-top">
          <Logo team={t} onDisc />
          <div><h2>{t.name}</h2>{where && row && <div className="sub2">{where.division.name} · {ord(where.place)} place{where.place > 1 ? `, ${row.gb} games back` : ''}</div>}</div>
        </div>
        {row && (
          <div className="tiles">
            <div className="tile"><span>Record</span><b>{row.w}-{row.l}</b></div>
            <div className="tile"><span>Wild card</span><b>{wcText}</b></div>
            <div className="tile"><span>Streak</span><b>{row.streak || '–'}</b></div>
            <div className="tile"><span>Last 10</span><b>{row.l10 || '–'}</b></div>
            <div className="tile"><span>Home</span><b>{row.home || '–'}</b></div>
            <div className="tile"><span>Road</span><b>{row.road || '–'}</b></div>
            <div className="tile"><span>Run diff</span><b>{row.diff || '–'}</b></div>
          </div>
        )}
      </div>
      <div className="mt-grid">
        <section className="panel"><div className="panel-h"><h3>Today</h3></div><div className="mt-today">{todayCard || <p className="muted">No game today.</p>}</div></section>
        <section className="panel">
          <div className="panel-h"><h3>Last 10</h3></div>
          {schedule === undefined ? <p className="note">Loading…</p> : !last10.length ? <p className="note">No games played yet.</p> : (
            <ul className="reslist">{last10.map(e => { const w = (e.rf ?? 0) > (e.ra ?? 0); return (
              <li key={e.id}><span className="muted">{formatGameDay(e.date)}</span><Logo team={e.opp} /><span>{e.home ? 'vs' : '@'} {e.opp.abbreviation}</span><span><span className={`wl ${w ? 'w' : 'l'}`}>{w ? 'W' : 'L'}</span> {e.rf}-{e.ra}</span></li>
            ); })}</ul>
          )}
        </section>
        <section className="panel">
          <div className="panel-h"><h3>Next games</h3></div>
          {schedule === undefined ? <p className="note">Loading…</p> : !next.length ? <p className="note">No games scheduled. The season is over, or the next schedule isn’t out yet.</p> : (
            <ul className="reslist">{next.map(e => (
              <li key={e.id}><span className="muted">{formatGameDay(e.date)}</span><Logo team={e.opp} /><span>{e.home ? 'vs' : '@'} {e.opp.abbreviation}</span><span className="muted">{formatTime(e.date)}</span></li>
            ))}</ul>
          )}
        </section>
      </div>
    </>
  );
};

export default TeamView;
