import React, { useEffect, useRef, useState } from 'react';
import { Game, GameDetailData, GameStatus } from '../types';
import { fetchGameDetail, periodLabel } from '../services/espnService';
import { conferenceTag, isLive } from '../utils/games';
import { formatKickoffTime } from '../utils/date';
import StatusPill from './StatusPill';
import TeamLogo from './TeamLogo';
import PlayerStatsTable from './PlayerStatsTable';

interface Props {
  /** The board's copy of the game — App keeps it current through its own poll. */
  game: Game;
  onClose: () => void;
}

const DETAIL_POLL_MS = 30000;

const GameDetail: React.FC<Props> = ({ game, onClose }) => {
  const [detail, setDetail] = useState<GameDetailData | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [statsOpen, setStatsOpen] = useState(game.status === GameStatus.FINAL);
  const [statsSide, setStatsSide] = useState<'away' | 'home'>('away');
  const [statsMode, setStatsMode] = useState<'offense' | 'defense'>('offense');
  const closeRef = useRef<HTMLButtonElement>(null);
  const live = isLive(game);

  // Fetch on open; re-fetch every 30s while the game is live. A failed
  // re-fetch keeps what's already shown.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const data = await fetchGameDetail(game.id);
      if (cancelled) return;
      if (data) setDetail(data);
      setLoaded(true);
    };
    load();
    if (!live) return () => { cancelled = true; };
    const timer = setInterval(load, DETAIL_POLL_MS);
    return () => { cancelled = true; clearInterval(timer); };
  }, [game.id, live]);

  // Player stats open by themselves once the game is over.
  useEffect(() => {
    if (game.status === GameStatus.FINAL) setStatsOpen(true);
  }, [game.status]);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const { home, away, situation } = game;
  const scheduled = game.status === GameStatus.SCHEDULED;
  const where = [game.venue, game.city].filter(Boolean).join(' · ');
  const teamOf = (id: string) => (id === home.id ? home : away);

  const periods = Math.max(home.linescores.length, away.linescores.length);
  const periodHeads = Array.from({ length: periods }, (_, i) => (i < 4 ? String(i + 1) : periodLabel(i + 1)));

  const Side = ({ side }: { side: 'home' | 'away' }) => {
    const t = game[side];
    const o = game[side === 'home' ? 'away' : 'home'];
    const lost = game.status === GameStatus.FINAL && t.score < o.score;
    return (
      <div className={`side${lost ? ' lost' : ''}`}>
        <TeamLogo teamId={t.id} logo={t.logo} abbreviation={t.abbreviation} color={t.color} size="lg" />
        <div className="bn">{t.rank && <span className="rk">{t.rank}</span>}{t.location}</div>
        <div className="br">{t.nickname}{t.record && ` · ${t.record}`}</div>
        <div className="bs">{scheduled ? '' : t.score}</div>
      </div>
    );
  };

  const odds = detail?.odds;

  return (
    <div className="modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${away.shortName} at ${home.shortName}`}>
        <div className="sh-top">
          <StatusPill game={game} />
          <span className="sh-meta">{conferenceTag(game)}{game.neutralSite ? ' · Neutral site' : ''}{where && ` · ${where}`}</span>
          <button ref={closeRef} className="x" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="board">
          <Side side="away" />
          <div className="mid">
            <span>{game.neutralSite ? 'vs' : '@'}</span>
            <span>{game.broadcasts.join(', ')}</span>
          </div>
          <Side side="home" />
        </div>
        {game.note && <p className="game-note">{game.note}</p>}

        {live && (
          <div className="sec">
            <h4>On the field</h4>
            {game.status === GameStatus.HALFTIME ? (
              <div className="situ"><span className="dd">Halftime</span></div>
            ) : (
              <div className="situ">
                <span className="dd">{situation?.downDistance || 'Between plays'}</span>
                {situation?.isRedZone && <span className="rz">RED ZONE</span>}
                {situation?.lastPlay && <p>Last play: {situation.lastPlay}</p>}
              </div>
            )}
            {situation?.homeWinPct != null && (
              <WinBar awayLabel={away.abbreviation} homeLabel={home.abbreviation}
                awayColor={away.color} homeColor={home.color} homePct={situation.homeWinPct} caption="Win probability (ESPN)" />
            )}
          </div>
        )}

        {scheduled && (
          <div className="sec">
            <h4>Matchup</h4>
            <div className="odds">
              <div><b>KICKOFF</b>{formatKickoffTime(game.startTime)}</div>
              {odds?.details
                ? <div><b>LINE · {odds.provider.toUpperCase()}</b>{odds.details}</div>
                : <div><b>LINE</b>{loaded ? 'Not posted' : '…'}</div>}
              {odds?.overUnder != null && <div><b>OVER/UNDER</b>{odds.overUnder}</div>}
              <div><b>TV</b>{game.broadcasts.join(', ') || 'TBA'}</div>
            </div>
            {odds?.homeWinProbability != null && (
              <WinBar awayLabel={away.abbreviation} homeLabel={home.abbreviation}
                awayColor={away.color} homeColor={home.color} homePct={odds.homeWinProbability}
                caption={`Implied by the ${odds.provider} moneyline`} />
            )}
          </div>
        )}

        {periods > 0 && (
          <div className="sec">
            <h4>Line score</h4>
            <div className="ls-wrap">
              <table className="ls">
                <thead><tr><th />{periodHeads.map(h => <th key={h}>{h}</th>)}<th>T</th></tr></thead>
                <tbody>
                  {[away, home].map(t => (
                    <tr key={t.id}>
                      <td>{t.abbreviation}</td>
                      {periodHeads.map((h, i) => <td key={h}>{t.linescores[i] ?? ''}</td>)}
                      <td>{t.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!scheduled && (
          <div className="sec">
            <h4>Scoring plays</h4>
            {!loaded ? <p className="muted">Loading…</p>
              : !detail ? <p className="muted">Couldn't load this game's details from ESPN. They'll retry while the game is live.</p>
              : detail.scoringPlays.length === 0 ? <p className="muted">No scoring yet.</p>
              : (
                <ol className="plays">
                  {detail.scoringPlays.map(p => {
                    const t = teamOf(p.teamId);
                    return (
                      <li key={p.id}>
                        <TeamLogo teamId={t.id} logo={t.logo} abbreviation={t.abbreviation} color={t.color} size="sm" />
                        <span className="ty">{p.type}</span>
                        <span className="tx">{p.text}<small>{periodLabel(p.quarter)} · {p.clock}</small></span>
                        <span className="sc">{p.awayScore}–{p.homeScore}</span>
                      </li>
                    );
                  })}
                </ol>
              )}
          </div>
        )}

        {detail && detail.teamStats.length > 0 && (
          <div className="sec">
            <h4>Team stats</h4>
            <div className="ls-wrap">
              <table className="tstats">
                <thead><tr><th>{away.abbreviation}</th><th /><th>{home.abbreviation}</th></tr></thead>
                <tbody>
                  {detail.teamStats.map(s => (
                    <tr key={s.label}><td>{s.away}</td><th scope="row">{s.label}</th><td>{s.home}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {detail && !scheduled && (detail.homePlayers.length > 0 || detail.awayPlayers.length > 0) && (
          <div className="sec">
            <button className="sec-toggle" onClick={() => setStatsOpen(o => !o)} aria-expanded={statsOpen}>
              <h4>Player performance</h4><span aria-hidden="true">{statsOpen ? '−' : '+'}</span>
            </button>
            {statsOpen && (
              <>
                <div className="ps-controls">
                  <div className="seg" role="group" aria-label="Team">
                    <button aria-pressed={statsSide === 'away'} onClick={() => setStatsSide('away')}>{away.abbreviation}</button>
                    <button aria-pressed={statsSide === 'home'} onClick={() => setStatsSide('home')}>{home.abbreviation}</button>
                  </div>
                  <div className="seg" role="group" aria-label="Side of the ball">
                    <button aria-pressed={statsMode === 'offense'} onClick={() => setStatsMode('offense')}>Offense</button>
                    <button aria-pressed={statsMode === 'defense'} onClick={() => setStatsMode('defense')}>Defense</button>
                  </div>
                </div>
                <PlayerStatsTable
                  players={statsSide === 'home' ? detail.homePlayers : detail.awayPlayers}
                  viewMode={statsMode}
                />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const WinBar: React.FC<{
  awayLabel: string; homeLabel: string; awayColor: string; homeColor: string; homePct: number; caption: string;
}> = ({ awayLabel, homeLabel, awayColor, homeColor, homePct, caption }) => (
  <>
    <div className="wp" role="img" aria-label={`${caption}: ${awayLabel} ${100 - homePct}%, ${homeLabel} ${homePct}%`}>
      <span style={{ width: `${100 - homePct}%`, background: awayColor }} />
      <span style={{ width: `${homePct}%`, background: homeColor }} />
    </div>
    <div className="wp-lbl"><span>{awayLabel} {100 - homePct}%</span><span>{caption}</span><span>{homePct}% {homeLabel}</span></div>
  </>
);

export default GameDetail;
