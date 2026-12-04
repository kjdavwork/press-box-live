import React from 'react';
import { EventKind, Match, MatchStatus, Side, TableRow } from '../types';
import StatusPill from './StatusPill';
import TeamLogo from './TeamLogo';
import HalftimeShow from './HalftimeShow';

interface Props {
  match: Match;
  onClick: () => void;
  /** The My Team favorite for this league, if any (V9). */
  /** The favorites' ids (V13: up to 5, across leagues). */
  favIds?: string[];
  /** A team's table row, for "4th · 22 pts" before kickoff (V11). */
  rowOf?: (teamId: string) => TableRow | undefined;
}

export const EVENT_KIND_LABEL: Record<EventKind, string> = {
  goal: 'Goal',
  yellow: 'Yellow card',
  red: 'Red card',
  sub: 'Substitution',
};

export const ordinal = (n: number) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');

export const EventIcon: React.FC<{ kind: EventKind }> = ({ kind }) =>
  kind === 'goal' ? <span className="ball" title="Goal" />
    : kind === 'red' ? <span className="rc" title="Red card" />
    : kind === 'yellow' ? <span className="yc" title="Yellow card" />
    : <span className="sub" title="Substitution">⇄</span>;

// V11 (the family look): home team first (soccer convention), scorer lines,
// red-card marks, table position before kickoff, the latest goal or card while live.
const MatchCard: React.FC<Props> = ({ match, onClick, favIds = [], rowOf }) => {
  const notStarted = match.status === MatchStatus.SCHEDULED || !match.hasScore;
  const isInPlay = match.status === MatchStatus.LIVE || match.status === MatchStatus.HALFTIME;
  const mine = favIds.includes(match.home.id) || favIds.includes(match.away.id);

  const renderRow = (side: Side) => {
    const team = match[side];
    const other = match[side === 'home' ? 'away' : 'home'];
    const lost = match.status === MatchStatus.FINAL && (team.score < other.score
      || (team.score === other.score && team.shootoutScore !== null && other.shootoutScore !== null && team.shootoutScore < other.shootoutScore));
    const row = notStarted ? rowOf?.(team.id) : undefined;
    const sub = notStarted ? (row ? `${ordinal(row.rank)} · ${row.points} pts` : '') : team.scorers;
    return (
      <div className={`team${lost ? ' lost' : ''}`}>
        <TeamLogo id={team.id} logo={team.logo} abbreviation={team.abbreviation} color={team.color} />
        <div className="t-name">
          <div className="nm">
            {team.shortName}
            {favIds.includes(team.id) && <span className="fav">★</span>}
            {Array.from({ length: team.redCards }, (_, i) => <span key={i} className="rc" title="Red card" />)}
          </div>
          <div className="rec">{sub || ' '}</div>
        </div>
        <span className="score">
          {notStarted ? '' : team.score}
          {!notStarted && match.status === MatchStatus.FINAL && team.shootoutScore !== null && <small>({team.shootoutScore})</small>}
        </span>
      </div>
    );
  };

  const latest = isInPlay ? match.latestEvent : null;
  const cls = ['card', match.status === MatchStatus.LIVE && 'is-live', match.status === MatchStatus.OFF && 'off', mine && 'mine'].filter(Boolean).join(' ');

  return (
    <button className={cls} onClick={onClick}>
      <div className="c-top">
        <StatusPill match={match} />
        <span className="tv">{match.tv.join(' · ')}</span>
        {mine && <span className="star">★ My Team</span>}
      </div>
      {renderRow('home')}
      {renderRow('away')}
      {match.status === MatchStatus.HALFTIME ? (
        // V12: the halftime show's strip, in the home team's colours, in place of the latest event.
        <div className="c-foot ht"><span className="ht-strip"><HalftimeShow home={match.home} variant="compact" /><span>Halftime</span></span></div>
      ) : latest ? (
        <div className="c-foot">
          <EventIcon kind={latest.kind} />
          <span className="lp">
            <b>{latest.clock}</b>
            {EVENT_KIND_LABEL[latest.kind]}
            {latest.player && ` · ${latest.player}`}
            {latest.teamAbbreviation && ` (${latest.teamAbbreviation})`}
          </span>
        </div>
      ) : <div className="c-pad" />}
    </button>
  );
};

export default MatchCard;
