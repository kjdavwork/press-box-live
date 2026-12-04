
import React, { useState, useEffect } from 'react';
import { Game, GameStatus, GameOdds, ScoringPlay } from '../types';
import PlayerStatsTable from './PlayerStatsTable';
import { fetchGameSummary, fetchSingleGame, fetchGameOdds } from '../services/espnService';
import HalftimeShow from './HalftimeShow';
import TeamLogo from './TeamLogo';
import { Ball, Pips } from './GameCard';
import { ordinal } from '../utils/ordinal';
import { formatKickoffTime, formatDisplayDate } from '../utils/nflDate';

interface Props {
  game: Game;
  onClose: () => void;
}

// NFL.com's own game-highlights page has short "IN GAME HIGHLIGHT" clips —
// confirmed live (2026-08-15) to include real scoring plays (a TD, a FG),
// updating during the game itself, not just post-game — no login/subscription
// needed. Chosen over ESPN's per-play video matching (removed, see
// espnService.ts) because ESPN produces essentially no clips for preseason
// games. These clips have no stable per-clip URL (JS-triggered inline
// players, not individual pages), so every scoring play links to the same
// game-level highlights page rather than one specific play's clip.
//
// URL shape: nfl.com/games/{away-nickname}-at-{home-nickname}-{year}-{pre|reg}-{week}
// Confirmed live 2026-08-15 for one data point: ESPN's own week number is
// off by +1 from NFL.com's preseason week numbering (ESPN "week 2" ==
// NFL.com "pre-1", likely because NFL.com doesn't count the Hall of Fame
// Game the way ESPN does) — "pre-1" returned the correct game, "pre-2"
// 404'd. Regular-season offset is UNVERIFIED (assumed 0 here — no Hall of
// Fame Game issue there), and postseason slugs use different naming
// entirely (not "post-N"), so this deliberately returns null for
// postseason rather than guessing wrong. See BACKLOG.md.
const PRESEASON_WEEK_OFFSET = 1;

const buildNflComGameUrl = (game: Game): string | null => {
  const { awayTeam, homeTeam, seasonYear, seasonType, week, status } = game;
  if (!awayTeam.nickname || !homeTeam.nickname || !seasonYear || !week) return null;

  const typeSlug = seasonType === 1 ? 'pre' : seasonType === 2 ? 'reg' : null;
  if (!typeSlug) return null;

  const nflWeek = typeSlug === 'pre' ? week - PRESEASON_WEEK_OFFSET : week;
  if (nflWeek < 1) return null;

  const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const tab = status === GameStatus.FINAL ? 'replays-highlights' : 'highlights';
  return `https://www.nfl.com/games/${slugify(awayTeam.nickname)}-at-${slugify(homeTeam.nickname)}-${seasonYear}-${typeSlug}-${nflWeek}?tab=${tab}`;
};

const GameDetail: React.FC<Props> = ({ game, onClose }) => {
  const [liveGame, setLiveGame] = useState<Game>(game);
  const [isStatsLoading, setIsStatsLoading] = useState(true);
  const [statsView, setStatsView] = useState<'offense' | 'defense'>('offense');
  const [lastGameUpdate, setLastGameUpdate] = useState<Date | null>(
    game.status === GameStatus.LIVE || game.status === GameStatus.HALFTIME ? new Date() : null
  );
  const [gameOdds, setGameOdds] = useState<GameOdds | null>(null);
  const [scoringPlays, setScoringPlays] = useState<ScoringPlay[]>([]);
  // Collapsed by default to keep scoring plays front and center while a game
  // is live; auto-expands once the game ends since the full box score is
  // usually what you want at that point.
  const [isStatsExpanded, setIsStatsExpanded] = useState(game.status === GameStatus.FINAL);
  // The halftime animation normally fills this space; clicking it swaps to
  // showing Scoring Plays + Player Performance instead, since those are
  // otherwise unreachable for the whole halftime window.
  const [isHalftimeStatsView, setIsHalftimeStatsView] = useState(false);

  // Auto-expand stats if the game ends while the modal is open (not just
  // when opened after the fact, which the isStatsExpanded initializer covers).
  useEffect(() => {
    if (liveGame.status === GameStatus.FINAL) {
      setIsStatsExpanded(true);
    }
  }, [liveGame.status]);

  // Timeouts remaining only come from the /scoreboard endpoint's `situation`
  // object (fetchNflScoreboard), not /summary (fetchSingleGame) — see the
  // comment on fetchSingleGame's mapTeam in espnService.ts. App.tsx already
  // re-polls /scoreboard every 60s and hands down a fresh `game` prop, so
  // overlay its timeout counts onto liveGame here instead of re-fetching.
  useEffect(() => {
    setLiveGame(prev => ({
      ...prev,
      homeTeam: { ...prev.homeTeam, timeoutsLeft: game.homeTeam.timeoutsLeft },
      awayTeam: { ...prev.awayTeam, timeoutsLeft: game.awayTeam.timeoutsLeft },
    }));
  }, [game.homeTeam.timeoutsLeft, game.awayTeam.timeoutsLeft]);

  useEffect(() => {
    const loadDetailedStats = async () => {
      console.log('[GameDetail] Loading stats for game:', game.id, 'Status:', game.status);
      setIsStatsLoading(true);
      
      // Set initial timestamp
      setLastGameUpdate(new Date());
      
      if (game.status !== GameStatus.SCHEDULED) {
        // Fetch fresh game data
        const freshGame = await fetchSingleGame(game.id);
        const summary = await fetchGameSummary(game.id);
        
        console.log('[GameDetail] Fresh game data:', freshGame);
        
        if (freshGame) {
          // fetchSingleGame (/summary) has no real timeout data — it always
          // reports the static fallback of 3 (see espnService.ts). Preserve
          // whatever timeoutsLeft is already in state (kept fresh by the
          // scoreboard-overlay effect above) instead of clobbering it with
          // that fallback on every poll.
          setLiveGame(prev => ({
            ...freshGame,
            homeTeam: {
              ...freshGame.homeTeam,
              timeoutsLeft: prev.homeTeam.timeoutsLeft,
              players: summary.homePlayers,
              turnovers: summary.turnovers.home
            },
            awayTeam: {
              ...freshGame.awayTeam,
              timeoutsLeft: prev.awayTeam.timeoutsLeft,
              players: summary.awayPlayers,
              turnovers: summary.turnovers.away
            }
          }));
          setScoringPlays(summary.scoringPlays);
          setLastGameUpdate(new Date());
          console.log('[GameDetail] Updated game state at:', new Date().toLocaleTimeString());
        }
      }
      setIsStatsLoading(false);
    };

    loadDetailedStats();

    // Real sportsbook line for scheduled games (not AI-generated).
    if (game.status === GameStatus.SCHEDULED) {
      fetchGameOdds(game.id).then(setGameOdds);
    }

    // Auto-refresh every 30 seconds for live/halftime games only
    // Use initial game status to set up interval once
    const isLiveGame = game.status === GameStatus.LIVE || game.status === GameStatus.HALFTIME;
    let refreshInterval: any;
    if (isLiveGame) {
      console.log('[GameDetail] Setting up 30s auto-refresh interval');
      refreshInterval = setInterval(() => {
        console.log('[GameDetail] Auto-refresh triggered');
        loadDetailedStats();
      }, 30000);
    }

    return () => {
      if (refreshInterval) {
        console.log('[GameDetail] Clearing auto-refresh interval');
        clearInterval(refreshInterval);
      }
    };
  }, [game.id, game.status]);

  const isFinal = liveGame.status === GameStatus.FINAL;
  const isScheduled = liveGame.status === GameStatus.SCHEDULED;
  const isHalftime = liveGame.status === GameStatus.HALFTIME;
  const isLive = liveGame.status === GameStatus.LIVE;
  // Scoring Plays / Player Performance are normally hidden during halftime
  // (the animation takes over), but stay reachable via isHalftimeStatsView.
  const showGameDetails = !isScheduled && (!isHalftime || isHalftimeStatsView);

  const projectedWinnerName = gameOdds
    ? (gameOdds.favoriteTeamId === liveGame.homeTeam.id ? liveGame.homeTeam.name : liveGame.awayTeam.name)
    : null;

  // V36: Escape closes the sheet, and the page behind it doesn't scroll.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  // Records, TV and the stadium come from the scoreboard (the `game` prop);
  // /summary (liveGame) doesn't carry them.
  const recordOf = (side: 'home' | 'away') => (side === 'home' ? game.homeTeam.record : game.awayTeam.record) || '';
  const where = [game.week ? `Week ${game.week}` : '', game.venue || '', (game.tv || []).join(', ')].filter(Boolean).join(' · ');

  const side = (k: 'home' | 'away') => {
    const t = k === 'home' ? liveGame.homeTeam : liveGame.awayTeam;
    const o = k === 'home' ? liveGame.awayTeam : liveGame.homeTeam;
    const lost = isFinal && t.score < o.score;
    return (
      <div className={`side${lost ? ' lost' : ''}`}>
        <TeamLogo logo={t.logo} abbreviation={t.abbreviation} color={t.color} />
        <div className="bn">{t.name}{(isLive || isHalftime) && t.possession && <Ball />}</div>
        <div className="br">
          {recordOf(k)}
          {isLive && <><Pips n={t.timeoutsLeft} /> {t.timeoutsLeft} TO</>}
        </div>
        {!isScheduled && <div className="bs">{t.score}</div>}
      </div>
    );
  };

  // The ball-position bar (kept at the user's request): away goal on the left,
  // home goal on the right, end zones in the teams' colours; white = the ball,
  // yellow = the first-down line. Needs a spot like "IND 37".
  const fieldBar = () => {
    const m = /([A-Z]{2,3})\s+(\d+)/.exec(liveGame.yardLine || '');
    if (!m) return null;
    const yd = +m[2];
    const fromAwayGoal = m[1] === liveGame.homeTeam.abbreviation ? 100 - yd : yd;
    const pct = (v: number) => `${(8.33 + v * 0.8333).toFixed(2)}%`;
    const dir = liveGame.awayTeam.possession ? 1 : liveGame.homeTeam.possession ? -1 : 0;
    const fd = dir && liveGame.down > 0 && liveGame.distance ? Math.max(0, Math.min(100, fromAwayGoal + dir * liveGame.distance)) : null;
    return (
      <div className="field" aria-label={`Ball at ${liveGame.yardLine}`}
        style={{ '--ez': liveGame.awayTeam.color, '--ez2': liveGame.homeTeam.color } as React.CSSProperties}>
        <i style={{ left: pct(fromAwayGoal) }} />
        {fd != null && <i className="fd" style={{ left: pct(fd) }} />}
      </div>
    );
  };

  const possTeam = liveGame.awayTeam.possession ? liveGame.awayTeam : liveGame.homeTeam.possession ? liveGame.homeTeam : null;
  const nflComUrl = buildNflComGameUrl(liveGame);

  return (
    <div className="modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${liveGame.awayTeam.abbreviation} at ${liveGame.homeTeam.abbreviation}`}>
        <div className="sh-top">
          <span className="where">{where}</span>
          {lastGameUpdate && (isLive || isHalftime) && <span className="sync">Last sync {lastGameUpdate.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</span>}
          <button className="x" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="board">
          {side('away')}
          <div className="mid">
            {isLive ? <><span>Quarter {liveGame.quarter}</span><span className="clk">{liveGame.clock}</span></>
              : isHalftime ? <span className="clk">Halftime</span>
              : isFinal ? <span className="clk">{liveGame.quarter > 4 ? 'Final/OT' : 'Final'}</span>
              : <><span>Kickoff</span><span className="clk">{formatKickoffTime(liveGame.startTime)}</span><span>{formatDisplayDate(new Date(liveGame.startTime))}</span></>}
          </div>
          {side('home')}
        </div>

        {/* Situation / last play, while the game is on (a final's last play is just "END GAME") */}
        {isLive && (
          <div className="sec">
            <h4>{liveGame.down > 0 ? 'Situation' : 'Last play'}</h4>
            <div className="situ">
              {liveGame.down > 0 && <span className="chip">{ordinal(liveGame.down)} &amp; {liveGame.distance}</span>}
              {liveGame.yardLine && <span className="yl">Ball on {liveGame.yardLine}</span>}
              {possTeam && <span>{possTeam.abbreviation} ball</span>}
            </div>
            <p className="lastplay">{liveGame.lastPlay}</p>
            {fieldBar()}
          </div>
        )}

        {/* Halftime show: tap it for scoring plays and stats */}
        {isHalftime && !isHalftimeStatsView && (
          <button className="ht-full" onClick={() => setIsHalftimeStatsView(true)}>
            <HalftimeShow variant="full" homeTeam={liveGame.homeTeam} />
            <span className="cap"><b>HALFTIME</b><span>Tap for scoring plays and stats</span></span>
          </button>
        )}
        {isHalftime && isHalftimeStatsView && (
          <button className="ht-back" onClick={() => setIsHalftimeStatsView(false)}>
            <span className="ht-mini"><HalftimeShow variant="compact" homeTeam={liveGame.homeTeam} /></span>
            ◀ Back to the halftime show
          </button>
        )}

        {/* Scoring plays, newest first, one highlights link for the game */}
        {showGameDetails && scoringPlays.length > 0 && (
          <div className="sec">
            <h4>Scoring plays {nflComUrl && <a href={nflComUrl} target="_blank" rel="noopener noreferrer">▶ Watch game highlights</a>}</h4>
            <ul className="plays">
              {scoringPlays.map(play => {
                const t = play.teamId === liveGame.homeTeam.id ? liveGame.homeTeam : liveGame.awayTeam;
                return (
                  <li key={play.id}>
                    <TeamLogo logo={t.logo} abbreviation={play.teamAbbreviation || t.abbreviation} color={t.color} />
                    <div>
                      <div className="meta"><b>{play.scoringTypeDisplay}</b><span>Q{play.quarter} · {play.clockDisplay}</span></div>
                      {play.text}
                    </div>
                    <span className="s">{play.awayScore}-{play.homeScore}</span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {/* Projected winner: the real sportsbook line, no AI */}
        {isScheduled && gameOdds && projectedWinnerName && (
          <div className="sec">
            <h4>Projected winner · {gameOdds.provider} line</h4>
            <div className="proj">
              <div>
                <div className="who">{projectedWinnerName}</div>
                <div className="ln">Spread {gameOdds.spread} · O/U {gameOdds.overUnder}</div>
              </div>
              <div>
                <div className="wp-lbl"><span>{liveGame.awayTeam.abbreviation} {100 - gameOdds.homeWinProbability}%</span><span>{liveGame.homeTeam.abbreviation} {gameOdds.homeWinProbability}%</span></div>
                <div className="wp">
                  <span style={{ width: `${100 - gameOdds.homeWinProbability}%`, background: liveGame.awayTeam.color }} />
                  <span style={{ width: `${gameOdds.homeWinProbability}%`, background: liveGame.homeTeam.color }} />
                </div>
              </div>
            </div>
          </div>
        )}
        {isScheduled && <div className="sec"><p className="notyet">Player stats appear once the game kicks off.</p></div>}

        {/* Player performance: collapsed while live, open once final */}
        {showGameDetails && (
          <div className="sec">
            <h4>
              <button className="perf-h" onClick={() => setIsStatsExpanded(v => !v)} aria-expanded={isStatsExpanded}>
                <span className="car">▸</span> Player performance
              </button>
              {isStatsExpanded && (
                <span className="seg">
                  {(['offense', 'defense'] as const).map(k => (
                    <button key={k} onClick={() => setStatsView(k)} aria-pressed={statsView === k}>{k === 'offense' ? 'Offense' : 'Defense'}</button>
                  ))}
                </span>
              )}
            </h4>
            {isStatsExpanded ? (
              isStatsLoading && !liveGame.awayTeam.players.length && !liveGame.homeTeam.players.length
                ? <p className="notyet">Loading…</p>
                : (
                  <div className="perf">
                    {[liveGame.awayTeam, liveGame.homeTeam].map(t => (
                      <div key={t.id}>
                        <h5><TeamLogo logo={t.logo} abbreviation={t.abbreviation} color={t.color} />{t.name}</h5>
                        <PlayerStatsTable players={t.players} teamColor={t.color} viewMode={statsView} />
                      </div>
                    ))}
                  </div>
                )
            ) : <p className="notyet">Tap to see passing, rushing, receiving and defense for both teams.</p>}
          </div>
        )}
      </div>
    </div>
  );
};

export default GameDetail;
