// NHL Playoff Utilities
import { getTodayString } from './gameUtils';

/**
 * Detect if we're currently in playoff season
 * @param {Array} games - Array of games from schedule
 * @returns {boolean}
 */
export const isPlayoffSeason = (games) => {
  if (!games || games.length === 0) return false;

  // Check if any game has gameType === 3 (playoffs)
  return games.some(game => game.gameType === 3);
};

/**
 * Decide whether the Playoffs tab should be shown at all: once playoffs are
 * underway, or within 2 weeks of the regular season's final game.
 * @param {Array} games - Team's full season schedule
 * @returns {boolean}
 */
export const isNearOrInPlayoffs = (games) => {
  if (!games || games.length === 0) return false;
  if (isPlayoffSeason(games)) return true;

  const regularSeasonDates = games
    .filter(game => game.gameType === 2)
    .map(game => game.gameDate)
    .sort();
  if (regularSeasonDates.length === 0) return false;

  const lastRegSeasonDate = regularSeasonDates[regularSeasonDates.length - 1];
  const today = new Date(getTodayString() + 'T12:00:00');
  const lastGame = new Date(lastRegSeasonDate + 'T12:00:00');
  const daysUntilEnd = (lastGame - today) / (1000 * 60 * 60 * 24);

  return daysUntilEnd >= 0 && daysUntilEnd <= 14;
};

/**
 * Get playoff series for a specific team
 * @param {Object} playoffBracket - Playoff bracket data from API
 * @param {string} teamAbbrev - Team abbreviation (e.g., 'TBL')
 * @returns {Object|null} Series object or null if not found
 */
export const getTeamSeries = (playoffBracket, teamAbbrev) => {
  if (!playoffBracket || !playoffBracket.series) return null;

  // Find every series involving the team, then take the highest-round one (the
  // active/current series) — the API response isn't guaranteed to be in round order,
  // so a team that has already finished an earlier round needs this, not just the first match.
  const matches = playoffBracket.series
    .filter(series => series.topSeedTeam?.abbrev === teamAbbrev || series.bottomSeedTeam?.abbrev === teamAbbrev)
    .sort((a, b) => a.playoffRound - b.playoffRound);

  if (matches.length === 0) return null;

  const series = matches[matches.length - 1];
  const topSeed = series.topSeedTeam?.abbrev;
  const isTopSeed = topSeed === teamAbbrev;
  const opponent = isTopSeed ? series.bottomSeedTeam : series.topSeedTeam;
  const teamWins = isTopSeed ? series.topSeedWins : series.bottomSeedWins;
  const opponentWins = isTopSeed ? series.bottomSeedWins : series.topSeedWins;

  return {
    round: series.playoffRound,
    roundName: series.seriesTitle || getRoundName(series.playoffRound),
    roundCode: series.seriesAbbrev,
    opponent: opponent?.abbrev || 'TBD',
    opponentName: opponent?.name?.default || 'To Be Determined',
    teamWins,
    opponentWins,
    seriesLetter: series.seriesLetter,
    topSeedHome: series.topSeedHome || false
  };
};

/**
 * Get series status text
 * @param {number} teamWins - Team's wins in series
 * @param {number} opponentWins - Opponent's wins in series
 * @returns {string}
 */
export const getSeriesStatus = (teamWins, opponentWins) => {
  if (teamWins === opponentWins) {
    return `Series tied ${teamWins}-${opponentWins}`;
  } else if (teamWins > opponentWins) {
    return `Leading ${teamWins}-${opponentWins}`;
  } else {
    return `Trailing ${opponentWins}-${teamWins}`;
  }
};

/**
 * Check if team is eliminated
 * @param {number} teamWins - Team's wins in series
 * @param {number} opponentWins - Opponent's wins in series
 * @returns {boolean}
 */
export const isEliminated = (teamWins, opponentWins) => {
  return opponentWins >= 4;
};

/**
 * Check if series is won by team
 * @param {number} teamWins - Team's wins in series
 * @returns {boolean}
 */
export const hasWonSeries = (teamWins) => {
  return teamWins >= 4;
};

/**
 * Get round display name
 * @param {number} roundNumber - Round number (1-4)
 * @returns {string}
 */
export const getRoundName = (roundNumber) => {
  const rounds = {
    1: 'First Round',
    2: 'Second Round',
    3: 'Conference Finals',
    4: 'Stanley Cup Finals'
  };
  return rounds[roundNumber] || 'Playoffs';
};

/**
 * Get ALL series for a team across all playoff rounds
 * Returns array sorted by round number
 */
export const getAllTeamSeries = (playoffBracket, teamAbbrev) => {
  if (!playoffBracket?.series) return [];

  return playoffBracket.series
    .filter(s => s.topSeedTeam?.abbrev === teamAbbrev || s.bottomSeedTeam?.abbrev === teamAbbrev)
    .map(s => {
      const isTopSeed = s.topSeedTeam?.abbrev === teamAbbrev;
      const opponent = isTopSeed ? s.bottomSeedTeam : s.topSeedTeam;
      const teamWins = isTopSeed ? s.topSeedWins : s.bottomSeedWins;
      const opponentWins = isTopSeed ? s.bottomSeedWins : s.topSeedWins;
      const isComplete = teamWins >= 4 || opponentWins >= 4;
      const won = teamWins >= 4;
      return {
        round: s.playoffRound,
        roundName: s.seriesTitle || getRoundName(s.playoffRound),
        roundCode: s.seriesAbbrev,
        opponent: opponent?.abbrev || 'TBD',
        opponentName: opponent?.name?.default || 'TBD',
        teamWins,
        opponentWins,
        seriesLetter: s.seriesLetter,
        isComplete,
        won
      };
    })
    .sort((a, b) => a.round - b.round);
};

/**
 * Calculate season series stats between team and opponent
 * @param {Object} teamSchedule - Team's schedule data from API
 * @param {string} teamAbbrev - Team abbreviation (e.g., 'TBL')
 * @param {string} opponentAbbrev - Opponent abbreviation (e.g., 'MTL')
 * @returns {Object|null} Season series stats or null
 */
export const getSeasonSeriesStats = (teamSchedule, teamAbbrev, opponentAbbrev) => {
  if (!teamSchedule || !teamSchedule.games) return null;
  
  // Filter for completed regular season games against this opponent
  const matchups = teamSchedule.games.filter(game => {
    // Must be completed
    if (game.gameState !== 'FINAL' && game.gameState !== 'OFF') return false;
    
    // Must be regular season (gameType === 2)
    if (game.gameType !== 2) return false;
    
    // Must be against the opponent
    const isHome = game.homeTeam.abbrev === teamAbbrev;
    const opponent = isHome ? game.awayTeam.abbrev : game.homeTeam.abbrev;
    
    return opponent === opponentAbbrev;
  });
  
  if (matchups.length === 0) return null;
  
  // Calculate wins/losses/OT losses
  let wins = 0;
  let losses = 0;
  let otLosses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  let lastGame = null;
  
  matchups.forEach(game => {
    const isHome = game.homeTeam.abbrev === teamAbbrev;
    const teamScore = isHome ? game.homeTeam.score : game.awayTeam.score;
    const oppScore = isHome ? game.awayTeam.score : game.homeTeam.score;
    
    goalsFor += teamScore || 0;
    goalsAgainst += oppScore || 0;
    
    // Determine win/loss/OT loss
    if (teamScore > oppScore) {
      wins++;
    } else if (teamScore < oppScore) {
      // Check if OT/SO loss (game has period > 3)
      if (game.periodDescriptor?.number > 3) {
        otLosses++;
      } else {
        losses++;
      }
    }
    
    // Track most recent game
    if (!lastGame || game.gameDate > lastGame.gameDate) {
      lastGame = {
        date: game.gameDate,
        teamScore,
        oppScore,
        won: teamScore > oppScore
      };
    }
  });
  
  return {
    gamesPlayed: matchups.length,
    wins,
    losses,
    otLosses,
    record: `${wins}-${losses}-${otLosses}`,
    goalsFor,
    goalsAgainst,
    lastGame
  };
};

/**
 * Get playoff series games schedule
 * @param {Object} teamSchedule - Team's schedule data from API
 * @param {string} teamAbbrev - Team abbreviation (e.g., 'TBL')
 * @param {string} opponentAbbrev - Opponent abbreviation (e.g., 'MTL')
 * @returns {Array} Array of playoff games in the series
 */
export const getSeriesGames = (teamSchedule, teamAbbrev, opponentAbbrev) => {
  if (!teamSchedule || !teamSchedule.games) return [];
  
  // Filter for playoff games against this opponent
  const playoffGames = teamSchedule.games
    .filter(game => {
      // Must be playoff game (gameType === 3)
      if (game.gameType !== 3) return false;
      
      // Must be against the opponent
      const isHome = game.homeTeam.abbrev === teamAbbrev;
      const opponent = isHome ? game.awayTeam.abbrev : game.homeTeam.abbrev;
      
      return opponent === opponentAbbrev;
    })
    .sort((a, b) => a.gameDate.localeCompare(b.gameDate))
    .map((game, index) => {
      const isHome = game.homeTeam.abbrev === teamAbbrev;
      const teamScore = isHome ? game.homeTeam.score : game.awayTeam.score;
      const oppScore = isHome ? game.awayTeam.score : game.homeTeam.score;
      const isFinal = game.gameState === 'FINAL' || game.gameState === 'OFF';
      
      return {
        gameNumber: index + 1,
        date: game.gameDate,
        time: game.startTimeUTC,
        isHome,
        isFinal,
        teamScore: isFinal ? teamScore : null,
        oppScore: isFinal ? oppScore : null,
        won: isFinal ? teamScore > oppScore : null
      };
    });
  
  return playoffGames;
};
