import React from 'react';
import { Game, GameStatus, Team } from '../types';
import { conferenceById } from '../services/espnService';
import { conferenceTag, isLive } from '../utils/games';
import StatusPill from './StatusPill';
import TeamLogo from './TeamLogo';

interface Props {
  game: Game;
  onClick: () => void;
  /** The My Team favorite plays in it (V6). */
  mine?: boolean;
}

const recordLine = (t: Team): string => {
  const conf = conferenceById(t.conferenceId);
  const confPart = t.confRecord && t.confRecord !== '0-0' && conf && t.conferenceId !== '18'
    ? `${t.confRecord} ${conf.short}` : '';
  return [t.record, confPart].filter(Boolean).join(' · ');
};

const TeamRow: React.FC<{ game: Game; side: 'home' | 'away' }> = ({ game, side }) => {
  const team = game[side];
  const other = game[side === 'home' ? 'away' : 'home'];
  const lost = game.status === GameStatus.FINAL && team.score < other.score;
  const hasBall = game.situation?.possessionTeamId === team.id;
  return (
    <div className={`team${lost ? ' lost' : ''}`}>
      <TeamLogo teamId={team.id} logo={team.logo} abbreviation={team.abbreviation} color={team.color} />
      <div className="t-name">
        <div className="nm">
          {team.rank && <span className="rk">{team.rank}</span>}
          <span className="nm-text">{team.shortName}</span>
          {hasBall && <span className="poss" title="Has the ball">●</span>}
        </div>
        <div className="rec">{recordLine(team)}</div>
      </div>
      <div className="score">{game.status === GameStatus.SCHEDULED ? '' : team.score}</div>
    </div>
  );
};

const Footer: React.FC<{ game: Game }> = ({ game }) => {
  if (isLive(game)) {
    if (game.status === GameStatus.HALFTIME) return <span>Halftime</span>;
    const s = game.situation;
    return (
      <>
        {s?.downDistance ? <b>{s.downDistance}</b> : <span>Between plays</span>}
        {s?.isRedZone && <span className="rz">RED ZONE</span>}
      </>
    );
  }
  if (game.status === GameStatus.SCHEDULED) {
    return <span className="lead">{[game.note, game.venue].filter(Boolean).join(' · ') || 'Kickoff ahead'}</span>;
  }
  const leader = game.leaders.find(l => l.category === 'PASS') || game.leaders[0];
  return leader
    ? <span className="lead">{leader.category} · <b>{leader.athlete}</b> {leader.value}</span>
    : <span />;
};

const GameCard: React.FC<Props> = ({ game, onClick, mine }) => (
  <button
    className={`card${isLive(game) ? ' is-live' : ''}${mine ? ' mine' : ''}`}
    onClick={onClick}
    aria-label={`${game.away.shortName} at ${game.home.shortName}`}
  >
    <div className="c-top">
      <StatusPill game={game} />
      <span className="tv">{game.broadcasts.join(', ')}</span>
      <span className="tag">{conferenceTag(game)}</span>
    </div>
    <TeamRow game={game} side="away" />
    <TeamRow game={game} side="home" />
    <div className="c-foot"><Footer game={game} /></div>
  </button>
);

export default GameCard;
