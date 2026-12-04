// Pure helper functions extracted from App.jsx

export const getGameStatus = (game) => {
  const state = game.gameState || '';
  const clock = game.clock?.timeRemaining || '';
  const period = game.periodDescriptor?.number || 0;
  const inIntermission = game.clock?.inIntermission || false;

  if (state === 'FUT' || state === 'PRE') {
    return new Date(game.startTimeUTC).toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit'
    });
  }
  if (state === 'LIVE' || state === 'CRIT') {
    if (inIntermission) {
      const periodType = game.periodDescriptor?.periodType || 'REG';
      const gameType = game.gameType || 2;

      // v1.2.2: Playoff OT intermissions get fire emoji
      if (periodType === 'OT' && gameType === 3) {
        const otPeriod = period - 3;
        const label = otPeriod === 1 ? 'OT' : `${otPeriod}OT`;
        return `🔥 ${label} Intermission`;
      }

      // v1.2.3: 1st and 2nd intermissions get beer emoji
      if (period === 1 || period === 2) {
        const periodLabel = period === 1 ? '1st' : '2nd';
        return `${periodLabel} Intermission 🍺`;
      }

      const periodLabel = period === 1 ? '1st' : period === 2 ? '2nd' : '3rd';
      return `${periodLabel} Intermission`;
    }
    // v1.10.0: Shootout detection
    const periodType = game.periodDescriptor?.periodType || 'REG';
    if (periodType === 'SO') return '🎯 SHOOTOUT';
    return `${period > 3 ? 'OT' : `P${period}`} ${clock}`;
  }
  if (state === 'OFF' || state === 'FINAL') {
    return period > 3 ? 'Final/OT' : 'Final';
  }
  return state;
};

export const isGameClickable = () => true;

// YYYY-MM-DD in local timezone
export const getTodayString = () => new Date().toLocaleDateString('en-CA');

// Add (or subtract) whole days to a YYYY-MM-DD string, staying in local timezone
export const addDays = (dateStr, delta) => {
  const date = new Date(dateStr + 'T12:00:00'); // Noon anchor to avoid timezone shift
  date.setDate(date.getDate() + delta);
  return date.toLocaleDateString('en-CA');
};

// NHL season spans ~October to June, so July+ rolls over into the new season
export const getSeasonLabel = () => {
  const now = new Date();
  const year = now.getFullYear();
  const startYear = now.getMonth() >= 6 ? year : year - 1;
  return `${startYear}-${String(startYear + 1).slice(-2)}`;
};

export const formatDateHeader = (dateStr) => {
  const date = new Date(dateStr + 'T12:00:00'); // Noon to avoid timezone issues
  return date.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  });
};

// Kept in sync by hand with the identical helper in api/server.js's buildAiBriefPrompt —
// a genuinely shared module isn't practical across the Vite/Docker boundary (api/'s Docker
// build context is scoped to api/ only, so it can't reach a sibling shared/ folder).
export const getOrdinalSuffix = (num) => {
  const j = num % 10;
  const k = num % 100;
  if (j === 1 && k !== 11) return 'st';
  if (j === 2 && k !== 12) return 'nd';
  if (j === 3 && k !== 13) return 'rd';
  return 'th';
};

export const getGameImportance = (opponentPoints, teamPoints) => {
  const pointGap = Math.abs(opponentPoints - teamPoints);
  if (pointGap <= 3) return { level: 'high', label: 'MUST WIN', color: 'red', border: '#e74c3c' };
  if (pointGap <= 7)  return { level: 'medium', label: '', color: 'amber', border: '#f39c12' };
  if (pointGap <= 12) return { level: 'low', label: 'LOW', color: 'blue', border: '#3498db' };
  return { level: 'normal', label: '', color: 'grey', border: '#555' };
};

// v1.2.0: Detect power play situations from boxscore situation data
export const getPowerPlayStatus = (gameData, selectedGame) => {
  if (!gameData || !gameData.situation) return null;

  const situation = gameData.situation;
  const homeStrength = situation.homeTeam?.strength || 5;
  const awayStrength = situation.awayTeam?.strength || 5;
  const timeRemaining = situation.secondsRemaining;

  // v1.10.0: Detect OT context
  const periodType = selectedGame?.periodDescriptor?.periodType || 'REG';
  const gameType = selectedGame?.gameType || 2;
  const isRegularSeasonOT = periodType === 'OT' && gameType === 2;

  if (isRegularSeasonOT) {
    // Regular season OT baseline is 3v3 — only show for genuine PP (4v3)
    if (homeStrength === 4 && awayStrength === 3) return { type: 'home-pp', strength: '4v3', timeRemaining };
    if (awayStrength === 4 && homeStrength === 3) return { type: 'away-pp', strength: '4v3', timeRemaining };
    // 4v4 is just a transitional state back to 3v3 — suppress it
    return null;
  }

  // v1.2.1: 4v4 situation in regulation (both teams have penalties)
  if (homeStrength === 4 && awayStrength === 4) {
    return { type: 'both-4v4', strength: '4v4', timeRemaining };
  }

  // Exclude 6v5 (empty net, not a penalty)
  if (homeStrength > awayStrength && homeStrength <= 5) {
    return { type: 'home-pp', strength: `${homeStrength}v${awayStrength}`, timeRemaining };
  }
  if (awayStrength > homeStrength && awayStrength <= 5) {
    return { type: 'away-pp', strength: `${awayStrength}v${homeStrength}`, timeRemaining };
  }

  return null;
};

export const formatPenaltyTime = (seconds) => {
  if (!seconds || seconds <= 0) return '';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
};

// v1.11.0: Goalie pulled detection via situationCode
// Confirmed format: [awayGoalie][awaySkaters][homeSkaters][homeGoalie]
export const getGoaliePulledStatus = (gameData) => {
  if (!gameData?.situation?.situationCode) return null;
  const code = gameData.situation.situationCode;
  const awayGoalie = parseInt(code[0]);
  const homeGoalie = parseInt(code[3]);
  if (homeGoalie === 0) return 'home';
  if (awayGoalie === 0) return 'away';
  return null;
};

// v1.2.1: Detect meaningful stoppages in play
export const getMeaningfulStoppage = (plays, game) => {
  if (!plays || plays.length === 0) return null;

  const recentPlays = plays.slice(-5);

  // v1.11.0: If most recent play is a faceoff, play has resumed — clear stoppage immediately
  const lastPlay = recentPlays[recentPlays.length - 1];
  if (lastPlay?.typeCode === 502) return null;

  for (let i = recentPlays.length - 1; i >= 0; i--) {
    const play = recentPlays[i];
    if (play.typeCode === 502) return null; // faceoff = play resumed

    if (play.typeCode === 516 && play.details) {
      const reason = play.details.reason;
      const secondaryReason = play.details.secondaryReason;

      // v1.12.0: Team timeout — show which team called it
      const getTeamName = (teamId) => {
        if (!game) return 'Team';
        if (game.homeTeam?.id === teamId) return game.homeTeam?.name?.default || game.homeTeam?.abbrev || 'Home';
        if (game.awayTeam?.id === teamId) return game.awayTeam?.name?.default || game.awayTeam?.abbrev || 'Away';
        return 'Team';
      };

      if (reason === 'home-timeout' || reason === 'visitor-timeout') {
        return `⏸️ ${getTeamName(play.details?.eventOwnerTeamId)} Timeout`;
      }
      if (secondaryReason === 'home-timeout' || secondaryReason === 'visitor-timeout') {
        return `⏸️ ${getTeamName(play.details?.eventOwnerTeamId)} Timeout`;
      }

      const meaningfulStoppages = {
        'tv-timeout': '📺 TV Timeout',
        'video-review': '🎥 Video Review',
        'rink-repair': '🔧 Rink Repair',
        'ice-problem': '🔧 Ice Maintenance',
        'clock-problem': '🕐 Clock Issue',
        'player-injury': '🚑 Player Injury'
      };

      if (meaningfulStoppages[reason]) return meaningfulStoppages[reason];
      if (meaningfulStoppages[secondaryReason]) return meaningfulStoppages[secondaryReason];
    }
  }

  return null;
};

// v1.12.0: Detect penalty from recent plays
export const getPenaltyDisplay = (plays, game, playerInfoMap) => {
  if (!plays || plays.length === 0) return null;

  const recentPlays = plays.slice(-12);

  for (let i = recentPlays.length - 1; i >= 0; i--) {
    const play = recentPlays[i];

    if (play.typeCode === 509 && play.details) {
      const details = play.details;
      const infraction = details.descKey
        ? details.descKey.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
        : details.typeCode === 'MIN' ? 'Minor Penalty'
        : details.typeCode === 'MAJ' ? 'Major Penalty'
        : 'Penalty';
      const duration = details.duration ? `${details.duration} min` : '';

      let teamAbbrev = '';
      if (game) {
        if (game.homeTeam?.id === details.eventOwnerTeamId) teamAbbrev = game.homeTeam?.abbrev || '';
        else if (game.awayTeam?.id === details.eventOwnerTeamId) teamAbbrev = game.awayTeam?.abbrev || '';
      }

      const playerInfo = playerInfoMap?.[details.committedByPlayerId];
      let playerStr = '';
      if (playerInfo) {
        const jersey = playerInfo.sweaterNumber ? `#${playerInfo.sweaterNumber} ` : '';
        playerStr = `${jersey}${playerInfo.firstName} ${playerInfo.lastName}`.trim();
      }

      const parts = [`⚠️ ${infraction.toUpperCase()}`];
      if (playerStr) parts.push(playerStr);
      if (teamAbbrev) parts.push(`(${teamAbbrev})`);
      if (duration) parts.push(`— ${duration}`);

      return parts.join(' ');
    }
  }
  return null;
};

// NHL to ESPN abbreviation mapping (ESPN sometimes uses shorter codes)
const NHL_TO_ESPN_MAP = {
  'LAK': 'LA',
  'SJS': 'SJ',
  'TBL': 'TB',
  'VGK': 'VGK',
  'NJD': 'NJ',
  'CBJ': 'CBJ',
  'NSH': 'NSH',
  'MTL': 'MTL',
};

export const findMatchingEspnGame = (nhlGame, espnEvents) => {
  const nhlAway = nhlGame.awayTeam?.abbrev?.toUpperCase();
  const nhlHome = nhlGame.homeTeam?.abbrev?.toUpperCase();
  if (!nhlAway || !nhlHome) return null;

  const convertToEspn = (abbrev) => NHL_TO_ESPN_MAP[abbrev] || abbrev;
  const espnAway = convertToEspn(nhlAway);
  const espnHome = convertToEspn(nhlHome);

  for (const event of espnEvents) {
    const competition = event.competitions?.[0];
    if (!competition) continue;
    const abbrevs = (competition.competitors || []).map(c => c.team?.abbreviation?.toUpperCase());
    if (abbrevs.includes(espnAway) && abbrevs.includes(espnHome)) {
      return { id: event.id, competitors: competition.competitors, status: competition.status };
    }
  }
  return null;
};

export const getEspnGamecastUrl = (nhlGame, espnGameMap) => {
  const espnGame = espnGameMap[nhlGame.id];
  if (!espnGame) return null;
  const awayName = nhlGame.awayTeam?.commonName?.default || nhlGame.awayTeam?.name?.default || '';
  const homeName = nhlGame.homeTeam?.commonName?.default || nhlGame.homeTeam?.name?.default || '';
  const slug = `${awayName.toLowerCase().replace(/\s+/g, '-')}-${homeName.toLowerCase().replace(/\s+/g, '-')}`;
  return `https://www.espn.com/nhl/game/_/gameId/${espnGame.id}/${slug}`;
};

// v1.10.0: Get live clock display for today page cards from ESPN data
export const getEspnLiveStatus = (nhlGame, espnGameMap) => {
  const espnGame = espnGameMap[nhlGame.id];
  if (!espnGame) return null;
  const status = espnGame.status;
  if (!status) return null;

  const typeName = status.type?.name || '';
  const period = status.period || 0;

  if (typeName === 'STATUS_END_PERIOD') {
    const label = period === 1 ? '1st' : period === 2 ? '2nd' : '3rd';
    return { line1: `${label} Intermission 🍺`, line2: null };
  }
  if (typeName === 'STATUS_IN_PROGRESS') {
    const clock = status.displayClock || '';
    const periodLabel = period === 1 ? '1st' : period === 2 ? '2nd' : period === 3 ? '3rd' : 'OT';
    return { line1: `${periodLabel} Period`, line2: clock };
  }
  return null;
};
