import { useState } from 'react';
import { getSeriesStatus, isEliminated, hasWonSeries, getSeriesGames } from '../utils/playoffUtils';

function PlayoffStatus({ series, seasonSeriesStats, seriesBrief, seriesBriefLoading, seriesGames, favoriteTeam, allTeamSeries, teamSchedule, aiEnabled }) {
  const [expandedRound, setExpandedRound] = useState(null);

  if (!series) return null;

  const {
    roundName,
    roundCode,
    opponent,
    opponentName,
    teamWins,
    opponentWins
  } = series;

  const eliminated = isEliminated(teamWins, opponentWins);
  const seriesWon = hasWonSeries(teamWins);
  const status = getSeriesStatus(teamWins, opponentWins);

  const formatGameDate = (dateStr) => {
    if (!dateStr) return 'TBD';
    // Parse date parts directly to avoid UTC→local timezone shift
    const [, month, day] = dateStr.split('-').map(Number);
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${months[month - 1]} ${day}`;
  };

  const pastRounds = (allTeamSeries || []).filter(s => s.isComplete);

  return (
    <div className="playoff-status">
      <div className="playoff-header">
        <span className="playoff-icon">🏒</span>
        <span className="playoff-round-name">{roundName}</span>
      </div>

      <div className="playoff-details">

        {/* Past completed rounds */}
        {pastRounds.length > 0 && (
          <div className="past-rounds-section">
            <div className="past-rounds-title">PREVIOUS ROUNDS</div>
            {pastRounds.map(pr => {
              const isExpanded = expandedRound === pr.round;
              const pastGames = teamSchedule
                ? getSeriesGames(teamSchedule, favoriteTeam, pr.opponent)
                : [];
              return (
                <div key={pr.round} className="past-round">
                  <div
                    className="past-round-summary"
                    onClick={() => setExpandedRound(isExpanded ? null : pr.round)}
                  >
                    <span className={`past-round-result ${pr.won ? 'round-won' : 'round-lost'}`}>
                      {pr.won ? '✅' : '❌'}
                    </span>
                    <span className="past-round-name">{pr.roundName}</span>
                    <span className="past-round-score">
                      {pr.won ? `Won ${pr.teamWins}-${pr.opponentWins}` : `Lost ${pr.opponentWins}-${pr.teamWins}`} vs {pr.opponent}
                    </span>
                    <span className="past-round-toggle">{isExpanded ? '▼' : '▶'}</span>
                  </div>
                  {isExpanded && pastGames.length > 0 && (
                    <div className="past-round-games">
                      {pastGames.map(game => (
                        <div key={game.gameNumber} className={`series-game ${game.isFinal ? 'game-final' : 'game-upcoming'}`}>
                          <div className="game-number">Game {game.gameNumber}</div>
                          <div className="game-details">
                            <div className="game-location">{game.isHome ? '🏠 Home' : '✈️ Away'}</div>
                            <div className="game-date">{formatGameDate(game.date)}</div>
                            {game.isFinal && game.teamScore !== null && (
                              <div className={`game-result ${game.won ? 'game-won' : 'game-lost'}`}>
                                {game.isHome
                                  ? `${favoriteTeam} ${game.teamScore}–${game.oppScore} ${pr.opponent}`
                                  : `${pr.opponent} ${game.oppScore}–${game.teamScore} ${favoriteTeam}`
                                }
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="playoff-round-code">{roundCode}</div>
        <div className="playoff-opponent">vs {opponentName}</div>

        {/* Season Series Stats */}
        {seasonSeriesStats && (
          <div className="season-series-stats">
            <div className="season-series-title">REGULAR SEASON</div>
            <div className="season-series-record">
              Record: {seasonSeriesStats.record} ({seasonSeriesStats.gamesPlayed} GP)
            </div>
            <div className="season-series-goals">
              Goals: {seasonSeriesStats.goalsFor} for, {seasonSeriesStats.goalsAgainst} against
            </div>
            {seasonSeriesStats.lastGame && (
              <div className="season-series-last">
                Last: {seasonSeriesStats.lastGame.won ? 'W' : 'L'} {seasonSeriesStats.lastGame.teamScore}-{seasonSeriesStats.lastGame.oppScore}
              </div>
            )}
          </div>
        )}

        {/* AI Series Brief (v1.15.1: only when the server has an AI key) */}
        {aiEnabled && <div className="series-brief-section">
          <div className="series-brief-title">🤖 AI SERIES PREVIEW</div>
          {seriesBriefLoading ? (
            <div className="series-brief-loading">Analyzing matchup...</div>
          ) : seriesBrief ? (
            <div className="series-brief-content">{seriesBrief}</div>
          ) : null}
        </div>}

        {/* Series Schedule — always visible */}
        <div className="series-schedule-section">
          <div className="series-schedule-title">📅 SERIES SCHEDULE</div>
          <div className="series-games-list">
            {seriesGames && seriesGames.length > 0 ? (
              seriesGames.map(game => (
                <div key={game.gameNumber} className={`series-game ${game.isFinal ? 'game-final' : 'game-upcoming'}`}>
                  <div className="game-number">Game {game.gameNumber}</div>
                  <div className="game-details">
                    <div className="game-location">{game.isHome ? '🏠 Home' : '✈️ Away'}</div>
                    <div className="game-date">{formatGameDate(game.date)}</div>
                    {game.isFinal && game.teamScore !== null ? (
                      <div className={`game-result ${game.won ? 'game-won' : 'game-lost'}`}>
                        {game.isHome
                          ? `${favoriteTeam} ${game.teamScore}–${game.oppScore} ${opponent}`
                          : `${opponent} ${game.oppScore}–${game.teamScore} ${favoriteTeam}`
                        }
                      </div>
                    ) : game.time ? (
                      <div className="game-time">
                        {new Date(game.time).toLocaleTimeString('en-US', {
                          hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
                        })}
                      </div>
                    ) : (
                      <div className="game-time">TBD</div>
                    )}
                  </div>
                </div>
              ))
            ) : (
              [1, 2, 3, 4, 5, 6, 7].map(gameNum => (
                <div key={gameNum} className="series-game game-upcoming">
                  <div className="game-number">Game {gameNum}</div>
                  <div className="game-details">
                    <div className="game-location">TBD</div>
                    <div className="game-date">TBD</div>
                    <div className="game-time">Not scheduled</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Series score — only show when games have been played */}
        <div className={`playoff-series-status ${eliminated ? 'eliminated' : seriesWon ? 'won' : ''}`}>
          {status}
        </div>
        <div className="playoff-target">First to 4 wins</div>
      </div>
    </div>
  );
}

export default PlayoffStatus;
