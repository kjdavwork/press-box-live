import { useState, useEffect } from 'react';
import { getTeamSeries, getAllTeamSeries, getSeasonSeriesStats } from '../utils/playoffUtils';

// Manages playoff bracket, team series, and AI series brief.
// v1.15.1: aiEnabled false (no GOOGLE_AI_API_KEY on the server) = no series brief requests.
export const usePlayoffs = (favoriteTeam, viewMode, standings, teamSchedule, aiEnabled) => {
  const [playoffBracket, setPlayoffBracket] = useState(null);
  const [playoffError, setPlayoffError] = useState(null);
  const [teamSeries, setTeamSeries] = useState(null);
  const [seriesBrief, setSeriesBrief] = useState(null);
  const [seriesBriefLoading, setSeriesBriefLoading] = useState(false);

  const fetchPlayoffBracket = async () => {
    try {
      setPlayoffError(null);
      const currentYear = new Date().getFullYear();
      const response = await fetch(`api/playoff-bracket/${currentYear}`);
      if (!response.ok) throw new Error(`Playoff bracket fetch failed: ${response.status}`);
      const data = await response.json();
      setPlayoffBracket(data);

      if (data && data.series && data.series.length > 0) {
        setTeamSeries(getTeamSeries(data, favoriteTeam));
      } else {
        setTeamSeries(null);
      }    } catch (error) {
      console.error('Error fetching playoff bracket:', error);
      setPlayoffError('Unable to load playoff bracket. Check your connection and try refreshing.');
      setPlayoffBracket(null);
      setTeamSeries(null);
    }
  };

  // Phase 3: Fetch AI series brief for playoff matchup
  const fetchSeriesBrief = async (teamAbbrev, opponentAbbrev, seasonSeriesStats, teamData, standingsData) => {
    setSeriesBriefLoading(true);
    try {
      const opponentData = standingsData.standings.find(t => t.teamAbbrev.default === opponentAbbrev);
      const payload = {
        team: teamAbbrev,
        opponent: opponentAbbrev,
        seasonSeriesStats,
        teamRecord: `${teamData.wins}-${teamData.losses}-${teamData.otLosses}`,
        opponentRecord: opponentData
          ? `${opponentData.wins}-${opponentData.losses}-${opponentData.otLosses}`
          : 'Unknown',
      };

      const response = await fetch('api/ai-series-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error('Failed to generate series brief');
      const data = await response.json();
      setSeriesBrief(data.brief);
    } catch (error) {
      console.error('Error fetching series brief:', error);
      setSeriesBrief(null);
    } finally {
      setSeriesBriefLoading(false);
    }
  };

  // Fetch bracket when entering playoffs or myTeam view, or when team changes
  useEffect(() => {
    if (viewMode === 'playoffs' || viewMode === 'myTeam') {
      fetchPlayoffBracket();
    }
  }, [viewMode, favoriteTeam]);

  // Phase 3: Fetch AI series brief when playoff series is active and data is ready
  useEffect(() => {
    if (aiEnabled && teamSeries && standings && teamSchedule) {
      const teamData = standings.standings.find(t => t.teamAbbrev.default === favoriteTeam);
      if (teamData) {
        const seasonStats = getSeasonSeriesStats(teamSchedule, favoriteTeam, teamSeries.opponent);
        fetchSeriesBrief(favoriteTeam, teamSeries.opponent, seasonStats, teamData, standings);
      }
    } else {
      setSeriesBrief(null);
    }
  }, [teamSeries, standings, teamSchedule, favoriteTeam, aiEnabled]);

  return {
    playoffBracket, playoffError,
    teamSeries,
    allTeamSeries: playoffBracket ? getAllTeamSeries(playoffBracket, favoriteTeam) : [],
    seriesBrief, seriesBriefLoading,
    fetchPlayoffBracket,
  };
};
