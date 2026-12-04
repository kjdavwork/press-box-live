import React from 'react';
import { Athlete, Game, GameDetailData, Play, Team } from '../types';
import { PlayState, isHitKind, pitchKind } from '../utils/baseball';

/**
 * Team logo; the dark-mode version when the viewer's system is dark, except
 * `onDisc` (drawn on a white disc), which always uses the regular logo.
 */
export const Logo: React.FC<{ team: Team; className?: string; onDisc?: boolean }> = ({ team, className, onDisc }) => (
  team.logo ? (
    <picture className={className}>
      {team.logoDark && !onDisc && <source srcSet={team.logoDark} media="(prefers-color-scheme: dark)" />}
      <img src={team.logo} alt="" loading="lazy" />
    </picture>
  ) : <span className={`lx ${className || ''}`}>{team.abbreviation}</span>
);

export const Dots: React.FC<{ n: number; max: number; kind?: 'b' | 's' | 'o' }> = ({ n, max, kind }) => (
  <span className={`dots ${kind || ''}`}>{Array.from({ length: max }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>
);

/** Card-size diamond: filled bases are occupied. */
export const MiniDiamond: React.FC<{ on: [boolean, boolean, boolean] }> = ({ on }) => {
  const base = (x: number, y: number, filled: boolean) => (
    <rect x={x - 6} y={y - 6} width={12} height={12} transform={`rotate(45 ${x} ${y})`}
      fill={filled ? 'var(--clay)' : 'none'} stroke={filled ? 'var(--clay)' : 'var(--muted)'} strokeWidth={1.6} />
  );
  const names = ['first', 'second', 'third'].filter((_, i) => on[i]);
  return (
    <svg viewBox="0 0 46 38" role="img" aria-label={names.length ? `Runners on ${names.join(', ')}` : 'Bases empty'}>
      {base(23, 9, on[1])}{base(36, 22, on[0])}{base(10, 22, on[2])}
    </svg>
  );
};

const last = (a: Record<string, Athlete>, id: string) => a[id]?.last || a[id]?.short || '';

/** Detail-size field: runners' names by their bases, pitcher on the mound, batter at the plate. */
export const Field: React.FC<{ st: PlayState; athletes: Record<string, Athlete> }> = ({ st, athletes }) => {
  const base = (x: number, y: number, id: string, dy: number) => (
    <g>
      <rect x={x - 9} y={y - 9} width={18} height={18} transform={`rotate(45 ${x} ${y})`} fill={id ? 'var(--clay)' : 'var(--surface)'} stroke={id ? 'var(--clay)' : 'var(--muted)'} strokeWidth={2} />
      {id && <text x={x} y={y + dy} textAnchor="middle" className="fld-name">{last(athletes, id)}</text>}
    </g>
  );
  return (
    <svg viewBox="0 0 260 200" role="img" aria-label="Bases">
      <path d="M130 190 L20 80 A156 156 0 0 1 240 80 Z" fill="var(--grass)" opacity=".22" />
      <path d="M130 186 L70 126 L130 66 L190 126 Z" fill="var(--dirt)" opacity=".35" />
      <circle cx={130} cy={128} r={9} fill="var(--dirt)" opacity=".7" />
      {base(190, 126, st.runners[0], 28)}{base(130, 66, st.runners[1], -16)}{base(70, 126, st.runners[2], 28)}
      <path d="M122 182 L138 182 L138 188 L130 194 L122 188 Z" fill="var(--surface)" stroke="var(--muted)" strokeWidth={1.5} />
      {!st.mid && <>
        <text x={130} y={122} textAnchor="middle" className="fld-small">{last(athletes, st.pitcherId)}</text>
        <text x={152} y={196} className="fld-name">{last(athletes, st.batterId)}</text>
      </>}
    </svg>
  );
};

/**
 * Catcher's view of the at-bat's pitches. ESPN's pitch coordinates: called
 * strikes on 09/20/2026 fell within about x 86–149, y 148–196, so the zone
 * box (x 88–146, y 147–198) is approximate.
 */
export const StrikeZone: React.FC<{ pitches: Play[] }> = ({ pitches }) => {
  const X = (x: number) => (x - 40) * 1.1, Y = (y: number) => (y - 90) * 1.1;
  const zx = [88, 146], zy = [147, 198];
  return (
    <svg viewBox="0 0 172 190" role="img" aria-label="Pitch locations">
      <rect x={X(zx[0])} y={Y(zy[0])} width={(zx[1] - zx[0]) * 1.1} height={(zy[1] - zy[0]) * 1.1} fill="none" stroke="var(--muted)" strokeWidth={1.5} />
      {[1, 2].map(i => (
        <g key={i}>
          <line x1={X(zx[0] + (zx[1] - zx[0]) * i / 3)} y1={Y(zy[0])} x2={X(zx[0] + (zx[1] - zx[0]) * i / 3)} y2={Y(zy[1])} stroke="var(--line)" />
          <line x1={X(zx[0])} y1={Y(zy[0] + (zy[1] - zy[0]) * i / 3)} x2={X(zx[1])} y2={Y(zy[0] + (zy[1] - zy[0]) * i / 3)} stroke="var(--line)" />
        </g>
      ))}
      <path d={`M${X(104)} 178 L${X(130)} 178 L${X(130)} 183 L${X(117)} 188 L${X(104)} 183 Z`} fill="var(--surface-2)" stroke="var(--muted)" />
      {pitches.map((p, i) => p.px == null || p.py == null ? null : (
        <g key={p.id}>
          <circle cx={X(p.px)} cy={Y(p.py)} r={9} className={`k-${pitchKind(p.kind)}`} stroke="var(--surface)" strokeWidth={1.5} />
          <text x={X(p.px)} y={Y(p.py) + 4} textAnchor="middle" className="zone-n">{i + 1}</text>
        </g>
      ))}
    </svg>
  );
};

export const WinProbChart: React.FC<{ game: Game; detail: GameDetailData }> = ({ game, detail }) => {
  const P = detail.plays, W = 600, H = 150;
  const pts: [number, number][] = [];
  P.forEach((p, i) => { const w = detail.wp[p.id]; if (w != null) pts.push([i, w]); });
  if (pts.length < 2) return null;
  // While the game is on, leave room for the rest of it (about 300 entries a game).
  const span = Math.max(P.length - 1, game.status === 'FINAL' ? 1 : Math.round(P.length * 9 / Math.max(1, game.inning || 9)));
  const x = (i: number) => 30 + (i / Math.max(1, span)) * (W - 40), y = (w: number) => 10 + (1 - w) * (H - 30);
  const d = pts.map(([i, w], j) => `${j ? 'L' : 'M'}${x(i).toFixed(1)} ${y(w).toFixed(1)}`).join(' ');
  const ticks = P.map((p, i) => p.kind === 'start-inning' && p.half === 'T' ? [i, p.inning] : null).filter(Boolean) as [number, number][];
  const [li, lw] = pts[pts.length - 1];
  return (
    <div className="box chart">
      <h3>Win probability <small>{game.home.team.abbreviation} {Math.round(lw * 100)}% · {game.away.team.abbreviation} {Math.round((1 - lw) * 100)}%</small></h3>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Win probability over the game">
        <rect x={30} y={10} width={W - 40} height={(H - 30) / 2} fill={`#${game.home.team.color}`} opacity={.08} />
        <rect x={30} y={10 + (H - 30) / 2} width={W - 40} height={(H - 30) / 2} fill={`#${game.away.team.color}`} opacity={.08} />
        <line x1={30} x2={W - 10} y1={y(.5)} y2={y(.5)} stroke="var(--line)" strokeDasharray="3 3" />
        <text x={26} y={y(1) + 4} textAnchor="end">{game.home.team.abbreviation}</text>
        <text x={26} y={y(0) + 2} textAnchor="end">{game.away.team.abbreviation}</text>
        <text x={26} y={y(.5) + 3} textAnchor="end">50%</text>
        {ticks.map(([i, n]) => <g key={i}><line x1={x(i)} x2={x(i)} y1={10} y2={H - 20} stroke="var(--line)" /><text x={x(i) + 3} y={H - 6}>{n}</text></g>)}
        <path d={d} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" />
        <circle cx={x(li)} cy={y(lw)} r={4} fill="var(--clay)" />
      </svg>
    </div>
  );
};

/** Where balls were put in play. ESPN's hit coordinates put home plate near (125, 200). */
export const SprayChart: React.FC<{ game: Game; detail: GameDetailData }> = ({ game, detail }) => {
  const P = detail.plays;
  const marks = P.map((p, i) => ({ p, i })).filter(({ p }) => p.hx != null && p.hy != null && p.summary === 'P');
  if (!marks.length) return null;
  const resultText = (i: number) => { for (let j = i + 1; j < Math.min(i + 3, P.length); j++) if (P[j].kind === 'play-result') return P[j].text; return ''; };
  return (
    <div className="box chart">
      <h3>Balls in play <small>Filled: hits · Open: outs and errors</small></h3>
      <svg viewBox="0 0 250 215" role="img" aria-label="Where balls were hit">
        <path d="M125 205 L20 100 A150 150 0 0 1 230 100 Z" fill="var(--grass)" opacity=".18" stroke="var(--line)" />
        <path d="M125 205 L95 175 L125 145 L155 175 Z" fill="var(--dirt)" opacity=".3" />
        {marks.map(({ p, i }) => {
          const hit = isHitKind(p.kind), col = `#${(p.half === 'T' ? game.away : game.home).team.color}`;
          return <circle key={p.id} cx={p.hx!} cy={p.hy!} r={hit ? 5 : 4} fill={hit ? col : 'var(--surface)'} stroke={col} strokeWidth={2}><title>{resultText(i)}</title></circle>;
        })}
        {[game.away, game.home].map((s, i) => <g key={s.team.id}><circle cx={12 + i * 60} cy={208} r={4} fill={`#${s.team.color}`} /><text x={19 + i * 60} y={211}>{s.team.abbreviation}</text></g>)}
      </svg>
    </div>
  );
};

/** Line score from the scoreboard: runs by inning, then R H E. */
export const LineScore: React.FC<{ game: Game; current?: { inning: number; half: 'T' | 'B' } | null }> = ({ game, current }) => {
  const n = Math.max(9, game.away.innings.length, game.home.innings.length, current?.inning || 0);
  const final = game.status === 'FINAL';
  const row = (side: typeof game.away, half: 'T' | 'B') => (
    <tr>
      <td><Logo team={side.team} className="ls-logo" /><b>{side.team.abbreviation}</b></td>
      {Array.from({ length: n }, (_, i) => {
        const v = side.innings[i];
        const cur = current && current.inning === i + 1 && current.half === half;
        const x = final && half === 'B' && v == null && i === n - 1 && game.home.score! > game.away.score!;
        return <td key={i} className={cur ? 'cur' : undefined}>{v ?? (x ? 'X' : '')}</td>;
      })}
      <td className="tot">{side.score ?? ''}</td><td className="tot">{side.hits ?? ''}</td><td className="tot">{side.errors ?? ''}</td>
    </tr>
  );
  return (
    <div className="box">
      <h3>Line score</h3>
      <div className="ls-wrap">
        <table className="ls">
          <thead><tr><th />{Array.from({ length: n }, (_, i) => <th key={i}>{i + 1}</th>)}<th className="tot">R</th><th className="tot">H</th><th className="tot">E</th></tr></thead>
          <tbody>{row(game.away, 'T')}{row(game.home, 'B')}</tbody>
        </table>
      </div>
    </div>
  );
};
