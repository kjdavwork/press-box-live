import React from 'react';
import { PlayerStats } from '../types';

// Ported from the NFL app's PlayerStatsTable (same ESPN box-score columns),
// restyled with this app's plain CSS classes.

interface Props {
  players: PlayerStats[];
  viewMode: 'offense' | 'defense';
}

interface Column {
  label: string;
  value: (p: PlayerStats) => string | number;
}

const Table: React.FC<{ title: string; rows: PlayerStats[]; columns: Column[] }> = ({ title, rows, columns }) =>
  rows.length === 0 ? null : (
    <div className="ps-block">
      <h5>{title}</h5>
      <div className="ls-wrap">
        <table className="ps">
          <thead>
            <tr><th>Player</th>{columns.map(c => <th key={c.label}>{c.label}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(p => (
              <tr key={p.id}>
                <td>{p.name}{p.position && <small>{p.position}</small>}</td>
                {columns.map(c => <td key={c.label}>{c.value(p)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

const PlayerStatsTable: React.FC<Props> = ({ players, viewMode }) => {
  if (players.length === 0) return <p className="muted">No player stats yet.</p>;

  if (viewMode === 'defense') {
    const defenders = players
      .filter(p => (p.totalTackles || 0) > 0 || (p.sacks || 0) > 0 || (p.defensiveInterceptions || 0) > 0)
      .sort((a, b) => (b.totalTackles || 0) - (a.totalTackles || 0))
      .slice(0, 12);
    return (
      <Table title="Defense" rows={defenders} columns={[
        { label: 'TOT', value: p => p.totalTackles || 0 },
        { label: 'TFL', value: p => p.tfl || 0 },
        { label: 'SCK', value: p => p.sacks || 0 },
        { label: 'INT', value: p => p.defensiveInterceptions || 0 },
      ]} />
    );
  }

  return (
    <>
      <Table title="Passing" rows={players.filter(p => p.completionsAttempts !== undefined)} columns={[
        { label: 'C/ATT', value: p => p.completionsAttempts || '0/0' },
        { label: 'YDS', value: p => p.passingYards || 0 },
        { label: 'TD', value: p => p.passingTDs || 0 },
        { label: 'INT', value: p => p.interceptions || 0 },
      ]} />
      <Table title="Rushing" rows={players.filter(p => p.rushingAttempts !== undefined)} columns={[
        { label: 'CAR', value: p => p.rushingAttempts || 0 },
        { label: 'YDS', value: p => p.rushingYards || 0 },
        { label: 'TD', value: p => p.rushingTDs || 0 },
      ]} />
      <Table title="Receiving" rows={players.filter(p => p.receptions !== undefined)} columns={[
        { label: 'REC', value: p => p.receptions || 0 },
        { label: 'YDS', value: p => p.receivingYards || 0 },
        { label: 'TD', value: p => p.receivingTDs || 0 },
      ]} />
    </>
  );
};

export default PlayerStatsTable;
