import React, { useEffect, useRef, useState } from 'react';
import { Player, PlayerState, Tournament } from '../types';
import { fmtToPar, holeKind, HoleKind, isOut, ordinal, parMap, toParClass } from '../utils/golf';
import { formatTimeZone } from '../utils/date';

interface Props {
  player: Player;
  tournament: Tournament;
  /** A birdie or eagle just seen on this card: its ring draws itself. */
  draw?: { round: number; hole: number };
  onClose: () => void;
}

const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

const Shot: React.FC<{ p: Player }> = ({ p }) => {
  const [failed, setFailed] = useState(false);
  if (!p.headshot || failed) {
    const initials = p.name.split(' ').map(w => w[0]).join('').slice(0, 2);
    return <span className="initials" aria-hidden="true">{initials}</span>;
  }
  return <img className="shot" src={p.headshot} alt="" onError={() => setFailed(true)} />;
};

const statusLine = (p: Player, t: Tournament): string => {
  if (p.state === PlayerState.CUT) return `Missed the cut at ${fmtToPar(p.toPar)}`;
  if (p.state === PlayerState.WITHDRAWN) return 'Withdrew';
  if (p.state === PlayerState.DISQUALIFIED) return 'Disqualified';
  if (t.state === 'post') return `Finished ${p.position}${p.earnings ? ' · ' + money.format(p.earnings) : ''}`;
  if (p.playoff) return 'In the playoff';
  if (p.state === PlayerState.NOT_STARTED) return p.teeTime ? `Tees off ${formatTimeZone(p.teeTime)}${p.startHole === 10 ? ' on the 10th' : ''}` : 'Not started';
  if (p.state === PlayerState.FINISHED) return `Round ${t.round} done: ${fmtToPar(p.today)}`;
  return `Thru ${p.thru} · ${fmtToPar(p.today)} today`;
};

const Scorecard: React.FC<Props> = ({ player: p, tournament: t, draw, onClose }) => {
  const par = parMap(t.course);
  const yards: Record<number, number> = {};
  (t.course?.holes || []).forEach(h => { yards[h.n] = h.yards; });
  const started = p.rounds.filter(r => r.holes.length || r.n <= t.round);
  const [tab, setTab] = useState<number | 'po'>(() => (started[started.length - 1] || p.rounds[0])?.n ?? 1);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus(); }, [p.id]);

  const round = typeof tab === 'number' ? p.rounds.find(r => r.n === tab) : undefined;
  const byHole: Record<number, number> = {};
  round?.holes.forEach(h => { byHole[h.hole] = h.strokes; });
  const kinds: Record<HoleKind, number> = { eagle: 0, birdie: 0, par: 0, bogey: 0, double: 0 };
  round?.holes.forEach(h => { kinds[holeKind(h.strokes - (par[h.hole] ?? h.strokes))]++; });

  const nine = (from: number, label: string) => {
    const ns = Array.from({ length: 9 }, (_, i) => from + i);
    const played = ns.filter(n => byHole[n] != null);
    const strokes = played.reduce((s, n) => s + byHole[n], 0);
    return (
      <div className="card-wrap">
        <table className="card">
          <thead><tr><th>Hole</th>{ns.map(n => <th key={n}>{n}</th>)}<th className="sum">{label}</th></tr></thead>
          <tbody>
            <tr className="yds"><td>Yds</td>{ns.map(n => <td key={n}>{yards[n] || ''}</td>)}<td className="sum">{ns.reduce((s, n) => s + (yards[n] || 0), 0).toLocaleString('en-US') || ''}</td></tr>
            <tr><td>Par</td>{ns.map(n => <td key={n}>{par[n] ?? ''}</td>)}<td className="sum">{ns.reduce((s, n) => s + (par[n] || 0), 0)}</td></tr>
            <tr><td>Score</td>
              {ns.map(n => {
                if (byHole[n] == null) return <td key={n}><span className="sc todo">·</span></td>;
                const kind = holeKind(byHole[n] - (par[n] ?? byHole[n]));
                const drawing = draw && round?.n === draw.round && draw.hole === n && (kind === 'birdie' || kind === 'eagle');
                return <td key={n}><span className={`sc ${kind}${drawing ? ' draw' : ''}`}>
                  {drawing && <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /></svg>}{byHole[n]}</span></td>;
              })}
              <td className="sum">{played.length === 9 ? strokes : played.length ? `${strokes}…` : ''}</td>
            </tr>
          </tbody>
        </table>
      </div>
    );
  };

  const finishedRounds = p.rounds.filter(r => r.holes.length === 18 && r.position);
  return (
    <div className="scrim" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
        <div className="sheet-h">
          <Shot p={p} />
          <div style={{ minWidth: 0 }}>
            <h3 id="sheet-title">{p.name}{p.amateur && <span className="am"> (a)</span>}</h3>
            <p>{[p.country, statusLine(p, t)].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="big"><b className={toParClass(p.toPar)}>{fmtToPar(p.toPar)}</b><span>{p.position}</span></div>
          <button type="button" className="x" ref={closeRef} onClick={onClose} aria-label="Close scorecard">×</button>
        </div>
        <div className="sheet-b">
          <div className="rtabs" role="group" aria-label="Round">
            {p.rounds.map(r => (
              <button type="button" key={r.n} aria-pressed={tab === r.n} disabled={!r.holes.length && r.n > t.round}
                onClick={() => setTab(r.n)}>R{r.n}</button>
            ))}
            {p.playoffHoles.length > 0 && <button type="button" aria-pressed={tab === 'po'} onClick={() => setTab('po')}>Playoff</button>}
          </div>
          {tab === 'po' ? (
            <div className="sheet-sec">
              <h4>Playoff holes</h4>
              <div className="path">
                {p.playoffHoles.map((h, i) => (
                  <span key={i}>Hole {i + 1} · {ordinal(h.hole)} (par {par[h.hole]}): <span className={`sc ${holeKind(h.strokes - (par[h.hole] ?? h.strokes))}`}>{h.strokes}</span></span>
                ))}
              </div>
            </div>
          ) : round ? (
            <>
              <div className="sheet-sec">
                <h4>Round {round.n}{round.teeTime ? ` · tee time ${formatTimeZone(round.teeTime)}` : ''}{round.startHole === 10 ? ' · started on the 10th' : ''}</h4>
                {nine(1, 'Out')}
                <div style={{ height: 10 }} />
                {nine(10, 'In')}
              </div>
              <div className="rstats">
                {([['eagle', 'Eagles'], ['birdie', 'Birdies'], ['par', 'Pars'], ['bogey', 'Bogeys'], ['double', 'Double+']] as [HoleKind, string][])
                  .map(([k, l]) => <span key={k}>{l} <b>{kinds[k]}</b></span>)}
              </div>
              <div className="legend">
                <span className="sc eagle">3</span>eagle or better <span className="sc birdie">3</span>birdie
                <span className="sc bogey">5</span>bogey <span className="sc double">6</span>double or worse
              </div>
            </>
          ) : (
            <p className="panel-note" style={{ padding: 0 }}>{isOut(p) ? 'No more rounds this week.' : 'This round hasn’t started.'}</p>
          )}
          {finishedRounds.length > 0 && (
            <div className="sheet-sec">
              <h4>Position after each round</h4>
              <div className="path">
                {finishedRounds.map((r, i) => (
                  <React.Fragment key={r.n}>{i > 0 && <span>→</span>}<span>After R{r.n}: <b>{ordinal(r.position as number)}</b></span></React.Fragment>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Scorecard;
