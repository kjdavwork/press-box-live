import React, { useEffect, useRef, useState } from 'react';
import { BoxPlayer, Game, GameDetailData, GameStatus, LiveState, SideLive } from '../types';
import { periodLabel } from '../services/espnService';
import { EVENT_KINDS, isLive, playKind } from '../utils/games';
import { formatTipTime } from '../utils/date';
import { teamColors } from '../utils/teamPalette';
import StatusPill from './StatusPill';
import TeamLogo from './TeamLogo';
import HalftimeShow from './HalftimeShow';
import { NoticeTag, Pips, useScoreFlash } from './GameCard';

interface Props {
  /** The board's copy of the game; App keeps it current through its poll. */
  game: Game;
  /** App's cached summary for this game (refreshed with the board while the game is live). */
  detail?: GameDetailData;
  /** False until the first summary request for this game has come back. */
  detailLoaded: boolean;
  live: LiveState;
  /** The favorites' ids (up to 5). */
  favIds: string[];
  onClose: () => void;
}

const BOX_COLUMNS = ['MIN', 'PTS', 'REB', 'AST', 'FG', '3PT', 'FT', 'STL', 'BLK', 'TO', 'PF', '+/-'];
type PlayFilter = 'all' | 'scoring' | 'events';

const GameDetail: React.FC<Props> = ({ game, detail, detailLoaded, live, favIds, onClose }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [htStats, setHtStats] = useState(false);
  const [playFilter, setPlayFilter] = useState<PlayFilter>('all');
  const [periodPick, setPeriodPick] = useState<number | null>(null);
  const [boxSide, setBoxSide] = useState<'away' | 'home'>('away');

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [onClose]);

  // The halftime show is the default at halftime; leaving halftime resets the toggle.
  useEffect(() => { if (game.status !== GameStatus.HALFTIME) setHtStats(false); }, [game.status]);

  const { home, away } = game;
  const scheduled = game.status === GameStatus.SCHEDULED || game.status === GameStatus.OFF;
  const halftime = game.status === GameStatus.HALFTIME;
  const showStats = !halftime || htStats;
  const on = isLive(game);
  const where = [game.note, game.venue, game.city].filter(Boolean).join(' · ');
  const [awayColor] = teamColors(away.abbreviation, away.color);
  const [homeColor] = teamColors(home.abbreviation, home.color);

  const midText = scheduled ? formatTipTime(game.startTime)
    : halftime ? 'Half'
    : game.status === GameStatus.FINAL ? game.statusLabel
    : game.status === GameStatus.END_PERIOD ? `End ${periodLabel(game.period)}`
    : `${periodLabel(game.period)} · ${game.clock}`;

  const plays = detail?.plays ?? [];
  const currentPeriod = plays.length ? plays[plays.length - 1].period : game.period || 1;
  const period = periodPick && periodPick <= currentPeriod ? periodPick : currentPeriod;

  const bannerKind = live.notices.some(n => n.kind === 'bad') ? 'bad' : live.notices.some(n => n.kind === 'warn') ? 'warn' : 'info';
  const periods = Math.max(4, home.linescores.length, away.linescores.length);

  return (
    <div className="modal" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${away.shortName} at ${home.shortName}`}>
        <div className="sh-top">
          <StatusPill game={game} />
          {live.clutch && <span className="clutch" style={{ marginLeft: 0 }}>CLUTCH</span>}
          <span className="where">{where}</span>
          <button ref={closeRef} className="x" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="board">
          <BoardSide game={game} side="away" me={live.away} them={live.home} fav={favIds.includes(away.id)} />
          <div className="mid"><span className="clk">{midText}</span><span>{game.broadcasts.join(', ')}</span></div>
          <BoardSide game={game} side="home" me={live.home} them={live.away} fav={favIds.includes(home.id)} />
        </div>

        {live.notices.length > 0 && (
          <div className={`banner ${bannerKind}`}>{live.notices.map((n, i) => <NoticeTag key={i} n={n} />)}</div>
        )}

        {halftime && (htStats
          ? <button className="ht-back" onClick={() => setHtStats(false)}>◀ Back to the halftime show</button>
          : (
            <button className="ht-full" onClick={() => setHtStats(true)} aria-label="Halftime. Select for first-half stats">
              <HalftimeShow home={home} variant="full" />
              <span className="cap"><b>HALFTIME</b><span>{away.abbreviation} {away.score} – {home.score} {home.abbreviation}<br />Tap for first-half stats</span></span>
            </button>
          ))}

        {on && !halftime && (
          <div className="sec floor">
            <h4>On the floor</h4>
            <p>{game.status === GameStatus.END_PERIOD ? `End of ${periodLabel(game.period)}` : game.lastPlay || 'Waiting for the next play'}</p>
            {game.homeWinPct != null && (
              <WinBar awayLabel={away.abbreviation} homeLabel={home.abbreviation} awayColor={awayColor} homeColor={homeColor}
                homePct={game.homeWinPct} caption="Win probability (ESPN)" />
            )}
          </div>
        )}

        {scheduled && (
          <>
            <div className="sec">
              <h4>Matchup</h4>
              <div className="odds">
                <div><b>TIP-OFF</b>{formatTipTime(game.startTime)}</div>
                {detail?.odds?.details
                  ? <div><b>SPREAD · {detail.odds.provider.toUpperCase()}</b>{detail.odds.details}</div>
                  : <div><b>LINE</b>{detailLoaded ? 'Not posted' : '…'}</div>}
                {detail?.odds?.overUnder != null && <div><b>OVER/UNDER</b>{detail.odds.overUnder}</div>}
                <div><b>TV</b>{game.broadcasts.join(', ') || 'TBA'}</div>
              </div>
              {detail?.odds?.homeWinProbability != null && (() => {
                const hp = detail.odds!.homeWinProbability!;
                const fav = hp >= 50 ? home : away;
                return (
                  <div className="proj">
                    <div className="odds"><div><b>PROJECTED WINNER</b>{fav.location} {fav.nickname} · {Math.max(hp, 100 - hp)}%</div></div>
                    <WinBar awayLabel={away.abbreviation} homeLabel={home.abbreviation} awayColor={awayColor} homeColor={homeColor}
                      homePct={hp} caption="From the moneyline, vig removed" />
                  </div>
                );
              })()}
            </div>
            {detail && detail.injuries.length > 0 && (
              <div className="sec">
                <h4>Injury report</h4>
                <div className="inj">
                  {[away, home].map(t => {
                    const list = detail.injuries.filter(i => i.teamId === t.id);
                    return (
                      <div key={t.id}>
                        <h5><TeamLogo abbreviation={t.abbreviation} logo={t.logo} size="xs" />{t.shortName}</h5>
                        <ul>
                          {list.length ? list.map((i, k) => (
                            <li key={k}><span>{i.name}{i.detail && <small> {i.detail}</small>}</span><span className={/out/i.test(i.status) ? 'out' : ''}>{i.status}</span></li>
                          )) : <li><span>None listed</span></li>}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {!scheduled && (
          <div className="sec">
            <h4>Line score</h4>
            <div className="ls-wrap">
              <table className="ls">
                <thead><tr><th />{Array.from({ length: periods }, (_, i) => <th key={i}>{i < 4 ? i + 1 : periodLabel(i + 1)}</th>)}<th>T</th></tr></thead>
                <tbody>
                  {[away, home].map(t => (
                    <tr key={t.id}>
                      <td>{t.abbreviation}</td>
                      {Array.from({ length: periods }, (_, i) => <td key={i}>{t.linescores[i] ?? ''}</td>)}
                      <td>{t.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!scheduled && showStats && (
          <div className="sec">
            <h4>
              Play-by-play
              <span className="seg" role="group" aria-label="Filter">
                {([['all', 'All'], ['scoring', 'Scoring'], ['events', 'Stoppages & fouls']] as [PlayFilter, string][]).map(([k, l]) => (
                  <button key={k} aria-pressed={playFilter === k} onClick={() => setPlayFilter(k)}>{l}</button>
                ))}
              </span>
              <span className="seg" role="group" aria-label="Quarter">
                {Array.from({ length: currentPeriod }, (_, i) => (
                  <button key={i} aria-pressed={period === i + 1} onClick={() => setPeriodPick(i + 1)}>{periodLabel(i + 1)}</button>
                ))}
              </span>
            </h4>
            {!detailLoaded ? <p className="muted">Loading…</p>
              : !detail ? <p className="muted">Couldn't load the play-by-play from ESPN.{on ? ' It retries with the next refresh.' : ''}</p>
              : (() => {
                const rows = plays.filter(p => p.period === period).filter(p => {
                  if (playFilter === 'scoring') return p.scoring;
                  if (playFilter === 'events') return EVENT_KINDS.has(playKind(p));
                  return true;
                }).reverse();
                if (!rows.length) return <p className="muted">Nothing in this filter yet.</p>;
                return (
                  <ol className="plays">
                    {rows.map(p => {
                      const t = p.teamId === home.id ? home : p.teamId === away.id ? away : null;
                      return (
                        <li key={p.id} className={`${p.scoring ? 'sc' : ''}${EVENT_KINDS.has(playKind(p)) ? ' ev' : ''}`}>
                          <span className="ck">{p.clock}</span>
                          {t ? <TeamLogo abbreviation={t.abbreviation} logo={t.logo} size="sm" /> : <span />}
                          <span className="tx">{p.text}</span>
                          <span className="s">{p.scoring ? `${p.awayScore}–${p.homeScore}` : ''}</span>
                        </li>
                      );
                    })}
                  </ol>
                );
              })()}
          </div>
        )}

        {!scheduled && showStats && detail && detail.box.length > 0 && (() => {
          const tb = detail.box.find(b => b.teamId === game[boxSide].id) || detail.box[0];
          const ix = BOX_COLUMNS.map(c => tb.labels.indexOf(c));
          const row = (p: BoxPlayer) => p.dnp ? (
            <tr key={p.id || p.name}><td>{p.name}<small>{p.position}</small></td><td colSpan={BOX_COLUMNS.length} className="dnp">{p.reason || 'Did not play'}</td></tr>
          ) : (
            <tr key={p.id || p.name}>
              <td>{p.name}<small>{p.position}</small>{p.ejected && <span className="ej">EJ</span>}</td>
              {ix.map((i, c) => <td key={c} className={BOX_COLUMNS[c] === 'PTS' ? 'pts' : ''}>{i >= 0 ? p.stats[i] ?? '' : ''}</td>)}
            </tr>
          );
          return (
            <div className="sec">
              <h4>
                Box score
                <span className="seg" role="group" aria-label="Team">
                  {(['away', 'home'] as const).map(x => (
                    <button key={x} aria-pressed={boxSide === x} onClick={() => setBoxSide(x)}>{game[x].abbreviation}</button>
                  ))}
                </span>
              </h4>
              <div className="box-wrap">
                <table className="box">
                  <thead><tr><th>{game[boxSide].shortName}</th>{BOX_COLUMNS.map(c => <th key={c}>{c}</th>)}</tr></thead>
                  <tbody>
                    <tr className="sub"><td colSpan={BOX_COLUMNS.length + 1}>Starters</td></tr>
                    {tb.players.filter(p => p.starter).map(row)}
                    <tr className="sub"><td colSpan={BOX_COLUMNS.length + 1}>Bench</td></tr>
                    {tb.players.filter(p => !p.starter).map(row)}
                    {tb.totals.length > 0 && <tr className="tot"><td>Team</td>{ix.map((i, c) => <td key={c}>{i >= 0 ? tb.totals[i] ?? '' : ''}</td>)}</tr>}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()}

        {!scheduled && showStats && game.leaders.length > 0 && (
          <div className="sec">
            <h4>Leaders</h4>
            <div className="leaders">
              {game.leaders.map((l, i) => (
                <div key={i}><span>{l.category} · {l.teamId === home.id ? home.abbreviation : away.abbreviation}</span><b>{l.athlete}</b> · {l.value}</div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const BoardSide: React.FC<{ game: Game; side: 'home' | 'away'; me: SideLive | null; them: SideLive | null; fav: boolean }> = ({ game, side, me, them, fav }) => {
  const t = game[side], o = game[side === 'home' ? 'away' : 'home'];
  const flash = useScoreFlash(t.score);
  const lost = game.status === GameStatus.FINAL && t.score < o.score;
  const scheduled = game.status === GameStatus.SCHEDULED || game.status === GameStatus.OFF;
  return (
    <div className={`side${lost ? ' lost' : ''}`}>
      <TeamLogo abbreviation={t.abbreviation} logo={t.logo} size="lg" />
      <div className="bn">{t.location}{fav && <span className="fav" title="My Team"> ★</span>}</div>
      <div className="br">{t.nickname}{t.record && ` · ${t.record}`}</div>
      <div className={`bs${flash ? ' flash' : ''}`}>{scheduled ? '' : t.score}</div>
      <div className="meta">
        {me && isLive(game) && (
          <>
            <Pips left={me.timeoutsLeft} />
            {me.timeoutsLeft != null && <span>{me.timeoutsLeft} TO</span>}
            {me.fouls != null && <span>· {me.fouls} fouls</span>}
            {me.inPenalty ? <span>· in penalty</span> : me.foulsToGive != null && <span>· {me.foulsToGive} to give</span>}
            {them?.inPenalty && <span className="bonus">BONUS</span>}
          </>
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
