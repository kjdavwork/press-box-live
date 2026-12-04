import React from 'react';
import { Game, GameDetailData, GameStatus, Side } from '../types';
import { inStretch, inningLabel, isLive, playState } from '../utils/baseball';
import { formatTime, formatTimeZone } from '../utils/date';
import { Dots, Logo, MiniDiamond } from './Charts';
import Stretch from './Stretch';

/**
 * One game on the board. Live cards read the scoreboard's `situation` for
 * the count, outs and runners; if ESPN leaves it out, and the game's
 * play-by-play is loaded (its detail is open), they use that instead.
 */
const GameCard: React.FC<{ game: Game; detail?: GameDetailData; mine: boolean; now: number; onOpen: () => void }> = ({ game: g, detail, mine, now, onOpen }) => {
  const live = isLive(g);
  const post = g.status === GameStatus.FINAL;
  const pre = g.status === GameStatus.SCHEDULED || g.status === GameStatus.DELAYED;
  const late = g.status === GameStatus.SCHEDULED && now > Date.parse(g.startTime) + 5 * 60_000;
  const ps = live && detail ? playState(detail.plays) : null;
  const stretch = inStretch(g) || !!ps?.stretch;

  const pill = stretch ? <span className="pill stretch">7th-inning stretch</span>
    : live ? <span className="pill live">{ps ? ps.label : inningLabel(g)}</span>
    : post ? <span className="pill final">{g.inning > 9 ? `Final/${g.inning}` : 'Final'}</span>
    : g.status === GameStatus.DELAYED || late ? <span className="pill delay">Delayed · was {formatTime(g.startTime)}</span>
    : g.status === GameStatus.POSTPONED ? <span className="pill">Postponed</span>
    : g.status === GameStatus.SUSPENDED ? <span className="pill">Suspended</span>
    : g.status === GameStatus.CANCELED ? <span className="pill">Canceled</span>
    : <span className="pill">{formatTimeZone(g.startTime)}</span>;

  const row = (s: Side, lose: boolean) => (
    <div className={`tm${lose ? ' lose' : ''}`}>
      <Logo team={s.team} />
      <span className="nm"><b>{s.team.abbreviation}</b><small>{s.record}</small></span>
      <span className="r">{pre ? '' : s.score ?? ''}</span>
    </div>
  );

  let side: React.ReactNode = null, foot: React.ReactNode = null;
  if (live && !stretch) {
    const sit = g.situation;
    const between = ps ? !!ps.mid : g.half === 'mid' || g.half === 'end';
    const on: [boolean, boolean, boolean] = ps ? [!!ps.runners[0], !!ps.runners[1], !!ps.runners[2]] : [!!sit?.onFirst, !!sit?.onSecond, !!sit?.onThird];
    const balls = ps ? ps.balls : sit?.balls ?? 0, strikes = ps ? ps.strikes : sit?.strikes ?? 0, outs = ps ? ps.outs : sit?.outs ?? 0;
    if (sit || ps) side = (
      <div className="mini">
        <MiniDiamond on={between ? [false, false, false] : on} />
        <span className="cnt">{between ? '' : `${balls}-${strikes}`}</span>
        <Dots n={between ? 0 : outs} max={3} />
      </div>
    );
    const pitcher = ps ? detail!.athletes[ps.pitcherId]?.last : sit?.pitcher;
    const batter = ps ? detail!.athletes[ps.batterId]?.last : sit?.batter;
    const pc = ps ? ps.pitchCount[ps.pitcherId] : undefined;
    const lastPlay = ps ? ps.lastResult?.text : sit?.lastPlay;
    foot = (
      <div className="card-foot">
        {!between && (pitcher || batter) && <span>P: <b>{pitcher}</b>{pc ? ` (${pc})` : ''} · AB: <b>{batter}</b></span>}
        {lastPlay && <span className="last">{lastPlay}</span>}
      </div>
    );
  } else if (stretch) {
    foot = <Stretch team={g.home.team} variant="strip" />;
  } else if (post) {
    const d = g.decisions;
    foot = (
      <div className="card-foot">
        {(d.win || d.loss) && <span>W: <b>{d.win?.short}</b> · L: <b>{d.loss?.short}</b>{d.save && <> · S: <b>{d.save.short}</b></>}</span>}
        <span className="lsmini">R {g.away.score}-{g.home.score} · H {g.away.hits ?? '–'}-{g.home.hits ?? '–'} · E {g.away.errors ?? '–'}-{g.home.errors ?? '–'}</span>
      </div>
    );
  } else if (pre) {
    const pp = (s: Side) => s.probable ? <>{s.probable.short} <span className="muted num">({s.probable.record || '–'}, {s.probable.era || '–'})</span></> : 'TBD';
    foot = <div className="card-foot"><span>{g.away.team.abbreviation}: {pp(g.away)}</span><span>{g.home.team.abbreviation}: {pp(g.home)}</span></div>;
  }

  return (
    <button type="button" className={`card${live ? ' is-live' : ''}${mine ? ' mine' : ''}`} onClick={onOpen}>
      <div className="card-top">{pill}<span className="tv">{g.note || g.tv.slice(0, 2).join(' · ')}</span></div>
      <div className="card-body">
        <div className="rows">{row(g.away, post && (g.away.score ?? 0) < (g.home.score ?? 0))}{row(g.home, post && (g.home.score ?? 0) < (g.away.score ?? 0))}</div>
        {side}
      </div>
      {foot}
    </button>
  );
};

export default GameCard;
