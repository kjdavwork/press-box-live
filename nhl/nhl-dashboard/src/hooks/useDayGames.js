import { useState, useEffect, useRef } from 'react';
import { findMatchingEspnGame, getTodayString } from '../utils/gameUtils';

// Manages the game list for a single selected date. Polls every 30s (with the
// midnight-fix live-game merge) only when the selected date is today; other
// dates are a single static fetch.
export const useDayGames = (selectedDate, viewMode) => {
  const [games, setGames] = useState([]);
  const [loading, setLoading] = useState(true);
  const [gamesError, setGamesError] = useState(null);
  const [espnGameMap, setEspnGameMap] = useState({});
  const [focusedGameIndex, setFocusedGameIndex] = useState(0);
  const isInitialLoad = useRef(true);

  const isToday = selectedDate === getTodayString();

  const fetchGames = async (dateStr, pollingToday) => {
    if (isInitialLoad.current) {
      setLoading(true);
    }
    try {
      const response = await fetch(`api/schedule/${dateStr}`);
      if (!response.ok) throw new Error(`Schedule fetch failed: ${response.status}`);
      const data = await response.json();

      const fetchedGames = data.gameWeek?.[0]?.games || [];

      // Midnight fix — merge any LIVE games not in today's schedule
      let mergedGames = fetchedGames;
      if (pollingToday) {
        try {
          const liveResponse = await fetch('api/scores');
          if (liveResponse.ok) {
            const liveData = await liveResponse.json();
            const liveGames = liveData.games || [];
            const todayIds = new Set(fetchedGames.map(g => g.id));
            const missingLiveGames = liveGames.filter(g =>
              (g.gameState === 'LIVE' || g.gameState === 'CRIT') && !todayIds.has(g.id)
            );
            if (missingLiveGames.length > 0) {
              mergedGames = [...fetchedGames, ...missingLiveGames];
            }
          }
        } catch {
          // score/now is secondary — fail silently
        }
      }
      setGamesError(null);

      if (pollingToday) {
        // Only update games state if something actually changed — avoids scroll jank
        setGames(prev => {
          if (prev.length !== mergedGames.length) return mergedGames;
          const changed = mergedGames.some((g, i) => {
            const p = prev[i];
            return !p ||
              g.gameState !== p.gameState ||
              g.awayTeam?.score !== p.awayTeam?.score ||
              g.homeTeam?.score !== p.homeTeam?.score ||
              g.clock?.timeRemaining !== p.clock?.timeRemaining ||
              g.periodDescriptor?.number !== p.periodDescriptor?.number;
          });
          return changed ? mergedGames : prev;
        });
      } else {
        setGames(mergedGames);
      }

      // Fetch ESPN data for live and final games (highlights + live clock)
      const needsEspnData = mergedGames.some(g =>
        g.gameState === 'FINAL' || g.gameState === 'OFF' ||
        g.gameState === 'LIVE' || g.gameState === 'CRIT'
      );
      if (needsEspnData && mergedGames.length > 0) {
        try {
          const espnResponse = await fetch(`api/espn-scoreboard/${dateStr}`);
          const espnData = await espnResponse.json();
          const espnMap = {};
          if (espnData && espnData.events) {
            mergedGames.forEach(nhlGame => {
              const matched = findMatchingEspnGame(nhlGame, espnData.events);
              if (matched) espnMap[nhlGame.id] = matched;
            });
          }
          setEspnGameMap(espnMap);
        } catch {
          // ESPN is secondary data — fail silently so primary scores still show
        }
      } else {
        setEspnGameMap({});
      }
    } catch (error) {
      console.error('Error fetching games:', error);
      setGamesError('Unable to load games for this date. Check your connection and try refreshing.');
      setGames([]);
    } finally {
      setLoading(false);
      isInitialLoad.current = false;
    }
  };

  useEffect(() => {
    if (viewMode !== 'games') return;

    isInitialLoad.current = true;
    setFocusedGameIndex(0);
    fetchGames(selectedDate, isToday);

    if (!isToday) return;

    const interval = setInterval(async () => {
      // v1.0.8: More aggressive scroll preservation for mobile browsers
      const scrollY = window.scrollY;
      await fetchGames(selectedDate, true);
      const restoreScroll = () => window.scrollTo(0, scrollY);
      requestAnimationFrame(restoreScroll);
      setTimeout(restoreScroll, 50);
      setTimeout(restoreScroll, 100);
      setTimeout(restoreScroll, 200);
    }, 30000);

    return () => clearInterval(interval);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, selectedDate]);

  return { games, loading, gamesError, espnGameMap, focusedGameIndex, setFocusedGameIndex, isToday };
};
