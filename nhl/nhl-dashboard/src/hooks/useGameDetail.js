import { useState, useEffect, useRef } from 'react';
import { getMeaningfulStoppage, getPenaltyDisplay } from '../utils/gameUtils';

// Manages selected game detail: scoring plays, stats, live polling, matchup data
export const useGameDetail = (selectedGame, viewMode, setSelectedGame) => {
  const [scoringPlays, setScoringPlays] = useState([]);
  const [scoringPlaysError, setScoringPlaysError] = useState(null);
  const [matchupData, setMatchupData] = useState(null);
  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [playByPlayData, setPlayByPlayData] = useState(null);
  const [boxscoreData, setBoxscoreData] = useState(null);
  const [currentStoppage, setCurrentStoppage] = useState(null);
  const [stoppageTimestamp, setStoppageTimestamp] = useState(null); // v1.13.0h: 60s max display
  const [currentPenalty, setCurrentPenalty] = useState(null);
  const [penaltyTimestamp, setPenaltyTimestamp] = useState(null);

  // Ref to avoid stale closure in the polling interval
  const selectedGameRef = useRef(selectedGame);
  useEffect(() => { selectedGameRef.current = selectedGame; }, [selectedGame]);

  const aggregateTeamStats = (teamData) => {
    const stats = { hits: 0, blocks: 0, pim: 0, powerPlayGoals: 0 };
    if (teamData) {
      const addPlayer = (player) => {
        stats.hits += player.hits || 0;
        stats.blocks += player.blockedShots || 0;
        stats.pim += player.pim || 0;
        stats.powerPlayGoals += player.powerPlayGoals || 0;
      };
      (teamData.forwards || []).forEach(addPlayer);
      (teamData.defense || []).forEach(addPlayer);
      (teamData.goalies || []).forEach(p => {
        stats.pim += p.pim || 0;
        stats.powerPlayGoals += p.powerPlayGoals || 0;
      });
    }
    return stats;
  };

  const calculateFaceoffPct = (plays, homeTeamId, awayTeamId) => {
    const faceoffs = (plays || []).filter(p => p.typeDescKey === 'faceoff');
    let homeWins = 0, awayWins = 0;
    faceoffs.forEach(f => {
      if (f.details?.eventOwnerTeamId === homeTeamId) homeWins++;
      else if (f.details?.eventOwnerTeamId === awayTeamId) awayWins++;
    });
    const total = homeWins + awayWins;
    return {
      homePct: total > 0 ? Math.round((homeWins / total) * 100) : null,
      awayPct: total > 0 ? Math.round((awayWins / total) * 100) : null,
    };
  };

  const fetchScoringPlays = async (gameId) => {
    try {
      setScoringPlaysError(null);
      const [playByPlayResponse, boxscoreResponse] = await Promise.all([
        fetch(`api/play-by-play/${gameId}`),
        fetch(`api/boxscore/${gameId}`)
      ]);

      if (!playByPlayResponse.ok) throw new Error('Play-by-play fetch failed');
      if (!boxscoreResponse.ok) throw new Error('Boxscore fetch failed');

      const pbpData = await playByPlayResponse.json();
      const bsData = await boxscoreResponse.json();

      const awayStats = aggregateTeamStats(bsData.playerByGameStats?.awayTeam);
      const homeStats = aggregateTeamStats(bsData.playerByGameStats?.homeTeam);
      const faceoffPct = calculateFaceoffPct(
        pbpData.plays, pbpData.homeTeam?.id, pbpData.awayTeam?.id
      );

      // Update selectedGame with live stats and clock
      setSelectedGame(prev => ({
        ...prev,
        clock: pbpData.clock || prev.clock,
        periodDescriptor: pbpData.periodDescriptor || prev.periodDescriptor,
        gameState: pbpData.gameState || prev.gameState,
        displayPeriod: pbpData.displayPeriod || prev.displayPeriod,
        awayTeam: {
          ...prev.awayTeam,
          score: pbpData.awayTeam?.score ?? prev.awayTeam?.score,
          sog: pbpData.awayTeam?.sog ?? prev.awayTeam?.sog ?? 0,
          hits: awayStats.hits,
          blocks: awayStats.blocks,
          pim: awayStats.pim,
          powerPlayGoals: awayStats.powerPlayGoals,
          faceoffPct: faceoffPct.awayPct,
        },
        homeTeam: {
          ...prev.homeTeam,
          score: pbpData.homeTeam?.score ?? prev.homeTeam?.score,
          sog: pbpData.homeTeam?.sog ?? prev.homeTeam?.sog ?? 0,
          hits: homeStats.hits,
          blocks: homeStats.blocks,
          pim: homeStats.pim,
          powerPlayGoals: homeStats.powerPlayGoals,
          faceoffPct: faceoffPct.homePct,
        },
      }));

      const goals = (pbpData.plays || []).filter(play => play.typeDescKey === 'goal');

      // Collect player IDs for goals and recent penalties
      const playerIds = new Set();
      goals.forEach(goal => {
        const d = goal.details || {};
        if (d.scoringPlayerId) playerIds.add(d.scoringPlayerId);
        if (d.assist1PlayerId) playerIds.add(d.assist1PlayerId);
        if (d.assist2PlayerId) playerIds.add(d.assist2PlayerId);
      });
      // v1.12.0: Also fetch penalty player IDs for penalty display
      (pbpData.plays || []).slice(-12).filter(p => p.typeCode === 509).forEach(pen => {
        if (pen.details?.committedByPlayerId) playerIds.add(pen.details.committedByPlayerId);
      });

      const playerInfoMap = {};
      await Promise.all(
        Array.from(playerIds).map(async (playerId) => {
          try {
            const res = await fetch(`api/player/${playerId}`);
            const data = await res.json();
            playerInfoMap[playerId] = {
              firstName: data.firstName?.default || '',
              lastName: data.lastName?.default || '',
              sweaterNumber: data.sweaterNumber || '',
            };
          } catch {
            playerInfoMap[playerId] = { firstName: '', lastName: '', sweaterNumber: '' };
          }
        })
      );

      const enhancedGoals = goals.map(goal => {
        const d = goal.details || {};
        return {
          ...goal,
          scorerInfo: playerInfoMap[d.scoringPlayerId] || null,
          assist1Info: playerInfoMap[d.assist1PlayerId] || null,
          assist2Info: playerInfoMap[d.assist2PlayerId] || null,
          videoUrl: d.highlightClipSharingUrl || null,
          scorerTotal: d.scoringPlayerTotal || 0,
          assist1Total: d.assist1PlayerTotal || 0,
          assist2Total: d.assist2PlayerTotal || 0,
        };
      });

      setScoringPlays(enhancedGoals);
      setPlayByPlayData(pbpData);
      setBoxscoreData(bsData);

      // v1.2.0: Detect meaningful stoppages from play-by-play
      const stoppage = getMeaningfulStoppage(pbpData.plays || [], selectedGameRef.current);
      setCurrentStoppage(prev => {
        if (stoppage && stoppage !== prev) {
          setStoppageTimestamp(Date.now()); // new stoppage — reset timer
        } else if (!stoppage) {
          setStoppageTimestamp(null); // cleared
        }
        return stoppage;
      });

      // v1.12.0: Detect penalty display — track timestamp when first detected
      const penalty = getPenaltyDisplay(pbpData.plays || [], selectedGameRef.current, playerInfoMap);
      setCurrentPenalty(prev => {
        if (penalty && penalty !== prev) {
          setPenaltyTimestamp(Date.now());
        } else if (!penalty) {
          setPenaltyTimestamp(null);
        }
        return penalty;
      });

    } catch (error) {
      console.error('Error fetching scoring plays:', error);
      setScoringPlaysError('Unable to load game details. Try clicking the game again.');
      throw error; // v1.13.0k: re-throw so polling backoff can detect failures
    }
  };

  const fetchMatchupData = async (game) => {
    try {
      setMatchupData({ loading: true });
      const awayAbbrev = game.awayTeam?.abbrev;
      const homeAbbrev = game.homeTeam?.abbrev;

      const [awayStatsRes, homeStatsRes, standingsRes] = await Promise.all([
        fetch(`api/club-stats/${awayAbbrev}`).catch(() => ({ ok: false })),
        fetch(`api/club-stats/${homeAbbrev}`).catch(() => ({ ok: false })),
        fetch('api/standings/now').catch(() => ({ ok: false }))
      ]);

      const awayStats = awayStatsRes.ok ? await awayStatsRes.json() : null;
      const homeStats = homeStatsRes.ok ? await homeStatsRes.json() : null;
      const standings = standingsRes.ok ? await standingsRes.json() : null;

      const getTeamRecord = (abbrev) => {
        if (!standings?.standings) return null;
        const team = standings.standings.find(t => t.teamAbbrev?.default === abbrev);
        if (!team) return null;
        return {
          wins: team.wins,
          losses: team.losses,
          otLosses: team.otLosses,
          points: team.points,
          goalsFor: team.goalFor,
          goalsAgainst: team.goalAgainst,
          homeRecord: `${team.homeWins}-${team.homeLosses}-${team.homeOtLosses}`,
          roadRecord: `${team.roadWins}-${team.roadLosses}-${team.roadOtLosses}`,
          l10Record: `${team.l10Wins}-${team.l10Losses}-${team.l10OtLosses}`,
        };
      };

      const getTopScorers = (stats) => {
        if (!stats?.skaters) return [];
        return stats.skaters
          .sort((a, b) => b.points - a.points)
          .slice(0, 3)
          .map(player => ({
            name: `${player.firstName?.default || ''} ${player.lastName?.default || ''}`.trim(),
            goals: player.goals,
            assists: player.assists,
            points: player.points,
          }));
      };

      const awayRecord = getTeamRecord(awayAbbrev);
      const homeRecord = getTeamRecord(homeAbbrev);
      const awayTopScorers = getTopScorers(awayStats);
      const homeTopScorers = getTopScorers(homeStats);

      const matchup = {
        loading: false,
        away: {
          abbrev: awayAbbrev,
          name: game.awayTeam?.placeName?.default,
          record: awayRecord,
          topScorers: awayTopScorers,
        },
        home: {
          abbrev: homeAbbrev,
          name: game.homeTeam?.placeName?.default,
          record: homeRecord,
          topScorers: homeTopScorers,
        },
      };
      setMatchupData(matchup);

      fetchAiAnalysis({
        awayTeam: { abbrev: awayAbbrev, name: matchup.away.name, record: awayRecord, topScorers: awayTopScorers },
        homeTeam: { abbrev: homeAbbrev, name: matchup.home.name, record: homeRecord, topScorers: homeTopScorers },
      });

    } catch (error) {
      console.error('Error fetching matchup data:', error);
      setMatchupData({ loading: false, error: 'Failed to load matchup data' });
    }
  };

  const fetchAiAnalysis = async (matchupInfo) => {
    try {
      setAiAnalysis({ loading: true });
      const response = await fetch('api/ai-matchup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(matchupInfo),
      });
      const data = await response.json();
      setAiAnalysis(data.error
        ? { loading: false, error: data.error }
        : { loading: false, analysis: data.analysis }
      );
    } catch (error) {
      console.error('Error fetching AI analysis:', error);
      setAiAnalysis({ loading: false, error: 'Failed to load AI analysis' });
    }
  };

  // Auto-refresh live game details with backoff and page visibility.
  // isLive is a dependency (not just checked inside) so this effect restarts the moment a
  // game transitions from FUT/PRE to LIVE while its detail view is already open — otherwise
  // polling would never start for a game opened before puck drop and left open through it.
  const isSelectedGameLive = selectedGame?.gameState === 'LIVE' || selectedGame?.gameState === 'CRIT';

  useEffect(() => {
    if (!selectedGame || viewMode !== 'games' || !isSelectedGameLive) return;

    // v1.13.0k: Adaptive polling — 15s normal, 30s when tab hidden, backoff on errors
    let consecutiveErrors = 0;
    let timeoutId = null;

    const getInterval = () => {
      // Page visibility — slow down when tab not focused
      if (document.hidden) return 30000;
      // Exponential backoff on errors — 15s, 30s, 60s max
      if (consecutiveErrors === 0) return 15000;
      if (consecutiveErrors === 1) return 30000;
      return 60000;
    };

    // v1.13.0 fix: Fetch immediately on game selection
    fetchScoringPlays(selectedGame.id);

    const poll = async () => {
      // Stop polling if game is no longer live
      const currentState = selectedGameRef.current?.gameState;
      if (currentState === 'FINAL' || currentState === 'OFF') return;

      // v1.0.8: Scroll preservation for mobile browsers
      const scrollY = window.scrollY;
      try {
        await fetchScoringPlays(selectedGameRef.current.id);
        consecutiveErrors = 0; // reset on success
      } catch {
        consecutiveErrors = Math.min(consecutiveErrors + 1, 2); // cap at 2
      }
      const restoreScroll = () => window.scrollTo(0, scrollY);
      requestAnimationFrame(restoreScroll);
      setTimeout(restoreScroll, 50);
      setTimeout(restoreScroll, 100);
      setTimeout(restoreScroll, 200);

      // Schedule next poll with adaptive interval
      timeoutId = setTimeout(poll, getInterval());
    };

    // Start polling cycle
    timeoutId = setTimeout(poll, getInterval());

    // Page visibility change — reschedule immediately when tab becomes visible
    const handleVisibilityChange = () => {
      if (!document.hidden) {
        clearTimeout(timeoutId);
        timeoutId = setTimeout(poll, 2000); // small delay then resume at 15s
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [selectedGame?.id, viewMode, isSelectedGameLive]);

  return {
    scoringPlays, setScoringPlays,
    scoringPlaysError,
    matchupData, setMatchupData,
    aiAnalysis, setAiAnalysis,
    playByPlayData,
    boxscoreData,
    currentStoppage,
    stoppageTimestamp,
    currentPenalty,
    penaltyTimestamp,
    fetchScoringPlays,
    fetchMatchupData,
  };
};
