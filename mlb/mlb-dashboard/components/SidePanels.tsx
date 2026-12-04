import React from 'react';
import { Game, ScheduleEntry, Standings } from '../types';
import { divisionOf, gbText, inningLabel, isLive, ord, pctText, wildCard } from '../utils/baseball';
import { formatGameDay, formatTimeZone } from '../utils/date';
import { Logo } from './Charts';
import { FavMini } from './FavBar';
import { favOptions } from './TeamView';

export type League = 'AL' | 'NL';
export type StMode = 'div' | 'wc';

const Clinch: React.FC<{ c: string }> = ({ c }) => c ? <small className="clinch" title="Clinched">{c}</small> : null;

export const StandingsPanel: React.FC<{ standings: Standings | null | undefined; league: League; onLeague: (l: League) => void; mode: StMode; onMode: (m: StMode) => void; favIds: string[] }> =
  ({ standings: s, league, onLeague, mode, onMode, favIds }) => {
  let body: React.ReactNode;
  if (s === undefined) body = <p className="note">Loading standings…</p>;
  else if (s === null) body = <p className="note">Couldn’t load standings from ESPN.</p>;
  else if (mode === 'div') {
    body = (
      <table className="st">
        <thead><tr><th>Team</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>L10</th><th>STRK</th></tr></thead>
        <tbody>{s.divisions.filter(d => d.league === league).map(d => (
          <React.Fragment key={d.name}>
            <tr className="div-h"><td colSpan={7}>{d.name.replace(/^(AL|NL) /, '')}</td></tr>
            {d.rows.map(r => { const t = s.teams[r.teamId]; return (
              <tr key={r.teamId} className={favIds.includes(r.teamId) ? 'fav' : ''}>
                <td className="tn">{t && <Logo team={t} />}{t?.abbreviation}<Clinch c={r.clincher} /></td>
                <td>{r.w}</td><td>{r.l}</td><td>{pctText(r.pct)}</td><td>{r.gb === '-' || r.gb === '0' ? '—' : r.gb}</td><td>{r.l10}</td><td>{r.streak}</td>
              </tr>
            ); })}
          </React.Fragment>
        ))}</tbody>
      </table>
    );
  } else {
    const wc = wildCard(s, league);
    body = (
      <table className="st">
        <thead><tr><th>Team</th><th>W</th><th>L</th><th>PCT</th><th>WCGB</th><th>L10</th></tr></thead>
        <tbody>
          <tr className="div-h"><td colSpan={6}>Division leaders</td></tr>
          {wc.leaders.map(r => { const t = s.teams[r.teamId]; return (
            <tr key={r.teamId} className={favIds.includes(r.teamId) ? 'fav' : ''}><td className="tn">{t && <Logo team={t} />}{t?.abbreviation}<Clinch c={r.clincher} /></td><td>{r.w}</td><td>{r.l}</td><td>{pctText(r.pct)}</td><td className="muted">{r.division.replace(/^(AL|NL) /, '')}</td><td>{r.l10}</td></tr>
          ); })}
          <tr className="div-h"><td colSpan={6}>Wild card</td></tr>
          {wc.race.slice(0, 8).map((r, i) => { const t = s.teams[r.teamId]; return (
            <tr key={r.teamId} className={`${favIds.includes(r.teamId) ? 'fav ' : ''}${i === 2 ? 'cutline' : ''}`}><td className="tn">{t && <Logo team={t} />}{t?.abbreviation}<Clinch c={r.clincher} /></td><td>{r.w}</td><td>{r.l}</td><td>{pctText(r.pct)}</td><td>{gbText(r.wcgb)}</td><td>{r.l10}</td></tr>
          ); })}
        </tbody>
      </table>
    );
  }
  return (
    <section className="panel">
      <div className="panel-h"><h3>Standings</h3></div>
      <div className="st-tabs">
        <div className="seg" role="group" aria-label="League">{(['AL', 'NL'] as League[]).map(l => <button type="button" key={l} aria-pressed={l === league} onClick={() => onLeague(l)}>{l}</button>)}</div>
        <div className="seg" role="group" aria-label="Table">{([['div', 'Division'], ['wc', 'Wild Card']] as [StMode, string][]).map(([k, l]) => <button type="button" key={k} aria-pressed={k === mode} onClick={() => onMode(k)}>{l}</button>)}</div>
      </div>
      {body}
      <p className="note" style={{ paddingTop: 8 }}>{mode === 'wc' ? 'Top three wild cards make the playoffs; the dashed line is the cut.' : '* first-round bye · x division · y wild card · e eliminated'}</p>
    </section>
  );
};

export const MyTeamMini: React.FC<{ standings: Standings | null | undefined; favId: string; favIds: string[]; onView: (id: string) => void; today?: Game; next?: ScheduleEntry; onOpen: () => void }> = ({ standings: s, favId, favIds, onView, today, next, onOpen }) => {
  const t = s?.teams[favId];
  const where = s ? divisionOf(s, favId) : null;
  const row = where?.division.rows[where.place - 1];
  let todayText = 'No game today';
  if (today) {
    const meAway = today.away.team.id === favId, opp = meAway ? today.home : today.away, me = meAway ? today.away : today.home;
    const at = meAway ? '@' : 'vs';
    todayText = isLive(today) ? `${at} ${opp.team.abbreviation}: ${me.score}-${opp.score}, ${inningLabel(today)}`
      : today.status === 'FINAL' ? `${(me.score ?? 0) > (opp.score ?? 0) ? 'Won' : 'Lost'} ${me.score}-${opp.score} ${at} ${opp.team.abbreviation}`
      : `${at} ${opp.team.abbreviation}, ${formatTimeZone(today.startTime)}`;
  }
  return (
    <section className="panel">
      <div className="panel-h"><h3>{favIds.length > 1 ? 'My Teams' : 'My Team'}</h3><button type="button" className="linkbtn" onClick={onOpen}>Open ▶</button></div>
      <div className="mysum">
        <FavMini options={favOptions(s)} favIds={favIds} viewId={favId} onView={onView} />
        {t && <div className="mysum-team"><Logo team={t} /><b>{t.name}</b>{row && <b className="num">{row.w}-{row.l}</b>}</div>}
        {where && row && <div className="line"><span className="muted">{where.division.name}</span><span>{ord(where.place)}{where.place > 1 ? `, ${row.gb} GB` : ''}</span></div>}
        {row && <div className="line"><span className="muted">Streak · Last 10</span><span>{row.streak} · {row.l10}</span></div>}
        <div className="line"><span className="muted">Today</span><span>{todayText}</span></div>
        {!today && next && <div className="line"><span className="muted">Next</span><span>{formatGameDay(next.date)} {next.home ? 'vs' : '@'} {next.opp.abbreviation}</span></div>}
      </div>
    </section>
  );
};
