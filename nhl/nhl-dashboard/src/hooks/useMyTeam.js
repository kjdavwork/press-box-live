import { useState, useEffect } from 'react';
import { getGameImportance, getTodayString } from '../utils/gameUtils';

// Manages standings, team schedule, and AI brief for the My Team view.
// v1.15.1: aiEnabled false (no GOOGLE_AI_API_KEY on the server) = no brief requests.
export const useMyTeam = (favoriteTeam, viewMode, aiEnabled) => {
  const [standings, setStandings] = useState(null);
  const [standingsError, setStandingsError] = useState(null);
  const [teamSchedule, setTeamSchedule] = useState(null);
  const [scheduleError, setScheduleError] = useState(null);
  const [aiBrief, setAiBrief] = useState(null);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState(null);

  const fetchStandings = async () => {
    try {
      setStandingsError(null);
      const response = await fetch('api/standings/now');
      if (!response.ok) throw new Error(`Standings fetch failed: ${response.status}`);
      const data = await response.json();
      setStandings(data);
    } catch (error) {
      console.error('Error fetching standings:', error);
      setStandingsError('Unable to load standings. Check your connection and try refreshing.');
    }
  };

  const fetchSchedule = async (teamAbbrev) => {
    try {
      setScheduleError(null);
      const response = await fetch(`api/club-schedule-season/${teamAbbrev}/now`);
      if (!response.ok) throw new Error(`Schedule fetch failed: ${response.status}`);
      const data = await response.json();
      setTeamSchedule(data);
    } catch (error) {
      console.error('Error fetching schedule:', error);
      setScheduleError('Unable to load team schedule.');
    }
  };

  // Phase 4: Check localStorage for cached AI brief
  const getCachedBrief = (team) => {
    const today = getTodayString();
    const cacheKey = `ai_brief_${team}_${today}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        return parsed.brief || null;
      } catch {
        localStorage.removeItem(cacheKey);
        return null;
      }
    }
    return null;
  };

  // Phase 4: Fetch AI brief (with caching)
  const fetchAiBrief = async (team, teamData, schedule, standingsData) => {
    const cached = getCachedBrief(team);
    if (cached) {
      setAiBrief(cached);
      setAiBriefLoading(false);
      setAiBriefError(null);
      return;
    }

    setAiBriefLoading(true);
    setAiBriefError(null);

    try {
      const divisionTeams = standingsData.standings
        .filter(t => t.divisionAbbrev === teamData.divisionAbbrev)
        .sort((a, b) => b.points - a.points)
        .slice(0, 8)
        .map(t => ({
          team: t.teamName.default,
          points: t.points,
          pointGap: t.points - teamData.points,
        }));

      const todayStr = getTodayString();
      const upcomingGames = (schedule.games || [])
        .filter(g => {
          const isCompleted = g.gameState === 'FINAL' || g.gameState === 'OFF';
          return !isCompleted && g.gameDate >= todayStr;
        })
        .slice(0, 7)
        .map(g => {
          const isHome = g.homeTeam.abbrev === team;
          const opponent = isHome ? g.awayTeam : g.homeTeam;
          const opponentStanding = standingsData.standings.find(
            t => t.teamAbbrev.default === opponent.abbrev
          );
          const opponentPoints = opponentStanding ? opponentStanding.points : teamData.points;
          const importance = getGameImportance(opponentPoints, teamData.points);
          return {
            date: g.gameDate,
            opponent: opponent.placeName.default,
            isHome,
            opponentPoints,
            pointGap: opponentPoints - teamData.points,
            importance: importance.level,
            importanceLabel: importance.label,
          };
        });

      const payload = {
        team,
        teamName: teamData.teamName.default,
        teamData: {
          points: teamData.points,
          wins: teamData.wins,
          losses: teamData.losses,
          otLosses: teamData.otLosses,
          divisionName: teamData.divisionName,
          divisionRank: teamData.divisionSequence,
        },
        upcomingGames,
        divisionStandings: divisionTeams,
      };

      const response = await fetch('api/ai-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) throw new Error('Failed to generate AI brief');

      const data = await response.json();

      const today = getTodayString();
      localStorage.setItem(`ai_brief_${team}_${today}`, JSON.stringify({
        brief: data.brief,
        generatedAt: new Date().toISOString(),
      }));

      setAiBrief(data.brief);
    } catch (error) {
      console.error('Error fetching AI brief:', error);
      setAiBriefError('Unable to generate analysis. Try refreshing the page.');
    } finally {
      setAiBriefLoading(false);
    }
  };

  // Fetch team schedule whenever the favorite team changes, regardless of view —
  // the Playoffs tab visibility gate needs this even while browsing Games/My Team.
  useEffect(() => {
    setTeamSchedule(null);
    fetchSchedule(favoriteTeam);
  }, [favoriteTeam]);

  // Clear stale standings/brief immediately when team changes so old content doesn't linger
  useEffect(() => {
    if (viewMode !== 'myTeam') return;
    setStandings(null);
    setAiBrief(null);
    setAiBriefError(null);
  }, [favoriteTeam]);

  // Fetch standings when entering My Team view or changing team while there.
  // v1.14.0: the Games page's side column (My Team, division standings) needs them
  // too; there they're fetched once, not on every visit.
  useEffect(() => {
    if (viewMode === 'myTeam') fetchStandings();
    else if (viewMode === 'games' && !standings) fetchStandings();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, favoriteTeam]);

  // Phase 4: Fetch AI brief when standings and schedule are both ready
  useEffect(() => {
    if (!aiEnabled || viewMode !== 'myTeam' || !standings || !teamSchedule) return;
    const teamData = standings.standings.find(t => t.teamAbbrev.default === favoriteTeam);
    if (teamData && teamSchedule.games) {
      fetchAiBrief(favoriteTeam, teamData, teamSchedule, standings);
    }
  }, [viewMode, standings, teamSchedule, favoriteTeam, aiEnabled]);

  return {
    standings, standingsError,
    teamSchedule, scheduleError,
    aiBrief, aiBriefLoading, aiBriefError,
    fetchStandings, fetchSchedule,
  };
};
