import React, { useEffect, useState } from 'react';
import { Game, GameStatus, RankEntry, Rankings, StandingRow } from '../types';
import { conferenceById, fetchStandings } from '../services/espnService';
import { isLive } from '../utils/games';
import TeamLogo from './TeamLogo';
import { formatDisplayDate } from '../utils/date';

/** This week's result for a team, from the games on the board. */
const WeekResult: React.FC<{ teamId: string; games: Game[] }> = ({ teamId, games }) => {
  const g = games.find(x => x.home.id === teamId || x.away.id === teamId);
  if (!g) return <span className="res">Bye</span>;
  const atHome = g.home.id === teamId;
  const me = atHome ? g.home : g.away;
  const op = atHome ? g.away : g.home;
  const vs = atHome || g.neutralSite ? 'vs' : '@';
  if (g.status === GameStatus.SCHEDULED || g.status === GameStatus.OFF) return <span className="res">{vs} {op.abbreviation}</span>;
  if (isLive(g)) return <span className="res lv">LIVE {me.score}–{op.score}</span>;
  const won = me.score > op.score;
  return <span className={`res ${won ? 'w' : 'l'}`}>{won ? 'W' : 'L'} {me.score}–{op.score} {vs} {op.abbreviation}</span>;
};

export const RankingsPanel: React.FC<{ rankings: Rankings | null | undefined; games: Game[]; week: number }> = ({ rankings, games, week }) => {
  // CFP is empty until the committee's first release; fall back to AP then.
  const hasCfp = !!rankings && rankings.cfp.length > 0;
  const [poll, setPoll] = useState<'cfp' | 'ap'>('cfp');
  const active: 'cfp' | 'ap' = hasCfp ? poll : 'ap';
  const rows: RankEntry[] = rankings ? rankings[active] : [];
  return (
    <div className="panel">
      <div className="panel-h">
        <h3>Rankings</h3>
        <div className="seg" role="group" aria-label="Poll">
          <button aria-pressed={active === 'cfp'} disabled={!hasCfp} onClick={() => setPoll('cfp')}
            title={hasCfp ? undefined : 'The committee has not released rankings yet'}>CFP</button>
          <button aria-pressed={active === 'ap'} onClick={() => setPoll('ap')}>AP</button>
        </div>
      </div>
      {rankings === undefined ? <p className="panel-note">Loading…</p>
        : rankings === null ? <p className="panel-note">Couldn't load rankings from ESPN.</p> : (
        <ol className="rows">
          {rows.map(r => (
            <li key={r.teamId}>
              <span className="r">{r.rank}</span>
              <span className="t">{r.name}<small>{r.record}</small></span>
              <WeekResult teamId={r.teamId} games={games} />
            </li>
          ))}
        </ol>
      )}
      <p className="panel-note">
        {active === 'cfp' && rankings?.cfpDate
          ? `Committee rankings released ${formatDisplayDate(new Date(rankings.cfpDate))}, with each team's week ${week} result.`
          : `Current rankings, with each team's week ${week} result.`}
      </p>
    </div>
  );
};

export const StandingsPanel: React.FC<{ conferenceId: string; season: number }> = ({ conferenceId, season }) => {
  const [rows, setRows] = useState<StandingRow[] | null | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    setRows(undefined);
    fetchStandings(conferenceId, season).then(r => { if (!cancelled) setRows(r); });
    return () => { cancelled = true; };
  }, [conferenceId, season]);
  const conf = conferenceById(conferenceId);
  const independents = conferenceId === '18';
  return (
    <div className="panel">
      <div className="panel-h"><h3>{conf?.name ?? 'Conference'} {independents ? 'Records' : 'Standings'}</h3></div>
      {rows === undefined ? <p className="panel-note">Loading…</p>
        : rows === null ? <p className="panel-note">Couldn't load standings from ESPN.</p>
        : rows.length === 0 ? <p className="panel-note">No standings published yet.</p>
        : (
          <div className="ls-wrap">
            <table className="stand">
              <thead><tr><th>Team</th>{!independents && <th>Conf</th>}<th>Overall</th><th>Strk</th></tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.teamId}>
                    <td><span className="st-team"><TeamLogo teamId={r.teamId} logo={r.logo} abbreviation="" color="#5a6476" size="xs" />{r.name}</span></td>
                    {!independents && <td>{r.confRecord || '–'}</td>}
                    <td>{r.overall || '–'}</td>
                    <td>{r.streak || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <p className="panel-note">ESPN standings, {season} season.</p>
    </div>
  );
};
