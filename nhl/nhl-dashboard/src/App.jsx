import { useState, useEffect, useRef } from 'react';
import './App.css';
import PlayoffStatus from './components/PlayoffStatus';
import { FavBar, FavMini, readFavTeams } from './components/FavBar';
import PlayoffBracket from './components/PlayoffBracket';
import { getSeriesGames, getSeasonSeriesStats, isPlayoffSeason, isNearOrInPlayoffs } from './utils/playoffUtils';
import {
  getGameStatus, isGameClickable, formatDateHeader, getOrdinalSuffix, getGameImportance,
  getPowerPlayStatus, formatPenaltyTime, getGoaliePulledStatus,
  getEspnGamecastUrl, getEspnLiveStatus, getTodayString, addDays, getSeasonLabel,
} from './utils/gameUtils';
import { useDayGames } from './hooks/useDayGames';
import { useGameDetail } from './hooks/useGameDetail';
import { useMyTeam } from './hooks/useMyTeam';
import { usePlayoffs } from './hooks/usePlayoffs';


// Opened through Press Box Live's front door (:3016/<sport>/): show a way back to
// its front page. Hidden on the app's own port, where it looks as it always has.
const UNDER_PRESS_BOX = /^\/(nfl|ncaaf|nba|golf|soccer|mlb|nhl)\//.test(window.location.pathname);

// --- Restyle helpers (v1.14.0) ---
const DIVISIONS = ['Atlantic', 'Metropolitan', 'Central', 'Pacific'];
const isLiveState = s => s === 'LIVE' || s === 'CRIT';
const isFinalState = s => s === 'FINAL' || s === 'OFF';
const isPreState = s => s === 'FUT' || s === 'PRE';
const involves = (g, abbrev) => g.awayTeam?.abbrev === abbrev || g.homeTeam?.abbrev === abbrev;
// v1.15.0: up to 5 favorites; a game is "mine" when any of them plays.
const involvesAny = (g, list) => list.some(a => involves(g, a));

// The Games page's groups, in the order they're shown: My Team(s), Live, Later today, Final.
// Postponed and other states sit with the games still to come.
const groupGames = (games, favTeams, isToday) => {
  const mine = games.filter(g => involvesAny(g, favTeams));
  const rest = games.filter(g => !involvesAny(g, favTeams));
  const groups = [];
  if (mine.length) groups.push({ name: favTeams.length > 1 ? 'My Teams' : 'My Team', list: mine });
  [
    ['Live', g => isLiveState(g.gameState)],
    [isToday ? 'Later today' : 'Upcoming', g => !isLiveState(g.gameState) && !isFinalState(g.gameState)],
    ['Final', g => isFinalState(g.gameState)],
  ].forEach(([name, test]) => {
    const list = rest.filter(test);
    if (list.length) groups.push({ name, list });
  });
  return groups;
};

// "Minnesota Wild": the schedule sends placeName + commonName, the scores feed sends name
const teamFullName = t => t?.name?.default
  || [t?.placeName?.default, t?.commonName?.default].filter(Boolean).join(' ')
  || t?.abbrev || '';

// US networks, as the NHL lists them (national first)
const tvLine = g => (g.tvBroadcasts || []).filter(b => b.countryCode === 'US').map(b => b.network).slice(0, 3).join(' · ');

// The NHL's logos come in a light and a dark version; show the one that suits the screen
function Logo({ src, dark, alt = '', className = 'logo' }) {
  if (!src) return <span className={className} aria-hidden="true" />;
  const darkSrc = dark || (/_light\.svg$/.test(src) ? src.replace(/_light\.svg$/, '_dark.svg') : null);
  return (
    <picture className={className}>
      {darkSrc && <source srcSet={darkSrc} media="(prefers-color-scheme: dark)" />}
      <img src={src} alt={alt} />
    </picture>
  );
}
const teamLogo = (t, className) => <Logo src={t?.logo} dark={t?.darkLogo} alt={t?.abbrev} className={className} />;
const standingLogo = (s, className) => <Logo src={s?.teamLogo} alt={s?.teamAbbrev?.default} className={className} />;
const recordOf = s => s ? `${s.wins}-${s.losses}-${s.otLosses}` : '';

function App() {
  const [viewMode, setViewMode] = useState('games');
  const [selectedDate, setSelectedDate] = useState(() => getTodayString());
  const [selectedGame, setSelectedGame] = useState(null);
  // v1.13.0m: Playoff mode is automatic via isPlayoffSeason()
  const [selectedBracketSeries, setSelectedBracketSeries] = useState(null);
  const [selectedBracketSeriesKey, setSelectedBracketSeriesKey] = useState(null);
  const [selectedSeriesSchedule, setSelectedSeriesSchedule] = useState(null);
  const bracketDetailRef = useRef(null);
  // v1.15.0: up to 5 favorite teams, stored as a JSON list (the old single code
  // reads as a one-team list). The first is the main team. favoriteTeam is the
  // one My Team shows (and everything that follows a team: schedule, AI brief,
  // playoffs): the main team until another logo is tapped.
  const [favTeams, setFavTeams] = useState(() => {
    try { return readFavTeams(localStorage.getItem('nhl_favorite_team')); } catch { return ['TBL']; }
  });
  const [viewTeam, setViewTeam] = useState(null);
  const favoriteTeam = viewTeam && favTeams.includes(viewTeam) ? viewTeam : favTeams[0];
  const mainTeam = favTeams[0];

  // Persist the favorites
  useEffect(() => {
    try { localStorage.setItem('nhl_favorite_team', JSON.stringify(favTeams)); } catch { /* not remembered */ }
  }, [favTeams]);

  // v1.15.1: the AI pieces (My Team's AI Analyst, the game preview's AI matchups,
  // the playoff series brief) show only when the server has a Google AI key.
  // Hidden until the server answers, so a site without a key never flashes them.
  const [aiEnabled, setAiEnabled] = useState(false);
  useEffect(() => {
    fetch('api/ai-status')
      .then(r => (r.ok ? r.json() : null))
      .then(d => setAiEnabled(d?.enabled === true))
      .catch(() => setAiEnabled(false));
  }, []);

  // --- Hooks ---
  const {
    games, loading, gamesError,
    espnGameMap,
    focusedGameIndex, setFocusedGameIndex,
    isToday,
  } = useDayGames(selectedDate, viewMode);

  const {
    scoringPlays, setScoringPlays,
    scoringPlaysError,
    matchupData, setMatchupData,
    aiAnalysis, setAiAnalysis,
    playByPlayData, boxscoreData,
    currentStoppage, stoppageTimestamp, currentPenalty, penaltyTimestamp,
    fetchScoringPlays, fetchMatchupData,
  } = useGameDetail(selectedGame, viewMode, setSelectedGame);

  const {
    standings, standingsError,
    teamSchedule, scheduleError,
    aiBrief, aiBriefLoading, aiBriefError,
  } = useMyTeam(favoriteTeam, viewMode, aiEnabled);

  const {
    playoffBracket, playoffError,
    teamSeries, allTeamSeries,
    seriesBrief, seriesBriefLoading,
  } = usePlayoffs(favoriteTeam, viewMode, standings, teamSchedule, aiEnabled);

  // Playoffs tab only shows within 2 weeks of the regular season ending, or during the playoffs
  const showPlayoffsTab = isNearOrInPlayoffs(teamSchedule?.games || []);

  // If the tab disappears (e.g. favorite team switched to one out of the window) while it's open, back out
  useEffect(() => {
    if (viewMode === 'playoffs' && !showPlayoffsTab) {
      setViewMode('games');
    }
  }, [viewMode, showPlayoffsTab]);

  // Sync selectedGame score/state when today's games poll refreshes
  useEffect(() => {
    if (!selectedGame || games.length === 0 || viewMode !== 'games' || !isToday) return;
    const updated = games.find(g => g.id === selectedGame.id);
    if (!updated) return;
    setSelectedGame(prev => ({
      ...prev,
      awayTeam: { ...prev.awayTeam, score: updated.awayTeam?.score },
      homeTeam: { ...prev.homeTeam, score: updated.homeTeam?.score },
      gameState: updated.gameState,
      periodDescriptor: updated.periodDescriptor,
      clock: updated.clock,
    }));
  }, [games]);

  // Fetch schedule for selected bracket series (non-favorite teams)
  useEffect(() => {
    if (!selectedBracketSeries) { setSelectedSeriesSchedule(null); return; }
    const topAbbrev = selectedBracketSeries.topSeedTeam?.abbrev;
    if (!topAbbrev) return;
    // If favorite team is in series, use existing teamSchedule
    const botAbbrev = selectedBracketSeries.bottomSeedTeam?.abbrev;
    if (favoriteTeam === topAbbrev || favoriteTeam === botAbbrev) {
      setSelectedSeriesSchedule(teamSchedule);
      return;
    }
    // Otherwise fetch schedule for topSeed team
    fetch(`api/club-schedule-season/${topAbbrev}/now`)
      .then(r => r.json())
      .then(data => setSelectedSeriesSchedule(data))
      .catch(() => setSelectedSeriesSchedule(null));
  }, [selectedBracketSeries, favoriteTeam, teamSchedule]);

  // Keyboard navigation for TV/remote support. The arrows follow the cards in the
  // order they're shown (My Team, Live, Later today, Final); every card opens.
  useEffect(() => {
    const handleKeyboard = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;

      if (e.key === 'Escape' && selectedGame) {
        e.preventDefault();
        handleBackClick();
        return;
      }

      if (!selectedGame && viewMode === 'games') {
        const visibleGames = groupGames(games, favTeams, isToday).flatMap(g => g.list);

        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          setFocusedGameIndex(prev => Math.min(prev + 1, visibleGames.length - 1));
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          setFocusedGameIndex(prev => Math.max(prev - 1, 0));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (visibleGames[focusedGameIndex]) handleGameClick(visibleGames[focusedGameIndex]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyboard);
    return () => window.removeEventListener('keydown', handleKeyboard);
  }, [selectedGame, viewMode, games, focusedGameIndex, favTeams, isToday]);

  // Keep the arrow-key card on screen (TV remote)
  useEffect(() => {
    if (selectedGame || viewMode !== 'games') return;
    document.querySelector('.card.focused')?.scrollIntoView({ block: 'nearest' });
  }, [focusedGameIndex]);

  // --- Handlers ---
  const handleGameClick = (game) => {
    const gameState = game.gameState || '';
    setSelectedGame(game);

    if (gameState === 'FUT' || gameState === 'PRE') {
      fetchMatchupData(game);
      setScoringPlays([]);
    } else if (
      gameState === 'LIVE' || gameState === 'CRIT' ||
      gameState === 'FINAL' || gameState === 'OFF'
    ) {
      fetchScoringPlays(game.id);
    } else {
      setScoringPlays([]);
    }
  };

  // Press Box Live's tiles link here as #game-<AWAY>-<HOME> (NHL abbreviations;
  // the game ids are the NHL's, not ESPN's): open that game once today's games are in.
  const [linkedGame, setLinkedGame] = useState(() => /^#game-([A-Z]{2,3})-([A-Z]{2,3})$/.exec(window.location.hash)?.slice(1) ?? null);
  useEffect(() => {
    if (!linkedGame || !games?.length) return;
    const g = games.find(x => x.awayTeam?.abbrev === linkedGame[0] && x.homeTeam?.abbrev === linkedGame[1]);
    if (!g) return;
    setLinkedGame(null);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setViewMode('games');
    handleGameClick(g);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedGame, games]);

  const handleBackClick = () => {
    setSelectedGame(null);
    setScoringPlays([]);
    setMatchupData(null);
    setAiAnalysis(null);
  };


  // --- Shared pieces for the restyled screens ---
  const [railDivision, setRailDivision] = useState(null);
  const standingsList = standings?.standings || [];
  const standingOf = abbrev => standingsList.find(t => t.teamAbbrev?.default === abbrev);
  const favStanding = standingOf(favoriteTeam);
  const mainStanding = standingOf(mainTeam);
  // The picker's teams, by division, A–Z (from the standings)
  const favOptions = [...standingsList]
    .sort((a, b) => DIVISIONS.indexOf(a.divisionName) - DIVISIONS.indexOf(b.divisionName) || a.teamName.default.localeCompare(b.teamName.default))
    .map(t => ({ id: t.teamAbbrev.default, name: t.teamName.default, abbr: t.teamAbbrev.default, group: `${t.divisionName} Division`, logo: standingLogo(t) }));
  const seasonLabel = `${getSeasonLabel()} season`;

  const standingsPanel = () => {
    if (!standingsList.length) return null;
    const division = railDivision || mainStanding?.divisionName || 'Atlantic';
    const rows = standingsList
      .filter(t => t.divisionName === division)
      .sort((a, b) => a.divisionSequence - b.divisionSequence);
    return (
      <div className="panel">
        <div className="panel-h">
          <h3>Standings</h3>
          <div className="seg" role="group" aria-label="Division">
            {DIVISIONS.map(d => (
              <button key={d} title={d} aria-pressed={d === division} onClick={() => setRailDivision(d)}>
                {d.slice(0, d === 'Metropolitan' ? 5 : 4)}
              </button>
            ))}
          </div>
        </div>
        <table className="stand">
          <thead><tr><th>#</th><th>{division}</th><th>GP</th><th>W-L-OT</th><th>PTS</th><th>L10</th></tr></thead>
          <tbody>
            {rows.map(t => (
              <tr key={t.teamAbbrev.default} className={favTeams.includes(t.teamAbbrev.default) ? 'me' : ''}>
                <td>{t.divisionSequence}</td>
                <td><span className="tm">{standingLogo(t)}{t.teamAbbrev.default}</span></td>
                <td>{t.gamesPlayed}</td>
                <td>{recordOf(t)}</td>
                <td className="pts">{t.points}</td>
                <td>{t.l10Wins}-{t.l10Losses}-{t.l10OtLosses}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="panel-note">From the NHL's standings.</p>
      </div>
    );
  };

  const myTeamPanel = () => {
    if (!favStanding) return null;
    const todayStr = getTodayString();
    const next = (teamSchedule?.games || []).find(g => !isFinalState(g.gameState) && g.gameDate >= todayStr);
    const nextHome = next && next.homeTeam?.abbrev === favoriteTeam;
    const nextOpp = next && (nextHome ? next.awayTeam : next.homeTeam);
    return (
      <div className="panel">
        <div className="panel-h"><h3>{favTeams.length > 1 ? 'My Teams' : 'My Team'}</h3><FavMini options={favOptions} favIds={favTeams} viewId={favoriteTeam} onView={setViewTeam} /></div>
        <div className="mini">
          <div className="row">{standingLogo(favStanding)}<b>{favStanding.teamName.default}</b></div>
          <div className="muted">
            {recordOf(favStanding)} · {favStanding.points} pts · {favStanding.divisionSequence}{getOrdinalSuffix(favStanding.divisionSequence)} {favStanding.divisionName}
          </div>
          {next && nextOpp && (
            <div className="row">
              Next: {nextHome ? 'vs' : '@'} {teamLogo(nextOpp, 'logo sm')} {nextOpp.abbrev} ·{' '}
              {new Date(next.startTimeUTC).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })}{' '}
              {new Date(next.startTimeUTC).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
            </div>
          )}
          <button className="linkbtn" onClick={() => setViewMode('myTeam')}>Open My Team ▶</button>
        </div>
      </div>
    );
  };

  // --- Render: initial loading spinner (games view only) ---
  if (viewMode === 'games' && loading && games.length === 0 && !gamesError) {
    return <div className="loading">Loading NHL games...</div>;
  }

  // --- Render: game detail (full page) ---
  if (selectedGame) {
    const awayTeam = selectedGame.awayTeam || {};
    const homeTeam = selectedGame.homeTeam || {};
    const isLive = selectedGame.gameState === 'LIVE' || selectedGame.gameState === 'CRIT';
    const isFinal = selectedGame.gameState === 'FINAL' || selectedGame.gameState === 'OFF';
    const isPre = isPreState(selectedGame.gameState);
    const espnUrl = (viewMode === 'games' && isFinal)
      ? getEspnGamecastUrl(selectedGame, espnGameMap)
      : null;
    const awayScore = selectedGame.awayTeam?.score || 0;
    const homeScore = selectedGame.homeTeam?.score || 0;
    const tv = tvLine(selectedGame);

    // Game stats as comparison bars: [label, away, home]
    const statRows = [
      ['SOG', 'sog'], ['HITS', 'hits'], ['BLK', 'blocks'], ['PIM', 'pim'], ['PPG', 'powerPlayGoals'],
    ].map(([label, key]) => [label, awayTeam[key] || 0, homeTeam[key] || 0]);
    if (awayTeam.faceoffPct !== null && awayTeam.faceoffPct !== undefined) {
      statRows.push(['FO%', awayTeam.faceoffPct, homeTeam.faceoffPct]);
    }

    return (
      <div className="app">
        {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}

        <main className="wrap narrow detail">
          <button onClick={handleBackClick} className="back">← Back to Games</button>
          <div className="sheet">
            <div className="sh-top">
              <span>{teamFullName(awayTeam)} at {teamFullName(homeTeam)}</span>
              {tv && <span>· {tv}</span>}
            </div>

            <div className="board">
              {/* Away team */}
              <div className={`side team-detail away${isFinal && awayScore < homeScore ? ' lost' : ''}`}>
                {teamLogo(awayTeam)}
                <h2>{teamFullName(awayTeam)}</h2>
                {!isPre && <div className="score">{selectedGame.awayTeam?.score || 0}</div>}
                {/* v1.2.0: Power play indicator */}
                {isLive && boxscoreData && (() => {
                  const ppStatus = getPowerPlayStatus(playByPlayData, selectedGame);
                  if (ppStatus && (ppStatus.type === 'away-pp' || ppStatus.type === 'both-4v4')) {
                    const timeDisplay = formatPenaltyTime(ppStatus.timeRemaining);
                    if (ppStatus.type === 'both-4v4') return <div className="power-play-indicator four-on-four">{ppStatus.strength} {timeDisplay}</div>;
                    return <div className="power-play-indicator pp">PP {ppStatus.strength} {timeDisplay}</div>;
                  }
                  return null;
                })()}
                {/* v1.11.0: Goalie pulled indicator */}
                {isLive && playByPlayData && getGoaliePulledStatus(playByPlayData) === 'away' && (
                  <div className="goalie-pulled-indicator">🥅 GOALIE PULLED</div>
                )}
              </div>

              {/* Center column */}
              <div className="status">
                <div className="clk">{getGameStatus(selectedGame)}</div>
                {isPre && selectedGame.startTimeUTC && (
                  <div className="pre-date">
                    {new Date(selectedGame.startTimeUTC).toLocaleDateString('en-US', { weekday: 'long', month: 'numeric', day: 'numeric' })}
                  </div>
                )}
                {/* v1.11.0: Intermission countdown clock */}
                {isLive && playByPlayData?.clock?.inIntermission && playByPlayData?.clock?.timeRemaining && (
                  <div className="intermission-clock">{playByPlayData.clock.timeRemaining} remaining</div>
                )}
                {/* Stoppage — only when not in intermission */}
                {isLive && currentStoppage && !playByPlayData?.clock?.inIntermission &&
                  stoppageTimestamp && (Date.now() - stoppageTimestamp) < 60000 && (
                  <div className="stoppage-detail">{currentStoppage}</div>
                )}
                {/* v1.12.0: Penalty display — 45-second window */}
                {isLive && currentPenalty && !playByPlayData?.clock?.inIntermission &&
                  penaltyTimestamp && (Date.now() - penaltyTimestamp) < 45000 && (
                  <div className="penalty-detail">{currentPenalty}</div>
                )}
              </div>

              {/* Home team */}
              <div className={`side team-detail home${isFinal && homeScore < awayScore ? ' lost' : ''}`}>
                {teamLogo(homeTeam)}
                <h2>{teamFullName(homeTeam)}</h2>
                {!isPre && <div className="score">{selectedGame.homeTeam?.score || 0}</div>}
                {isLive && boxscoreData && (() => {
                  const ppStatus = getPowerPlayStatus(playByPlayData, selectedGame);
                  if (ppStatus && (ppStatus.type === 'home-pp' || ppStatus.type === 'both-4v4')) {
                    const timeDisplay = formatPenaltyTime(ppStatus.timeRemaining);
                    if (ppStatus.type === 'both-4v4') return <div className="power-play-indicator four-on-four">{ppStatus.strength} {timeDisplay}</div>;
                    return <div className="power-play-indicator pp">PP {ppStatus.strength} {timeDisplay}</div>;
                  }
                  return null;
                })()}
                {isLive && playByPlayData && getGoaliePulledStatus(playByPlayData) === 'home' && (
                  <div className="goalie-pulled-indicator">🥅 GOALIE PULLED</div>
                )}
              </div>
            </div>

            {/* v1.10.0: Zamboni animation during intermission */}
            {isLive && playByPlayData?.clock?.inIntermission && (() => {
              const abbrev = (homeTeam.abbrev || 'tbl').toLowerCase();
              return (
                <div className="zamboni-strip">
                  <div className="zamboni-label">⛸ RESURFACING THE ICE ⛸</div>
                  <div className="zamboni-track">
                    <div className="zamboni-vehicle">
                      <img
                        src={`zamboni-${abbrev}-ltr.png`}
                        alt="Zamboni"
                        className="zamboni-img zamboni-img-ltr"
                        onError={(e) => { e.target.src = 'zamboni-tbl-ltr.png'; }}
                      />
                      <img
                        src={`zamboni-${abbrev}-rtl.png`}
                        alt="Zamboni"
                        className="zamboni-img zamboni-img-rtl"
                        onError={(e) => { e.target.src = 'zamboni-tbl-rtl.png'; }}
                      />
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Scoring plays error */}
            {scoringPlaysError && <div className="sec"><div className="error">{scoringPlaysError}</div></div>}

            {/* Matchup analysis for upcoming games */}
            {isPre && matchupData && (
              matchupData.loading ? (
                <div className="sec"><div className="loading-inline">Loading matchup data...</div></div>
              ) : matchupData.error ? (
                <div className="sec"><div className="error">{matchupData.error}</div></div>
              ) : (
                <>
                  <div className="sec">
                    <h4>🔍 Key matchups · team records</h4>
                    <div className="mx">
                      {[matchupData.away, matchupData.home].map((side, i) => (
                        <div key={i}>
                          <h5>{teamLogo(i === 0 ? awayTeam : homeTeam, 'logo sm')}{side.abbrev}</h5>
                          {side.record && (
                            <>
                              <div className="ln">Overall: {side.record.wins}-{side.record.losses}-{side.record.otLosses} ({side.record.points} pts)</div>
                              <div className="ln">{i === 0 ? 'Road' : 'Home'}: {i === 0 ? side.record.roadRecord : side.record.homeRecord}</div>
                              <div className="ln">Last 10: {side.record.l10Record}</div>
                              <div className="ln">Goals: {side.record.goalsFor} GF, {side.record.goalsAgainst} GA</div>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="sec">
                    <h4>Top scorers</h4>
                    <div className="mx">
                      {[matchupData.away, matchupData.home].map((side, i) => (
                        <div key={i}>
                          <h5>{teamLogo(i === 0 ? awayTeam : homeTeam, 'logo sm')}{side.abbrev}</h5>
                          {side.topScorers.map((player, j) => (
                            <div key={j} className="ln">
                              {player.name}: {player.goals}G, {player.assists}A ({player.points}pts)
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>

                  {aiEnabled && aiAnalysis && (
                    <div className="sec">
                      <h4>🤖 AI-powered key matchups</h4>
                      {aiAnalysis.loading ? (
                        <div className="loading-inline">Analyzing matchup with AI...</div>
                      ) : aiAnalysis.error ? (
                        <div className="ai-error">{aiAnalysis.error}</div>
                      ) : aiAnalysis.analysis ? (
                        <div className="ai-insights">
                          {aiAnalysis.analysis.split('\n').filter(line => line.trim()).map((line, i) => (
                            <div key={i} className="ai-insight">{line}</div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  )}
                </>
              )
            )}

            {/* Live/completed game: stats and scoring plays */}
            {viewMode === 'games' && !isPre && (
              <div className="cols">
                <div className="sec">
                  <h4>Game stats</h4>
                  {statRows.map(([label, a, h]) => {
                    const max = Math.max(a, h, 1);
                    return (
                      <div className="cmp" key={label}>
                        <b>{label === 'FO%' ? `${a}%` : a}</b>
                        <span className="bar l"><i style={{ width: `${a / max * 100}%` }} /></span>
                        <span className="lbl">{label}</span>
                        <span className="bar r"><i style={{ width: `${h / max * 100}%` }} /></span>
                        <b>{label === 'FO%' ? `${h}%` : h}</b>
                      </div>
                    );
                  })}
                  {/* ESPN Gamecast button */}
                  {espnUrl && (
                    <p className="gamecast-row">
                      <a href={espnUrl} target="_blank" rel="noopener noreferrer" className="gamecast">ESPN Gamecast ↗</a>
                    </p>
                  )}
                </div>

                <div className="sec">
                  <h4>Scoring plays</h4>
                  {scoringPlays.length === 0 ? (
                    <p className="panel-note flush">No goals yet.</p>
                  ) : (
                    <ul className="goals">
                      {[...scoringPlays].reverse().map((goal, index) => {
                        const period = goal.periodDescriptor?.number || '?';
                        const time = goal.timeInPeriod || '0:00';
                        const eventOwnerTeamId = goal.details?.eventOwnerTeamId;
                        const scoringTeam = eventOwnerTeamId === awayTeam.id ? awayTeam : homeTeam;

                        // situationCode digits: away goalie, away skaters, home skaters, home goalie.
                        // PP/SH = scorer has more/fewer skaters; a pulled goalie (6 skaters) gets no tag.
                        const sit = /^\d{4}$/.test(String(goal.situationCode || '')) ? String(goal.situationCode) : null;
                        const awaySk = sit ? +sit[1] : 5, homeSk = sit ? +sit[2] : 5;
                        const us = scoringTeam === awayTeam ? awaySk : homeSk;
                        const them = scoringTeam === awayTeam ? homeSk : awaySk;
                        const isPowerPlay = us > them && us <= 5;
                        const isShorthanded = us < them && them <= 5;

                        const assists = [];
                        if (goal.assist1Info?.lastName) {
                          assists.push(`${goal.assist1Info.firstName} ${goal.assist1Info.lastName}${goal.assist1Total ? ` (#${goal.assist1Total})` : ''}`);
                        }
                        if (goal.assist2Info?.lastName) {
                          assists.push(`${goal.assist2Info.firstName} ${goal.assist2Info.lastName}${goal.assist2Total ? ` (#${goal.assist2Total})` : ''}`);
                        }

                        // v1.12.0: Validate NHL highlight URL — fall back to ESPN if invalid
                        const isValidHighlight = goal.videoUrl && !goal.videoUrl.endsWith('/') && goal.videoUrl.length > 30;
                        const espnFallback = getEspnGamecastUrl(selectedGame, espnGameMap);
                        const d = goal.details || {};

                        return (
                          <li key={index} className="goal-item">
                            {teamLogo(scoringTeam)}
                            <div>
                              <div className="when">
                                Period {period > 3 ? 'OT' : period} · {time}
                                {isPowerPlay && <b>PP</b>}
                                {isShorthanded && <b>SH</b>}
                              </div>
                              {goal.scorerInfo?.lastName && (
                                <div className="who">
                                  {goal.scorerInfo.firstName} {goal.scorerInfo.lastName}
                                  {goal.scorerTotal > 0 && ` (#${goal.scorerTotal})`}
                                </div>
                              )}
                              {assists.length > 0 && <div className="ast">Assists: {assists.join(', ')}</div>}
                              {isValidHighlight ? (
                                <a href={goal.videoUrl} target="_blank" rel="noopener noreferrer" className="video-link">
                                  📺 Watch highlight
                                </a>
                              ) : espnFallback ? (
                                <a href={espnFallback} target="_blank" rel="noopener noreferrer" className="video-link video-link-espn">
                                  📺 Watch on ESPN
                                </a>
                              ) : null}
                            </div>
                            {d.awayScore != null && <span className="s">{d.awayScore}-{d.homeScore}</span>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  // --- Render: main views ---
  const gameGroups = viewMode === 'games' ? groupGames(games, favTeams, isToday) : [];

  return (
    <div className="app">
      {UNDER_PRESS_BOX && <div className="pbl-bar"><a href="../">◀ Press Box Live</a></div>}
      <header className="top">
        <div className="wrap">
          <div className="head-row">
            <div className="brand">
              <h1>NHL <b>Live</b></h1>
              <span className="season">{seasonLabel}</span>
            </div>
            <div className="seg" role="group" aria-label="View">
              <button aria-pressed={viewMode === 'games'} onClick={() => setViewMode('games')}>Games</button>
              <button aria-pressed={viewMode === 'myTeam'} onClick={() => setViewMode('myTeam')}>
                {mainStanding ? standingLogo(mainStanding, 'logo xs') : null}My Team
              </button>
              {showPlayoffsTab && (
                <button aria-pressed={viewMode === 'playoffs'} onClick={() => setViewMode('playoffs')}>
                  <img src="stanleycup.png" alt="" className="stanley-cup-icon" />Playoffs
                </button>
              )}
            </div>
          </div>
          {viewMode === 'games' && (
            <div className="nav-row">
              <nav className="daynav" aria-label="Dates">
                <button onClick={() => setSelectedDate(addDays(selectedDate, -7))}>« Past week</button>
                <button onClick={() => setSelectedDate(addDays(selectedDate, -1))}>‹ Prev day</button>
                <button aria-pressed={isToday} onClick={() => setSelectedDate(getTodayString())}>Today</button>
                <button onClick={() => setSelectedDate(addDays(selectedDate, 1))}>Next day ›</button>
                <button onClick={() => setSelectedDate(addDays(selectedDate, 7))}>Future week »</button>
              </nav>
            </div>
          )}
        </div>
      </header>

      {viewMode === 'games' ? (
        <main className="wrap layout">
          <div className="main-col">
            <div className="view-title">
              <h2>{isToday ? "Today's Games" : formatDateHeader(selectedDate).split(',')[0]}</h2>
              <p>{formatDateHeader(selectedDate)}{games.length > 0 && ` · ${games.length} game${games.length > 1 ? 's' : ''}`}</p>
            </div>
            {gamesError ? (
              <div className="error">{gamesError}</div>
            ) : games.length === 0 ? (
              <div className="empty">{isToday ? 'No games scheduled today' : 'No games scheduled for this date'}</div>
            ) : (() => {
              let index = -1;
              return gameGroups.map(group => (
                <section className="group" key={group.name}>
                  <h3 className="group-h">{group.name} <span className="cnt">{group.list.length}</span></h3>
                  <div className="grid">
                    {group.list.map(game => {
                      index++;
                      const myIndex = index;
                      const away = game.awayTeam || {};
                      const home = game.homeTeam || {};
                      const clickable = isGameClickable(game);
                      const isFocused = myIndex === focusedGameIndex;
                      const isLiveGame = isLiveState(game.gameState);
                      const isFinalGame = isFinalState(game.gameState);
                      const espnLive = isLiveGame ? getEspnLiveStatus(game, espnGameMap) : null;
                      const statusText = espnLive
                        ? `${espnLive.line1}${espnLive.line2 ? ` · ${espnLive.line2}` : ''}`
                        : getGameStatus(game);
                      const pillClass = isLiveGame
                        ? (/Intermission/.test(statusText) ? 'brk' : 'live')
                        : isFinalGame ? 'final' : 'pre';
                      const mine = involvesAny(game, favTeams);
                      const row = (t, other) => {
                        const lost = isFinalGame && (t.score ?? 0) < (other.score ?? 0);
                        return (
                          <div className={`team${lost ? ' lost' : ''}`}>
                            {teamLogo(t)}
                            <div className="t-name">
                              <div className="nm">
                                {t.abbrev}
                                {favTeams.includes(t.abbrev) && <span className="fav">★</span>}
                                <small>{recordOf(standingOf(t.abbrev))}</small>
                              </div>
                            </div>
                            <span className="score">{t.score !== undefined ? t.score : '-'}</span>
                          </div>
                        );
                      };
                      return (
                        <div
                          key={game.id}
                          className={`card game-card${isLiveGame ? ' is-live' : ''}${mine ? ' mine' : ''}${isFocused ? ' focused' : ''}`}
                          onClick={() => clickable && handleGameClick(game)}
                          onFocus={() => setFocusedGameIndex(myIndex)}
                          tabIndex={clickable ? 0 : -1}
                          role="button"
                        >
                          <div className="c-top">
                            <span className={`pill ${pillClass}`}>{statusText}</span>
                            <span className="tv">{tvLine(game)}</span>
                            {mine && <span className="star">★ My Team</span>}
                          </div>
                          {row(away, home)}
                          {row(home, away)}
                        </div>
                      );
                    })}
                  </div>
                </section>
              ));
            })()}
          </div>
          <aside>
            {myTeamPanel()}
            {standingsPanel()}
          </aside>
        </main>

      ) : viewMode === 'myTeam' ? (
        <main className="wrap layout">
          <div className="main-col my-team-view">
            {standingsError ? (
              <div className="error">{standingsError}</div>
            ) : !standings ? (
              <div className="loading-spinner">Loading team data...</div>
            ) : (() => {
              const teamData = standings.standings.find(t => t.teamAbbrev.default === favoriteTeam);
              if (!teamData) return <div className="empty">Team not found</div>;

              // v1.13.0: Playoff mode — switch layout when playoffs are active
              const inPlayoffMode = isPlayoffSeason(teamSchedule?.games || []);

              const gamesRemaining = 82 - teamData.gamesPlayed;
              const divisionTeams = standings.standings
                .filter(t => t.divisionAbbrev === teamData.divisionAbbrev)
                .sort((a, b) => b.points - a.points)
                .slice(0, 6);
              const teamPoints = teamData.points;

              const todayStr = getTodayString();
              const remainingGames = (teamSchedule?.games || [])
                .filter(game => {
                  const isCompleted = game.gameState === 'FINAL' || game.gameState === 'OFF';
                  return !isCompleted && game.gameDate >= todayStr;
                })
                .slice(0, 10);

              return (
                <>
                  {/* Team selector (v1.15.0: up to 5 teams) */}
                  <FavBar options={favOptions} favIds={favTeams} viewId={favoriteTeam} onView={setViewTeam} onSetFavs={setFavTeams} />

                  {/* Team summary */}
                  <div className="band">
                    {standingLogo(teamData)}
                    <div>
                      <h2>{teamData.teamName.default}</h2>
                      <span className="season">{seasonLabel}</span>
                    </div>
                  </div>
                  <div className="tiles">
                    <div><span>Record</span><b>{recordOf(teamData)}</b></div>
                    <div className="hl"><span>Points</span><b>{teamData.points}</b></div>
                    <div><span>Division</span><b>{teamData.divisionSequence}{getOrdinalSuffix(teamData.divisionSequence)} {teamData.divisionAbbrev}</b></div>
                    <div><span>GP left</span><b>{gamesRemaining}</b></div>
                  </div>

                  {!inPlayoffMode && (
                    <div className="two">
                      {/* Division standings */}
                      <div className="panel">
                        <div className="panel-h"><h3>{teamData.divisionName} standings</h3></div>
                        <table className="stand">
                          <thead><tr><th>#</th><th>Team</th><th>PTS</th><th>Gap</th></tr></thead>
                          <tbody>
                            {divisionTeams.map((team, index) => {
                              const pointDiff = team.points - teamPoints;
                              const isTeam = team.teamAbbrev.default === favoriteTeam;
                              return (
                                <tr key={team.teamAbbrev.default} className={isTeam ? 'me' : ''}>
                                  <td>{index + 1}</td>
                                  <td><span className="tm">{standingLogo(team)}{team.teamName.default}</span></td>
                                  <td className="pts">{team.points}</td>
                                  <td className={isTeam ? '' : pointDiff > 0 ? 'ahead' : pointDiff < 0 ? 'behind' : ''}>
                                    {isTeam ? '—' : pointDiff > 0 ? `+${pointDiff}` : pointDiff < 0 ? pointDiff : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      {/* AI Analyst (v1.15.1: only when the server has an AI key) */}
                      {aiEnabled && <div className="panel">
                        <div className="panel-h"><h3>⚡ AI Analyst</h3></div>
                        <div className="brief">
                          {aiBriefLoading && (
                            <div className="ai-loading">
                              <div className="spinner"></div>
                              <span>Analyzing playoff implications...</span>
                            </div>
                          )}
                          {aiBriefError && <div className="ai-error">{aiBriefError}</div>}
                          {aiBrief && !aiBriefLoading && (
                            <>
                              <p>{aiBrief}</p>
                              <small>Generated by AI · Updated daily</small>
                            </>
                          )}
                        </div>
                      </div>}
                    </div>
                  )}

                  {/* Remaining schedule — hidden in playoff mode */}
                  {!inPlayoffMode && scheduleError && <div className="error">{scheduleError}</div>}
                  {!inPlayoffMode && remainingGames.length > 0 && (
                    <div className="panel stack">
                      <div className="panel-h"><h3>Remaining schedule</h3><span className="season">next {remainingGames.length}</span></div>
                      <ul className="sched">
                        {remainingGames.map(game => {
                          const isHome = game.homeTeam.abbrev === favoriteTeam;
                          const opponent = isHome ? game.awayTeam : game.homeTeam;
                          const opponentStanding = standings.standings.find(
                            t => t.teamAbbrev.default === opponent.abbrev
                          );
                          if (!opponentStanding) return null;

                          const importance = getGameImportance(opponentStanding.points, teamPoints);
                          const [, month, day] = game.gameDate.split('-');
                          const monthNames = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
                          const dateStr = `${monthNames[parseInt(month) - 1]} ${parseInt(day)}`;

                          return (
                            <li key={game.id} className={`importance-${importance.level}`}>
                              <span className="d">{dateStr}<br />{isHome ? '🏠' : '✈️'}</span>
                              {teamLogo(opponent)}
                              <span className="o">
                                vs {opponent.placeName.default}
                                <small>{opponentStanding.points} pts · {Math.abs(opponentStanding.points - teamPoints)} pt gap</small>
                              </span>
                              {importance.label
                                ? <span className={`badge importance-${importance.level}`}>{importance.label}</span>
                                : <span />}
                            </li>
                          );
                        })}
                      </ul>
                      <p className="panel-note">Edge colour: red within 3 points of you (MUST WIN), amber within 7, blue within 12.</p>
                    </div>
                  )}

                  {/* v1.13.0: Playoff mode — series hero replaces standings/schedule */}
                  {inPlayoffMode && (
                    <div className="playoff-mode-section">
                      <div className="playoff-mode-header">
                        <img src="stanleycup.png" alt="Stanley Cup" className="playoff-mode-cup" />
                        <span className="playoff-mode-title">2026 NHL PLAYOFFS</span>
                        <img src="stanleycup.png" alt="Stanley Cup" className="playoff-mode-cup" />
                      </div>
                      {teamSeries ? (() => {
                        const seasonStats = teamSchedule && teamSeries.opponent
                          ? getSeasonSeriesStats(teamSchedule, favoriteTeam, teamSeries.opponent)
                          : null;
                        const seriesGames = teamSchedule && teamSeries.opponent
                          ? getSeriesGames(teamSchedule, favoriteTeam, teamSeries.opponent)
                          : [];
                        return (
                          <PlayoffStatus
                            series={teamSeries}
                            seasonSeriesStats={seasonStats}
                            seriesBrief={seriesBrief}
                            seriesBriefLoading={seriesBriefLoading}
                            aiEnabled={aiEnabled}
                            seriesGames={seriesGames}
                            favoriteTeam={favoriteTeam}
                            allTeamSeries={allTeamSeries}
                            teamSchedule={teamSchedule}
                          />
                        );
                      })() : (
                        <div className="playoff-no-series">
                          <div className="playoff-no-series-text">
                            {teamSeries === null
                              ? '⏳ Awaiting playoff matchup...'
                              : '❌ Season ended — did not qualify'}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </>
              );
            })()}
          </div>
          <aside>
            {standingsPanel()}
          </aside>
        </main>

      ) : viewMode === 'playoffs' ? (
        <main className="wrap playoffs-view">
          {playoffError ? (
            <div className="error">{playoffError}</div>
          ) : !playoffBracket ? (
            <div className="loading-spinner">Loading playoff bracket...</div>
          ) : selectedBracketSeries ? (() => {
                // v1.13.0m: Detail view replaces bracket — no scrolling needed
                const topAbbrev = selectedBracketSeries.topSeedTeam?.abbrev;
                const botAbbrev = selectedBracketSeries.bottomSeedTeam?.abbrev;
                const topName = selectedBracketSeries.topSeedTeam?.name?.default || topAbbrev;
                const botName = selectedBracketSeries.bottomSeedTeam?.name?.default || botAbbrev;
                const topWins = selectedBracketSeries.topSeedWins || 0;
                const botWins = selectedBracketSeries.bottomSeedWins || 0;

                let statusText = `Series tied ${topWins}-${botWins}`;
                if (topWins > botWins) statusText = `${topAbbrev} leads ${topWins}-${botWins}`;
                else if (botWins > topWins) statusText = `${botAbbrev} leads ${botWins}-${topWins}`;
                if (topWins >= 4) statusText = `${topAbbrev} wins series 4-${botWins}`;
                if (botWins >= 4) statusText = `${botAbbrev} wins series 4-${topWins}`;

                const seriesGames = selectedSeriesSchedule
                  ? getSeriesGames(selectedSeriesSchedule,
                      favoriteTeam === topAbbrev || favoriteTeam === botAbbrev
                        ? favoriteTeam
                        : topAbbrev,
                      favoriteTeam === topAbbrev ? botAbbrev :
                      favoriteTeam === botAbbrev ? topAbbrev : botAbbrev
                    )
                  : [];

                return (
                  <>
                    <button className="back" onClick={() => {
                      setSelectedBracketSeries(null);
                      setSelectedBracketSeriesKey(null);
                    }}>← Back to Bracket</button>
                    <div className="bracket-series-detail">
                      <div className="bracket-detail-header">
                        <div className="bracket-detail-teams">
                          <Logo src={selectedBracketSeries.topSeedTeam?.logo} alt={topAbbrev} className="logo bracket-detail-logo" />
                          <span className="bracket-detail-vs">vs</span>
                          <Logo src={selectedBracketSeries.bottomSeedTeam?.logo} alt={botAbbrev} className="logo bracket-detail-logo" />
                        </div>
                        <div className="bracket-detail-names">{topName} vs {botName}</div>
                        <div className="bracket-detail-score">{topWins} — {botWins}</div>
                        <div className="bracket-detail-status">{statusText}</div>
                      </div>

                      {seriesGames.length > 0 ? (
                        <div className="bracket-detail-games">
                          <div className="bracket-detail-section-title">📅 SERIES SCHEDULE</div>
                          {seriesGames.map(game => (
                            <div key={game.gameNumber} className={`bracket-game-row ${game.isFinal ? 'game-final' : 'game-upcoming'}`}>
                              <span className="bracket-game-num">Game {game.gameNumber}</span>
                              <span className="bracket-game-loc">{game.isHome ? '🏠' : '✈️'}</span>
                              <span className="bracket-game-date">{game.date || 'TBD'}</span>
                              {game.isFinal && game.teamScore !== null ? (
                                <span className={`bracket-game-result ${game.won ? 'result-win' : 'result-loss'}`}>
                                  {game.isHome
                                    ? `${topAbbrev} ${game.won ? game.teamScore : game.oppScore}–${game.won ? game.oppScore : game.teamScore} ${botAbbrev}`
                                    : `${botAbbrev} ${game.won ? game.teamScore : game.oppScore}–${game.won ? game.oppScore : game.teamScore} ${topAbbrev}`
                                  }
                                </span>
                              ) : game.time ? (
                                <span className="bracket-game-tbd">
                                  {new Date(game.time).toLocaleTimeString('en-US', {
                                    hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
                                  })}
                                </span>
                              ) : (
                                <span className="bracket-game-tbd">TBD</span>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : selectedSeriesSchedule === null ? (
                        <div className="bracket-detail-games">
                          <div className="bracket-detail-section-title">📅 SERIES SCHEDULE</div>
                          <div className="bracket-game-row">Loading...</div>
                        </div>
                      ) : null}
                    </div>
                  </>
                );
              })()
          : (
            <PlayoffBracket
              bracketData={playoffBracket}
              onSeriesClick={(series, key) => {
                setSelectedBracketSeries(series);
                setSelectedBracketSeriesKey(key);
              }}
              selectedSeriesKey={selectedBracketSeriesKey}
            />
          )}
        </main>
      ) : null}

      <footer className="note wrap">Scores, schedules and standings from the NHL; live clock lines from ESPN.</footer>
    </div>
  );
}

export default App;
