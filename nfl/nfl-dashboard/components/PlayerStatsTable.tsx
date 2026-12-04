import React from 'react';
import { PlayerStats } from '../types';

interface Props {
  players: PlayerStats[];
  teamColor: string;
  viewMode: 'offense' | 'defense';
}

// V36 (the family look): the same players and numbers as before, as compact
// box-score tables (Passing / Rushing / Receiving, or Defense).
type Col = [string, (p: PlayerStats) => React.ReactNode];

const BoxTable: React.FC<{ title: string; rows: PlayerStats[]; cols: Col[] }> = ({ title, rows, cols }) => (
  <div className="box-wrap">
    <table className="box">
      <thead><tr><th>{title}</th>{cols.map(([h]) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>
        {rows.map(p => (
          <tr key={p.id}>
            <td>{p.name}{p.position && p.position !== 'N/A' ? <span className="pos"> {p.position}</span> : null}</td>
            {cols.map(([h, f]) => <td key={h}>{f(p)}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const PlayerStatsTable: React.FC<Props> = ({ players, viewMode }) => {
  // Offensive filters
  const qbs = players.filter(p => p.position === 'QB' || (p.passingYards !== undefined && p.passingYards > 0));
  const rbs = players.filter(p => p.position === 'RB' || p.position === 'FB' || (p.rushingAttempts !== undefined && p.rushingAttempts > 0));
  const receivers = players.filter(p => p.position === 'WR' || p.position === 'TE' || (p.receptions !== undefined && p.receptions > 0));

  // Defensive filters
  const defenders = players.filter(p =>
    (p.totalTackles !== undefined && p.totalTackles > 0) ||
    (p.sacks !== undefined && p.sacks > 0) ||
    (p.defensiveInterceptions !== undefined && p.defensiveInterceptions > 0) ||
    (p.pd !== undefined && p.pd > 0)
  ).sort((a, b) => (b.totalTackles || 0) - (a.totalTackles || 0));

  if (players.length === 0) return <p className="box-empty">No stats yet.</p>;

  if (viewMode === 'defense') {
    if (!defenders.length) return <p className="box-empty">No defensive stats recorded.</p>;
    return (
      <BoxTable title="Defense" rows={defenders} cols={[
        ['TOT', p => p.totalTackles || 0], ['SOLO', p => p.soloTackles || 0], ['SCK', p => p.sacks || 0],
        ['TFL', p => p.tfl || 0], ['PD', p => p.pd || 0], ['INT', p => p.defensiveInterceptions || 0],
        ['FF/FR', p => `${p.forcedFumbles || 0}/${p.fumblesRecovered || 0}`],
      ]} />
    );
  }

  return (
    <>
      {qbs.length > 0 && <BoxTable title="Passing" rows={qbs} cols={[
        ['C/ATT', p => p.completionsAttempts || '0/0'], ['YDS', p => p.passingYards || 0], ['TD', p => p.passingTDs || 0], ['INT', p => p.interceptions || 0],
      ]} />}
      {rbs.length > 0 && <BoxTable title="Rushing" rows={rbs} cols={[
        ['CAR', p => p.rushingAttempts || 0], ['YDS', p => p.rushingYards || 0], ['TD', p => p.rushingTDs || 0],
      ]} />}
      {receivers.length > 0 && <BoxTable title="Receiving" rows={receivers} cols={[
        ['REC', p => p.receptions || 0], ['YDS', p => p.receivingYards || 0], ['TD', p => p.receivingTDs || 0],
      ]} />}
    </>
  );
};

export default PlayerStatsTable;
