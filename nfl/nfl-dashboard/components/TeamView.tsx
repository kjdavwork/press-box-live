import React, { useState } from 'react';
import { Division, StandingRow, TeamSchedule } from '../types';
import { formatDisplayDate, formatKickoffTime } from '../utils/nflDate';
import TeamLogo from './TeamLogo';

// My Team (V34, 2026-11-11) in the family look (V36): the page itself, plus the
// two panels in the rail beside the games (My Team and the standings).
// V37: up to 5 favorites. The first is the main team; a row of their logos
// switches the page between them, and Edit removes a team or makes it main.

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
};
const ord = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n] || 'th'}`;
const findRow = (standings: Division[] | null | undefined, id: string | null) => {
  if (!standings || !id) return null;
  for (const d of standings) {
    const i = d.rows.findIndex(r => r.teamId === id);
    if (i >= 0) return { row: d.rows[i], place: i + 1, division: d };
  }
  return null;
};
const RowLogo: React.FC<{ r: StandingRow; className?: string }> = ({ r, className }) =>
  <TeamLogo logo={r.logo} abbreviation={r.abbreviation} color={r.color} className={className} />;

export const MAX_FAVS = 5;

/** V37: the favorites as a row of logos (tap to view), + Add a team, and Edit (✕ remove, ☆ make main). */
export const FavBar: React.FC<{ standings: Division[]; favIds: string[]; viewId: string | null; onView: (id: string) => void; onSetFavs: (ids: string[]) => void }> =
  ({ standings, favIds, viewId, onView, onSetFavs }) => {
  const [editing, setEditing] = useState(false);
  const rows = new Map<string, StandingRow>(standings.flatMap(d => d.rows).map(r => [r.teamId, r]));
  const add = (id: string) => {
    if (!id || favIds.includes(id) || favIds.length >= MAX_FAVS) return;
    onSetFavs([...favIds, id]);
    onView(id);
  };
  const remove = (id: string) => { const next = favIds.filter(x => x !== id); onSetFavs(next); if (!next.length) setEditing(false); };
  const makeMain = (id: string) => onSetFavs([id, ...favIds.filter(x => x !== id)]);
  return (
    <div className="favbar">
      <span className="fb-label">{favIds.length ? `My teams · ${favIds.length} of ${MAX_FAVS}` : 'Your teams'}</span>
      {favIds.map((id, i) => {
        const r = rows.get(id);
        if (!r) return null;
        return (
          <span key={id} className={`fb-chip${id === viewId ? ' on' : ''}${editing ? ' edit' : ''}`}>
            <button className="fb-team" onClick={() => onView(id)} aria-pressed={id === viewId} title={i === 0 ? `${r.name} (main team)` : r.name}>
              <RowLogo r={r} />{r.abbreviation}{i === 0 && <span className="fav" aria-label="main team">★</span>}
            </button>
            {editing && i > 0 && <button className="fb-x" onClick={() => makeMain(id)} title={`Make ${r.name} the main team`} aria-label={`Make ${r.name} the main team`}>☆</button>}
            {editing && <button className="fb-x" onClick={() => remove(id)} title={`Remove ${r.name}`} aria-label={`Remove ${r.name}`}>✕</button>}
          </span>
        );
      })}
      {favIds.length < MAX_FAVS && (
        <select className="fb-add" value="" onChange={e => add(e.target.value)} aria-label="Add a team">
          <option value="">{favIds.length ? '+ Add a team' : 'Pick a team…'}</option>
          {standings.map(d => (
            <optgroup key={d.name} label={d.name}>
              {[...d.rows].filter(r => !favIds.includes(r.teamId)).sort((a, b) => a.name.localeCompare(b.name))
                .map(r => <option key={r.teamId} value={r.teamId}>{r.name}</option>)}
            </optgroup>
          ))}
        </select>
      )}
      {favIds.length > 0 && <button className="linkbtn fb-edit" onClick={() => setEditing(e => !e)} aria-pressed={editing}>{editing ? 'Done' : 'Edit'}</button>}
      {editing && <span className="fb-hint">☆ makes a team the main one (★, shown first). ✕ removes it.</span>}
    </div>
  );
};

/** Rail panel: the favorite's record, standing and next game. */
export const MyTeamPanel: React.FC<{ standings: Division[] | null | undefined; favIds: string[]; favId: string | null; onView: (id: string) => void; schedule: TeamSchedule | null | undefined; onOpen: () => void }> =
  ({ standings, favIds, favId, onView, schedule, onOpen }) => {
  const found = findRow(standings, favId);
  if (!favId || !found) {
    return (
      <div className="panel"><div className="panel-h"><h3>My Team</h3></div>
        <div className="mini">
          <span className="muted">Pick up to 5 teams to pin their games to the top of the board.</span>
          <button className="linkbtn" onClick={onOpen}>Pick your teams ▶</button>
        </div>
      </div>
    );
  }
  const { row, division } = found;
  const next = schedule?.events.find(e => e.state !== 'post');
  return (
    <div className="panel"><div className="panel-h"><h3>{favIds.length > 1 ? 'My Teams' : 'My Team'}</h3>
      {favIds.length > 1 && (
        <div className="fb-mini">
          {favIds.map(id => { const f = findRow(standings, id); return f && (
            <button key={id} onClick={() => onView(id)} aria-pressed={id === favId} title={f.row.name} aria-label={f.row.name}><RowLogo r={f.row} /></button>
          ); })}
        </div>
      )}
      </div>
      <div className="mini">
        <div className="row"><RowLogo r={row} /><b>{row.name}</b>{favIds[0] === favId && favIds.length > 1 && <span className="fav" title="Main team">★</span>}</div>
        <div className="muted">{row.record} · {schedule?.standing || division.name}{row.seed && row.seed <= 7 ? ` · seed #${row.seed}` : ''}</div>
        {next && (
          <div className="row">
            {next.state === 'in' ? 'Playing now:' : 'Next:'} {next.home ? 'vs' : '@'}
            <TeamLogo logo={next.opponent.logo} abbreviation={next.opponent.abbreviation} />
            {next.opponent.abbreviation} · {shortDate(next.date)}
          </div>
        )}
        <button className="linkbtn" onClick={onOpen}>Open My Team ▶</button>
      </div>
    </div>
  );
};

/** Rail panel: AFC or NFC, by division, with playoff seeds. */
export const StandingsPanel: React.FC<{ standings: Division[] | null | undefined; favIds: string[]; conf: 'AFC' | 'NFC'; onConf: (c: 'AFC' | 'NFC') => void }> =
  ({ standings, favIds, conf, onConf }) => (
  <div className="panel">
    <div className="panel-h"><h3>Standings</h3>
      <div className="seg">{(['AFC', 'NFC'] as const).map(c => <button key={c} onClick={() => onConf(c)} aria-pressed={conf === c}>{c}</button>)}</div>
    </div>
    {standings === undefined ? <p className="panel-note">Loading…</p>
      : standings === null ? <p className="panel-note">Couldn’t load the standings from ESPN. It tries again in a few minutes.</p>
      : (
        <table className="stand">
          <thead><tr><th title="Playoff seed">#</th><th>Team</th><th>W-L</th><th>Div</th><th>Strk</th></tr></thead>
          <tbody>
            {standings.filter(d => d.conference === conf).map(d => (
              <React.Fragment key={d.name}>
                <tr className="cut"><td colSpan={5}>{d.name}</td></tr>
                {d.rows.map(r => (
                  <tr key={r.teamId} className={favIds.includes(r.teamId) ? 'me' : ''}>
                    <td>{r.seed && r.seed <= 7 ? r.seed : ''}</td>
                    <td><span className="tm"><RowLogo r={r} />{r.abbreviation}</span></td>
                    <td>{r.record}</td>
                    <td>{r.divRecord}</td>
                    <td className={/^W/.test(r.streak) ? 'w' : /^L/.test(r.streak) ? 'l' : ''}>{r.streak}</td>
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      )}
    <p className="panel-note">Numbers are playoff seeds (1–7 make it). From ESPN’s standings.</p>
  </div>
);

const TeamView: React.FC<{ standings: Division[] | null | undefined; favIds: string[]; favId: string | null; onView: (id: string) => void; onSetFavs: (ids: string[]) => void; schedule: TeamSchedule | null | undefined; weekCard: React.ReactNode }> =
  ({ standings, favIds, favId, onView, onSetFavs, schedule, weekCard }) => {
  if (standings === undefined) return <p className="loading-note">Loading teams…</p>;
  if (standings === null) return <p className="loading-note">Couldn’t load the teams from ESPN. It tries again in a few minutes.</p>;
  const found = findRow(standings, favId);
  if (!found) {
    return (
      <>
        <div className="view-title"><h2>Pick your teams</h2><p>Up to 5. Their games are pinned to the top of the scoreboard, and this page follows each one’s season. The first is your main team.</p></div>
        <FavBar standings={standings} favIds={favIds} viewId={favId} onView={onView} onSetFavs={onSetFavs} />
      </>
    );
  }
  const { row, place, division } = found;
  const played = (schedule?.events || []).filter(e => e.state === 'post' && e.pointsFor != null).reverse();
  const upcoming = (schedule?.events || []).filter(e => e.state !== 'post');
  const color = `#${(schedule?.color || row.color).replace(/^#/, '')}`;
  const tiles: [string, string][] = [
    ['Record', row.record], ['Division', `${ord(place)} · ${row.divRecord || '–'}`],
    ['Playoff seed', row.seed && row.seed <= 7 ? `#${row.seed}` : 'Out'], ['Streak', row.streak || '–'],
    ['Home', row.home || '–'], ['Road', row.road || '–'], ['Points', `${row.pointsFor} – ${row.pointsAgainst}`], ['Point diff', row.diff || '–'],
  ];
  const wk = (e: { week: string }) => e.week.replace('Week ', 'Wk ');
  return (
    <>
      <FavBar standings={standings} favIds={favIds} viewId={favId} onView={onView} onSetFavs={onSetFavs} />
      <div className="band" style={{ '--tp': color, '--ts': `color-mix(in srgb, ${color} 60%, #000)` } as React.CSSProperties}>
        <RowLogo r={row} />
        <div>
          <h2>{row.name}</h2>
          <div className="facts"><span><b>{row.record}</b></span><span>{schedule?.standing || division.name}</span></div>
        </div>
      </div>
      <div className="tiles">{tiles.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      <div className="three">
        <div className="panel"><div className="panel-h"><h3>This week</h3></div>
          {weekCard ? <div className="wk">{weekCard}</div>
            : upcoming[0] ? <p className="panel-note">{upcoming[0].home ? 'vs' : '@'} {upcoming[0].opponent.name} · {upcoming[0].week} · {shortDate(upcoming[0].date)}, {formatKickoffTime(upcoming[0].date)}</p>
            : <p className="panel-note">No games left this season.</p>}
        </div>
        <div className="panel"><div className="panel-h"><h3>Results</h3></div>
          {schedule === undefined ? <p className="panel-note">Loading…</p> : !played.length ? <p className="panel-note">No games played yet.</p> : (
            <ul className="sched">
              {played.map(e => {
                const w = (e.pointsFor ?? 0) > (e.pointsAgainst ?? 0), t = e.pointsFor === e.pointsAgainst;
                return (
                  <li key={e.id}>
                    <span className="d">{wk(e)}</span>
                    <TeamLogo logo={e.opponent.logo} abbreviation={e.opponent.abbreviation} />
                    <span className="o">{e.home ? 'vs' : '@'} {e.opponent.abbreviation}</span>
                    <span className={`r ${t ? '' : w ? 'w' : 'l'}`}>{t ? 'T' : w ? 'W' : 'L'} {e.pointsFor}-{e.pointsAgainst}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="panel"><div className="panel-h"><h3>Schedule</h3></div>
          {schedule === undefined ? <p className="panel-note">Loading…</p> : !upcoming.length ? <p className="panel-note">No games left this season.</p> : (
            <ul className="sched">
              {upcoming.map(e => (
                <li key={e.id}>
                  <span className="d">{wk(e)}</span>
                  <TeamLogo logo={e.opponent.logo} abbreviation={e.opponent.abbreviation} />
                  <span className="o">{e.home ? 'vs' : '@'} {e.opponent.abbreviation}</span>
                  <span className={`r${e.state === 'in' ? ' lv' : ''}`}>{e.state === 'in' ? 'LIVE' : <>{shortDate(e.date)}<br />{formatKickoffTime(e.date)}</>}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <p className="panel-note flush">Playoff seed and records from ESPN’s standings; {formatDisplayDate(new Date())}.</p>
    </>
  );
};

export default TeamView;
