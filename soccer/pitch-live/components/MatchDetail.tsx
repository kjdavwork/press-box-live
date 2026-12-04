import React, { useEffect, useState } from 'react';
import {
  FormGame, League, LineupPlayer, Match, MatchDetail as MatchDetailData, MatchEvent, MatchStatus, Side, TableRow, TeamStat,
} from '../types';
import { fetchMatchDetail } from '../services/espnService';
import { formatDisplayDate, formatKickoffTime } from '../utils/date';
import StatusPill from './StatusPill';
import TeamLogo from './TeamLogo';
import HalftimeShow from './HalftimeShow';
import { EventIcon, ordinal } from './MatchCard';

interface Props {
  league: League;
  match: Match;
  onClose: () => void;
  /** A team's table row, for the position under its name (V11). */
  rowOf?: (teamId: string) => TableRow | undefined;
}

// The marker shown between two periods on the (newest-first) timeline,
// keyed by the earlier period. Only 1 -> 2 has been seen in real data; the
// extra-time labels follow ESPN's period numbering (3/4 = extra time).
const breakLabelAfterPeriod = (period: number): string =>
  period === 2 ? 'Extra time' : period === 3 ? 'Extra time halftime' : 'Halftime';

const describeEvent = (event: MatchEvent, teamName: string) => {
  const [first, second] = event.players;
  if (event.kind === 'goal') {
    return (
      <>
        {first || 'Goal'}
        {event.variant === 'pen' && ' (pen)'}
        {event.variant === 'og' && ' (OG)'}
        {second && !event.variant && <small>Assist: {second}</small>}
      </>
    );
  }
  if (event.kind === 'sub') {
    return (
      <>
        {first || teamName}
        {second && <small>for {second}</small>}
      </>
    );
  }
  return <>{first || teamName}</>;
};

const shortDate = (iso: string) => {
  const d = new Date(iso);
  return `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
};

// "+240" / "-105": American moneylines always carry their sign.
const formatMoneyline = (moneyline: number): string => (moneyline > 0 ? `+${moneyline}` : `${moneyline}`);

const RESULT_LABEL: Record<FormGame['result'], string> = { W: 'Win', D: 'Draw', L: 'Loss' };

const MatchDetail: React.FC<Props> = ({ league, match, onClose, rowOf }) => {
  const [detail, setDetail] = useState<MatchDetailData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  // Both start closed each time a match is opened.
  const [showMoreStats, setShowMoreStats] = useState(false);
  const [showCommentary, setShowCommentary] = useState(false);
  // V12: at halftime the show sits under the scoreboard; tapping it folds it away for the stats below.
  const [htStats, setHtStats] = useState(false);

  const isInPlay = match.status === MatchStatus.LIVE || match.status === MatchStatus.HALFTIME;

  // The score, clock and status in the header come from the `match` prop,
  // which App.tsx's scoreboard poll keeps fresh. This only loads what the
  // scoreboard doesn't carry: the timeline, team stats and lineups.
  useEffect(() => {
    let cancelled = false;
    let timer: any;

    const load = async () => {
      const fresh = await fetchMatchDetail(league.slug, match.id);
      if (cancelled) return;
      // A failed refresh keeps the last good copy on screen.
      if (fresh) setDetail(fresh);
      setIsLoading(false);
      // Self-rescheduling, so a slow response can't stack up requests.
      if (isInPlay) timer = setTimeout(load, 30000);
    };
    load();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
    // Re-running on the status change also gives one last fetch at full time.
  }, [league.slug, match.id, match.status]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  const isScheduled = match.status === MatchStatus.SCHEDULED;
  const wentToShootout = match.home.shootoutScore !== null && match.away.shootoutScore !== null;

  const renderSide = (side: Side) => {
    const team = match[side];
    const row = rowOf?.(team.id);
    return (
      <div className="side">
        <TeamLogo id={team.id} logo={team.logo} abbreviation={team.abbreviation} color={team.color} />
        <div className="bn">{team.name}</div>
        <div className="br">{side === 'home' ? 'Home' : 'Away'}{row ? ` · ${ordinal(row.rank)}` : ''}</div>
        {match.hasScore && team.scorers && <div className="scorers">{team.scorers}</div>}
      </div>
    );
  };

  const renderEvents = (events: MatchEvent[]) => {
    if (events.length === 0) {
      return <p className="notyet">No goals, cards or substitutions yet.</p>;
    }
    const rows: React.ReactNode[] = [];
    if (match.status === MatchStatus.FINAL) rows.push(<div key="top" className="marker">Full time</div>);
    if (match.status === MatchStatus.HALFTIME) rows.push(<div key="top" className="marker">Halftime</div>);

    let period = events[0].period;
    for (const event of events) {
      if (event.period !== period) {
        rows.push(<div key={`break-${event.period}`} className="marker">{breakLabelAfterPeriod(event.period)}</div>);
        period = event.period;
      }
      const who = <span className="who">{describeEvent(event, match[event.side].shortName)}</span>;
      const icon = <EventIcon kind={event.kind} />;
      rows.push(
        <div key={event.id} className={`ev${event.kind === 'goal' ? ' goal' : ''}`}>
          <div className="h">{event.side === 'home' && <>{who}{icon}</>}</div>
          <div className="min">{event.clock}</div>
          <div className="a">{event.side === 'away' && <>{icon}{who}</>}</div>
        </div>
      );
    }
    rows.push(<div key="kickoff" className="marker">Kickoff</div>);
    return rows;
  };

  const renderStat = (stat: TeamStat) => {
    const home = parseFloat(stat.home) || 0;
    const away = parseFloat(stat.away) || 0;
    const total = home + away || 1;
    return (
      <div key={stat.label} className="stat">
        <span className="v">{stat.home}{stat.unit}</span>
        <div>
          <span className="lab">{stat.label}</span>
          <div className="track">
            <i className="hb" style={{ width: `${(home / total) * 100}%` }} />
            <i className="ab" style={{ width: `${(away / total) * 100}%` }} />
          </div>
        </div>
        <span className="v">{stat.away}{stat.unit}</span>
      </div>
    );
  };

  const renderPlayer = (player: LineupPlayer) => (
    <li key={player.id} className={player.position === 'SUB' && !player.subbedOnAt ? 'unused' : undefined}>
      <span className="n">{player.jersey}</span>
      <span className="nm">
        {player.name}
        {player.marks.map((mark, i) => <EventIcon key={i} kind={mark} />)}
        {player.subbedOnAt && <small className="on">on {player.subbedOnAt}</small>}
        {player.subbedOffAt && <small className="off">off {player.subbedOffAt}</small>}
      </span>
      <span className="p">{player.position === 'SUB' ? '' : player.position}</span>
    </li>
  );

  const renderLineup = (side: Side) => {
    const lineup = detail!.lineups![side];
    const team = match[side];
    return (
      <div className="xi">
        <h5><TeamLogo id={team.id} logo={team.logo} abbreviation={team.abbreviation} color={team.color} />{team.shortName}<span>{lineup.formation}</span></h5>
        <ul>{lineup.starters.map(renderPlayer)}</ul>
        {lineup.bench.length > 0 && (
          <>
            <h6>Substitutes</h6>
            <ul>{lineup.bench.map(renderPlayer)}</ul>
          </>
        )}
      </div>
    );
  };

  const renderForm = (side: Side) => {
    const team = match[side];
    return (
      <div className="fm">
        <h5><TeamLogo id={team.id} logo={team.logo} abbreviation={team.abbreviation} color={team.color} />{team.shortName}</h5>
        <ul>
          {detail!.form[side].map(game => (
            <li key={game.id}>
              <span className="form"><i className={`f${game.result}`} title={RESULT_LABEL[game.result]}>{game.result}</i></span>
              <span className="sc">{game.goalsFor}–{game.goalsAgainst}</span>
              <span>{game.isHome ? 'vs' : 'at'} {game.opponent}</span>
              <span className="d">{formatDisplayDate(new Date(game.date))}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  };

  const hasLineups = Boolean(detail?.lineups);
  const hasForm = Boolean(detail && (detail.form.home.length > 0 || detail.form.away.length > 0));
  const odds = isScheduled ? detail?.odds : null;
  const where = [
    league.name, match.venue, match.city !== match.venue ? match.city : '',
    match.status !== MatchStatus.FINAL ? (detail?.broadcast || match.tv.join(', ')) : '',
    match.status === MatchStatus.FINAL && detail?.attendance ? `Attendance ${detail.attendance.toLocaleString('en-US')}` : '',
  ].filter(Boolean).join(' · ');

  return (
    <div className="modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${match.home.name} v ${match.away.name}`}>
        <div className="sh-top">
          <span className="where">{where}</span>
          <button className="x" onClick={onClose} aria-label="Close" autoFocus>×</button>
        </div>

        <div className="board">
          {renderSide('home')}
          <div className="mid">
            {match.hasScore ? (
              <>
                <div className="bs">{match.home.score}<span>–</span>{match.away.score}</div>
                {wentToShootout && <span className="pens">{match.home.shootoutScore}–{match.away.shootoutScore} on penalties</span>}
                <StatusPill match={match} />
              </>
            ) : isScheduled ? (
              <>
                <span>Kickoff</span>
                <span className="clk">{formatKickoffTime(match.startTime)}</span>
                <span>{shortDate(match.startTime)}</span>
              </>
            ) : (
              <span className="clk">{match.statusLabel}</span>
            )}
          </div>
          {renderSide('away')}
        </div>

        {match.status === MatchStatus.HALFTIME && (htStats
          ? <button className="ht-back" onClick={() => setHtStats(false)}>◀ Back to the halftime show</button>
          : (
            <button className="ht-full" onClick={() => setHtStats(true)} aria-label="Halftime show. Select for the first-half events and stats">
              <HalftimeShow home={match.home} variant="full" />
              <span className="cap"><b>HALFTIME</b><span>{match.home.abbreviation} {match.home.score} – {match.away.score} {match.away.abbreviation}<br />Tap for first-half stats</span></span>
            </button>
          ))}

        {isScheduled ? (
          <div className="sec">
            <p className="notyet">
              {hasLineups
                ? 'Match events appear here once play begins.'
                : 'Lineups appear here about an hour before kickoff, and match events once play begins.'}
            </p>
          </div>
        ) : !match.hasScore ? (
          <div className="sec">
            <p className="notyet">This match was called off before kickoff.</p>
          </div>
        ) : (
          <div className="sec">
            <h4>Match events</h4>
            <div className="tl">
              {detail ? renderEvents(detail.events) : (
                <p className="notyet">{isLoading ? 'Loading match details…' : 'Match details are unavailable right now.'}</p>
              )}
            </div>
          </div>
        )}

        {odds && (
          <div className="sec">
            <h4>Odds{odds.provider && ` · ${odds.provider}`}</h4>
            <div className="odds-bar">
              <i className="hb" style={{ width: `${odds.homeProbability}%` }} />
              <i className="db" style={{ width: `${odds.drawProbability}%` }} />
              <i className="ab" style={{ width: `${odds.awayProbability}%` }} />
            </div>
            <div className="odds-row">
              <div><b>{odds.homeProbability}%</b><span>{match.home.abbreviation} {formatMoneyline(odds.homeMoneyline)}</span></div>
              <div><b>{odds.drawProbability}%</b><span>Draw {formatMoneyline(odds.drawMoneyline)}</span></div>
              <div><b>{odds.awayProbability}%</b><span>{match.away.abbreviation} {formatMoneyline(odds.awayMoneyline)}</span></div>
            </div>
            <p className="notyet" style={{ marginTop: 8, fontSize: 13 }}>
              Chances implied by the moneylines, bookmaker's margin removed.
              {odds.overUnder !== null && ` Over/under ${odds.overUnder} goals.`}
            </p>
          </div>
        )}

        {detail && match.hasScore && detail.stats.length > 0 && (
          <div className="sec">
            <h4>Team stats</h4>
            {detail.stats.map(renderStat)}
            {showMoreStats && detail.moreStats.map(renderStat)}
            {detail.moreStats.length > 0 && (
              <button className="more" onClick={() => setShowMoreStats(open => !open)} aria-expanded={showMoreStats}>
                {showMoreStats ? 'Fewer stats' : 'More stats'}
              </button>
            )}
          </div>
        )}

        {detail?.lineups && (
          <div className="sec">
            <h4>Lineups</h4>
            <div className="twocol">
              {renderLineup('home')}
              {renderLineup('away')}
            </div>
          </div>
        )}

        {detail && match.hasScore && detail.commentary.length > 0 && (
          <div className="sec">
            <h4>Play-by-play</h4>
            {showCommentary && (
              <ol className="pbp">
                {detail.commentary.map(entry => (
                  <li key={entry.id}>
                    <span>{entry.clock}</span>
                    <span>{entry.text}</span>
                  </li>
                ))}
              </ol>
            )}
            <button className="more" onClick={() => setShowCommentary(open => !open)} aria-expanded={showCommentary}>
              {showCommentary ? 'Hide play-by-play' : `Show play-by-play (${detail.commentary.length})`}
            </button>
          </div>
        )}

        {isScheduled && hasForm && (
          <div className="sec">
            <h4>Recent form</h4>
            <div className="twocol">
              {renderForm('home')}
              {renderForm('away')}
            </div>
          </div>
        )}

        {isScheduled && detail && detail.meetings.length > 0 && (
          <div className="sec">
            <h4>Recent meetings</h4>
            <ul className="meet">
              {detail.meetings.map(meeting => (
                <li key={meeting.id}>
                  <span className="d">{formatDisplayDate(new Date(meeting.date))}</span>
                  <span className="t h">{meeting.homeAbbreviation}</span>
                  <span className="sc">{meeting.homeScore}–{meeting.awayScore}</span>
                  <span className="t">{meeting.awayAbbreviation}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default MatchDetail;
