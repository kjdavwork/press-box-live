import React, { useEffect, useRef, useState } from 'react';
import { Game, GameDetailData, GameStatus, LiveState, Notice, SideLive } from '../types';
import { periodName } from '../services/espnService';
import { isLive } from '../utils/games';
import StatusPill from './StatusPill';
import TeamLogo from './TeamLogo';
import HalftimeShow from './HalftimeShow';

interface Props {
  game: Game;
  detail?: GameDetailData;
  live: LiveState;
  /** The favorites' ids (up to 5). */
  favIds: string[];
  onClick: () => void;
}

export const Pips: React.FC<{ left: number | null; max?: number }> = ({ left, max = 7 }) =>
  left == null ? null : (
    <span className="pips" title={`${left} timeout${left === 1 ? '' : 's'} left`} aria-label={`${left} timeouts left`}>
      {Array.from({ length: max }, (_, i) => <i key={i} className={i < left ? undefined : 'u'} />)}
    </span>
  );

export const NoticeTag: React.FC<{ n: Notice }> = ({ n }) => (
  <span className={`ntc ${n.kind}`}><span className="k">{n.label}</span><span className="t">{n.text}</span></span>
);

/** Flash a score when it changes on a refresh (NHL backlog idea, built here). Not on first render. */
export const useScoreFlash = (score: number): boolean => {
  const prev = useRef(score);
  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (prev.current === score) return;
    prev.current = score;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 1100);
    return () => clearTimeout(t);
  }, [score]);
  return flash;
};

const TeamRow: React.FC<{ game: Game; side: 'home' | 'away'; me: SideLive | null; them: SideLive | null; fav: boolean }> = ({ game, side, me, them, fav }) => {
  const t = game[side], o = game[side === 'home' ? 'away' : 'home'];
  const flash = useScoreFlash(t.score);
  const lost = game.status === GameStatus.FINAL && t.score < o.score;
  const live = isLive(game);
  return (
    <div className={`team${lost ? ' lost' : ''}`}>
      <TeamLogo abbreviation={t.abbreviation} logo={t.logo} />
      <div className="t-name">
        <div className="nm"><span>{t.shortName}</span>{fav && <span className="fav" title="My Team">★</span>}</div>
        <div className="rec"><span>{t.record}</span>{live && me && <Pips left={me.timeoutsLeft} />}</div>
      </div>
      <span>{live && them?.inPenalty && <span className="bonus" title={`${t.nickname} shoot free throws on every foul`}>BONUS</span>}</span>
      <div className={`score${flash ? ' flash' : ''}`}>{game.status === GameStatus.SCHEDULED ? '' : t.score}</div>
    </div>
  );
};

const GameCard: React.FC<Props> = ({ game, detail, live, favIds, onClick }) => {
  const isOn = isLive(game);
  let foot: React.ReactNode;
  if (game.status === GameStatus.HALFTIME) {
    foot = <div className="c-foot ht"><span className="ht-strip"><HalftimeShow home={game.home} variant="compact" /><span>Halftime</span></span></div>;
  } else if (isOn) {
    foot = (
      <div className="c-foot">
        {live.notices.length ? <NoticeTag n={live.notices[0]} />
          : game.status === GameStatus.END_PERIOD ? <span className="lead">End of the {periodName(game.period)}</span>
          : <span className="lead">{game.lastPlay}</span>}
      </div>
    );
  } else if (game.status === GameStatus.SCHEDULED) {
    // Blank until this game's summary has loaded; then the line, or say there isn't one.
    const o = detail?.odds;
    foot = <div className="c-foot"><span className="lead">{o?.details ? <><b>{o.details}</b>{o.overUnder != null && ` · O/U ${o.overUnder}`}</> : detail ? 'No line posted' : ''}</span></div>;
  } else {
    const pts = game.leaders.filter(l => l.category === 'PTS').sort((a, b) => Number(b.value) - Number(a.value))[0];
    foot = <div className="c-foot">{pts && <span className="lead">PTS · <b>{pts.athlete}</b> {pts.value}</span>}</div>;
  }
  return (
    <button className={`card${isOn ? ' is-live' : ''}`} onClick={onClick} aria-label={`${game.away.shortName} at ${game.home.shortName}`}>
      <div className="c-top">
        <StatusPill game={game} />
        <span className="tv">{game.broadcasts.join(', ')}</span>
        {live.clutch ? <span className="clutch" title="4th quarter or OT, 5:00 or less, within 5 points">CLUTCH</span>
          : game.note ? <span className="tag">{game.note}</span> : null}
      </div>
      <TeamRow game={game} side="away" me={live.away} them={live.home} fav={favIds.includes(game.away.id)} />
      <TeamRow game={game} side="home" me={live.home} them={live.away} fav={favIds.includes(game.home.id)} />
      {foot}
    </button>
  );
};

export default GameCard;
