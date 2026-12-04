import React from 'react';
import { Game, GameStatus } from '../types';
import { periodLabel } from '../services/espnService';
import { formatKickoffTime } from '../utils/date';

const StatusPill: React.FC<{ game: Game }> = ({ game }) => {
  switch (game.status) {
    case GameStatus.LIVE:
      return <span className="pill live">{periodLabel(game.period)} {game.clock}</span>;
    case GameStatus.HALFTIME:
      return <span className="pill live">Half</span>;
    case GameStatus.FINAL:
      return <span className="pill final">{game.statusLabel}</span>;
    case GameStatus.OFF:
      return <span className="pill off">{game.statusLabel}</span>;
    default:
      return <span className="pill pre">{formatKickoffTime(game.startTime)}</span>;
  }
};

export default StatusPill;
