import React from 'react';
import { Game, GameStatus, Team } from '../types';
import HalftimeShow from './HalftimeShow';
import TeamLogo from './TeamLogo';
import { ordinal } from '../utils/ordinal';
import { formatKickoffTime } from '../utils/nflDate';

interface Props {
  game: Game;
  onClick: () => void;
  /** The My Team favorite plays in it (V34): a gold edge and a "★ My Team" tag. */
  mine?: boolean;
  /** The favorites' ids (V37: up to 5), for the ★ beside their names. */
  favIds?: string[];
}

/** The possession football (V36). */
export const Ball: React.FC = () => (
  <svg className="ball" viewBox="0 0 17 11" role="img" aria-label="Has the ball">
    <ellipse cx="8.5" cy="5.5" rx="8" ry="5" /><path d="M5 5.5h7M6.5 4v3M8.5 4v3M10.5 4v3" />
  </svg>
);

/** Timeouts left as three dots (V36). */
export const Pips: React.FC<{ n: number }> = ({ n }) => (
  <span className="pips" title={`${n} timeout${n === 1 ? '' : 's'} left`}>
    {[0, 1, 2].map(i => <i key={i} className={i < n ? '' : 'u'} />)}
  </span>
);

export const StatusPill: React.FC<{ game: Game }> = ({ game }) => {
  if (game.status === GameStatus.LIVE) return <span className="pill live">Q{game.quarter} · {game.clock}</span>;
  if (game.status === GameStatus.HALFTIME) return <span className="pill brk">Halftime</span>;
  if (game.status === GameStatus.FINAL) return <span className="pill final">{game.quarter > 4 ? 'Final/OT' : 'Final'}</span>;
  return <span className="pill pre">{formatKickoffTime(game.startTime)}</span>;
};

const TeamRow: React.FC<{ game: Game; team: Team; other: Team; favIds?: string[] }> = ({ game, team, other, favIds }) => {
  const isLive = game.status === GameStatus.LIVE;
  const lost = game.status === GameStatus.FINAL && team.score < other.score;
  return (
    <div className={`team${lost ? ' lost' : ''}`}>
      <TeamLogo logo={team.logo} abbreviation={team.abbreviation} color={team.color} />
      <div className="t-name">
        <div className="nm">
          {team.shortName || team.name}
          {favIds?.includes(team.id) && <span className="fav">★</span>}
          {isLive && team.possession && <Ball />}
        </div>
        <div className="rec">{team.record || ''}</div>
      </div>
      {isLive ? <Pips n={team.timeoutsLeft} /> : <span />}
      <span className="score">{game.status === GameStatus.SCHEDULED ? '' : team.score}</span>
    </div>
  );
};

const GameCard: React.FC<Props> = ({ game, onClick, mine, favIds }) => {
  const isLive = game.status === GameStatus.LIVE;
  const isHalftime = game.status === GameStatus.HALFTIME;
  const dd = isLive && game.down > 0 ? `${ordinal(game.down)} & ${game.distance}` : '';

  return (
    <button type="button" onClick={onClick} className={`card${isLive ? ' is-live' : ''}${mine ? ' mine' : ''}`}
      aria-label={`${game.awayTeam.name} at ${game.homeTeam.name}`}>
      <div className="c-top">
        <StatusPill game={game} />
        <span className="tv">{(game.tv || []).join(' · ')}</span>
        {dd && <span className="dd">{dd}</span>}
        {mine && <span className="star">★ My Team</span>}
      </div>
      <TeamRow game={game} team={game.awayTeam} other={game.homeTeam} favIds={favIds} />
      <TeamRow game={game} team={game.homeTeam} other={game.awayTeam} favIds={favIds} />
      {isLive && game.lastPlay ? (
        <div className="c-foot"><span className="lp">{game.lastPlay}</span></div>
      ) : isHalftime ? (
        <div className="c-foot ht">
          <span className="ht-strip">
            <HalftimeShow variant="compact" homeTeam={game.homeTeam} />
          </span>
        </div>
      ) : (
        <div className="c-pad" />
      )}
    </button>
  );
};

export default GameCard;
