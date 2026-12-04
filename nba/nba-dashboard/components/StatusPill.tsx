import React from 'react';
import { Game, GameStatus } from '../types';
import { periodLabel } from '../services/espnService';
import { formatTipTime } from '../utils/date';

const StatusPill: React.FC<{ game: Game }> = ({ game }) => {
  switch (game.status) {
    case GameStatus.LIVE:
      return <span className="pill live">{periodLabel(game.period)} {game.clock}</span>;
    case GameStatus.END_PERIOD:
      return <span className="pill brk">End {periodLabel(game.period)}</span>;
    case GameStatus.HALFTIME:
      return <span className="pill brk">Halftime</span>;
    case GameStatus.FINAL:
      return <span className="pill final">{game.statusLabel}</span>;
    case GameStatus.OFF:
      return <span className="pill off">{game.statusLabel}</span>;
    default:
      return <span className="pill pre">{formatTipTime(game.startTime)}</span>;
  }
};

export default StatusPill;
