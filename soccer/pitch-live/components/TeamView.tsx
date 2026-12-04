import React, { useState } from 'react';
import { League, LeagueTeam, TableGroup, TableRow, TeamMatch } from '../types';
import TeamLogo from './TeamLogo';
import { ordinal } from './MatchCard';
import { FavBar, FavMini, FavOption } from './FavBar';

// My Team (V9, 2026-11-11): one favorite per league; V13 (2026-12-03): up to 5
// across all leagues (FavBar; the first is the main team). V11 (2026-12-01): the family
// look — the page (picker, team band, tiles, Today/Next, Results, Fixtures) and the
// two panels beside the matches (My Team, the league table).

const TIME = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });
const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
};
const result = (m: TeamMatch) => (m.goalsFor ?? 0) > (m.goalsAgainst ?? 0) ? 'W' : m.goalsFor === m.goalsAgainst ? 'D' : 'L';
const groupName = (name: string) => name.replace(' Conference', '');
/** "a Premier League team", "an MLS team". */
const aTeam = (league: string) => `${/^(MLS|NWSL|[AEIOU])/.test(league) ? 'an' : 'a'} ${league} team`;

export const findRow = (table: TableGroup[] | null | undefined, teamId: string): (TableRow & { group: string }) | undefined => {
  for (const g of table || []) {
    const r = g.rows.find(x => x.teamId === teamId);
    if (r) return { ...r, group: g.name };
  }
  return undefined;
};

export const Form: React.FC<{ matches: TeamMatch[] }> = ({ matches }) => (
  <span className="form" aria-label="Last five results, oldest first">
    {matches.filter(m => m.state === 'post' && m.goalsFor != null).slice(-5).map(m => <i key={m.id} className={`f${result(m)}`}>{result(m)}</i>)}
  </span>
);

const OppLogo: React.FC<{ m: TeamMatch }> = ({ m }) => <TeamLogo id={m.opponent.id} logo={m.opponent.logo} abbreviation={m.opponent.name.slice(0, 3).toUpperCase()} />;

/** The rail's My Team panel: position, points, form, next match. */
export const MyTeamPanel: React.FC<{
  league: League; team: LeagueTeam | undefined; table: TableGroup[] | null | undefined; matches: TeamMatch[] | null | undefined; onOpen: () => void;
  favIds: string[]; known: FavOption[]; onView: (id: string) => void;
}> = ({ league, team, table, matches, onOpen, favIds, known, onView }) => {
  const title = favIds.length > 1 ? 'My Teams' : 'My Team';
  const mini = <FavMini options={[]} known={known} favIds={favIds} viewId={team?.id ?? null} onView={onView} />;
  if (!team) {
    return (
      <div className="panel">
        <div className="panel-h"><h3>{title}</h3>{mini}</div>
        <div className="mini">
          <span className="muted">{favIds.length ? `None of your teams is in the ${league.name}. Tap a logo to go to its league, or add ${aTeam(league.name)}.` : 'Pick up to 5 teams, from any league, to pin their matches to the top of the board.'}</span>
          <button className="linkbtn" onClick={onOpen}>{favIds.length ? 'Open My Team ▶' : 'Pick your teams ▶'}</button>
        </div>
      </div>
    );
  }
  const row = findRow(table, team.id);
  const next = matches?.find(m => m.state !== 'post');
  return (
    <div className="panel">
      <div className="panel-h"><h3>{title}</h3>{mini}</div>
      <div className="mini">
        <div className="row"><TeamLogo id={team.id} logo={team.logo} abbreviation={team.short} color={team.color} /><b>{team.name}</b></div>
        {row && <div className="muted">{ordinal(row.rank)}{row.group ? ` in the ${groupName(row.group)}` : ''} · {row.points} pts · {row.won}-{row.drawn}-{row.lost}</div>}
        {matches && <div className="row"><Form matches={matches} /></div>}
        {next && (
          <div className="row">
            {next.state === 'in' ? 'Playing now:' : 'Next:'} {next.home ? 'vs' : '@'} <OppLogo m={next} /> {next.opponent.name} · {shortDate(next.date)}
          </div>
        )}
        <button className="linkbtn" onClick={onOpen}>Open My Team ▶</button>
      </div>
    </div>
  );
};

/** The league table: zone marks, the favorite highlighted, MLS's conferences behind a switch. */
export const TablePanel: React.FC<{ league: League; table: TableGroup[] | null | undefined; favIds: string[] }> = ({ league, table, favIds }) => {
  const [pick, setPick] = useState<number | null>(null);
  const groups = table || [];
  // Opens on the favorite's conference, else the first.
  const favGroup = Math.max(0, groups.findIndex(g => g.rows.some(r => favIds.includes(r.teamId))));
  const gi = Math.min(pick ?? favGroup, Math.max(0, groups.length - 1));
  const g = groups[gi];
  const zones = new Map<string, string>();
  g?.rows.forEach(r => { if (r.note) zones.set(r.note.text, r.note.color); });
  return (
    <div className="panel">
      <div className="panel-h">
        <h3>{league.name} table</h3>
        {groups.length > 1 && (
          <div className="seg" role="group" aria-label="Conference">
            {groups.map((x, i) => <button key={x.name} aria-pressed={i === gi} onClick={() => setPick(i)}>{groupName(x.name)}</button>)}
          </div>
        )}
      </div>
      {table === undefined ? <p className="panel-note">Loading…</p> : !g ? <p className="panel-note">Couldn’t load the table from ESPN. It tries again in a few minutes.</p> : (
        <>
          <table className="stand">
            <thead><tr><th>#</th><th>Team</th><th>P</th><th>GD</th><th>Pts</th></tr></thead>
            <tbody>
              {g.rows.map(r => (
                <tr key={r.teamId} className={favIds.includes(r.teamId) ? 'me' : undefined}>
                  <td><i style={{ background: r.note?.color || 'transparent' }} title={r.note?.text} />{r.rank}</td>
                  <td><span className="tm"><TeamLogo id={r.teamId} logo={r.logo} abbreviation={r.short} />{r.short || r.name}</span></td>
                  <td>{r.played}</td><td>{r.goalDiff}</td><td>{r.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {zones.size > 0 && <ul className="zones">{[...zones].map(([t, c]) => <li key={t}><i style={{ background: c }} />{t}</li>)}</ul>}
          <p className="panel-note">From ESPN's standings.</p>
        </>
      )}
    </div>
  );
};

/** The My Team page. The league is the header's league. */
const TeamView: React.FC<{
  league: League; favId: string | null; favIds: string[]; known: FavOption[]; onView: (id: string) => void; onSetFavs: (ids: string[]) => void;
  teams: LeagueTeam[] | null | undefined; table: TableGroup[] | null | undefined; matches: TeamMatch[] | null | undefined; liveCard: React.ReactNode;
}> = ({ league, favId, favIds, known, onView, onSetFavs, teams, table, matches, liveCard }) => {
  const team = teams?.find(t => t.id === favId);
  const options: FavOption[] = [...(teams || [])].sort((a, b) => a.name.localeCompare(b.name))
    .map(t => ({ id: t.id, name: t.name, abbr: t.short, group: league.name, logo: <TeamLogo id={t.id} logo={t.logo} abbreviation={t.short} color={t.color} /> }));
  const picker = <FavBar options={options} known={known} favIds={favIds} viewId={favId} onView={onView} onSetFavs={onSetFavs}
    addLabel={!teams ? 'Loading teams…' : `+ Add ${aTeam(league.name)}`} />;
  if (teams === null) return <>{picker}<p className="loading-note">Couldn’t load the {league.name} teams from ESPN. It tries again in a few minutes.</p></>;
  if (!team) {
    return (
      <>
        <div className="view-title">
          <h2>{favIds.length ? `No ${league.name} team yet` : 'Pick your teams'}</h2>
          <p>Up to 5, from any league: pick a league above, then add its teams here. Their matches go to the top of the board, and this page follows each one’s season. The first is your main team (★); leagues with one of your teams are starred.</p>
        </div>
        {picker}
      </>
    );
  }
  const row = findRow(table, team.id);
  const played = (matches || []).filter(m => m.state === 'post' && m.goalsFor != null).reverse();
  const upcoming = (matches || []).filter(m => m.state !== 'post');
  const tiles: [string, string][] = row ? [
    ['Position', ordinal(row.rank) + (row.group ? ` · ${groupName(row.group)}` : '')], ['Points', String(row.points)], ['Played', String(row.played)],
    ['W-D-L', `${row.won}-${row.drawn}-${row.lost}`], ['Goals', `${row.goalsFor}:${row.goalsAgainst}`], ['Goal diff', row.goalDiff],
  ] : [];
  const loading = <p className="panel-note">Loading…</p>;
  return (
    <>
      {picker}
      <div className="band" style={{ ['--tp' as string]: team.color, ['--ts' as string]: `color-mix(in srgb, ${team.color} 60%, #000)` } as React.CSSProperties}>
        <TeamLogo id={team.id} logo={team.logo} abbreviation={team.short} color={team.color} />
        <div>
          <h2>{team.name}</h2>
          <div className="facts">
            {row && <><span><b>{ordinal(row.rank)}</b> in the {row.group || league.name}</span><span>{row.points} pts</span></>}
            {row?.note && <span>{row.note.text}</span>}
            {matches && <Form matches={matches} />}
          </div>
        </div>
      </div>
      {tiles.length > 0 && <div className="tiles">{tiles.map(([k, v]) => <div key={k}><span>{k}</span><b>{v}</b></div>)}</div>}
      <div className="three">
        <div className="panel">
          <div className="panel-h"><h3>{liveCard ? 'Today' : 'Next'}</h3></div>
          {liveCard ? <div className="wk">{liveCard}</div>
            : matches === undefined ? loading
            : upcoming[0] ? <p className="panel-note">{upcoming[0].home ? 'vs' : '@'} {upcoming[0].opponent.name} · {shortDate(upcoming[0].date)}, {TIME.format(new Date(upcoming[0].date))}</p>
            : <p className="panel-note">No fixtures listed.</p>}
        </div>
        <div className="panel">
          <div className="panel-h"><h3>Results</h3></div>
          {matches === undefined ? loading : !played.length ? <p className="panel-note">No matches played yet.</p> : (
            <ul className="sched">{played.map(m => { const r = result(m); return (
              <li key={m.id}><span className="d">{shortDate(m.date)}</span><OppLogo m={m} /><span className="o">{m.home ? 'vs' : '@'} {m.opponent.name}</span><span className={`r ${r === 'W' ? 'w' : r === 'L' ? 'l' : 'dr'}`}>{r} {m.goalsFor}-{m.goalsAgainst}</span></li>
            ); })}</ul>
          )}
        </div>
        <div className="panel">
          <div className="panel-h"><h3>Fixtures</h3></div>
          {matches === undefined ? loading : !upcoming.length ? <p className="panel-note">No fixtures listed yet.</p> : (
            <ul className="sched">{upcoming.slice(0, 10).map(m => (
              <li key={m.id}><span className="d">{shortDate(m.date)}</span><OppLogo m={m} /><span className="o">{m.home ? 'vs' : '@'} {m.opponent.name}</span><span className={`r${m.state === 'in' ? ' lv' : ''}`}>{m.state === 'in' ? 'LIVE' : TIME.format(new Date(m.date))}</span></li>
            ))}</ul>
          )}
        </div>
      </div>
    </>
  );
};

export default TeamView;
