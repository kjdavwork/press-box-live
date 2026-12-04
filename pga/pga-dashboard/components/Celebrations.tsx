import React, { useEffect, useRef, useState } from 'react';
import { Celebration, Player, Tournament } from '../types';
import { fmtToPar, ordinal, parMap, toParClass } from '../utils/golf';

// Celebrations for scores seen between two refreshes (approved 2026-11-10
// from the mockup):
//   - ace / albatross: AceCard, a card over the board (anyone in the field)
//   - eagle: EagleBanner, slides down from the top (anyone in the field)
//   - birdie by one of My Players: the row flashes (Leaderboard) and the
//     circle draws itself on the open scorecard (Scorecard)
// Every celebration also counts the row's score down (CountTo).

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The row's total to par, counted one stroke at a time from `from` to `to`. */
export const CountTo: React.FC<{ from: number; to: number }> = ({ from, to }) => {
  const [v, setV] = useState(() => (reduced() ? to : from));
  useEffect(() => {
    if (v === to) return;
    const t = setTimeout(() => setV(x => x + (to < x ? -1 : 1)), 260);
    return () => clearTimeout(t);
  }, [v, to]);
  return <span key={v} className="tick">{fmtToPar(v)}</span>;
};

const Headshot: React.FC<{ p: Player }> = ({ p }) => {
  const [failed, setFailed] = useState(false);
  if (!p.headshot || failed) return <span className="hs hs-x" aria-hidden="true">{p.name.split(' ').map(w => w[0]).join('').slice(0, 2)}</span>;
  return <img className="hs" src={p.headshot} alt="" onError={() => setFailed(true)} />;
};

const BANNER_MS = 5200;

/** Eagles from one refresh share one banner. */
export const EagleBanner: React.FC<{ items: Celebration[]; tournament: Tournament; onShow: (id: string) => void; onDone: () => void }> =
  ({ items, tournament: t, onShow, onDone }) => {
    const [shown, setShown] = useState(false);
    useEffect(() => {
      // A beat after mounting, so the slide-in transition runs.
      const a = setTimeout(() => setShown(true), 30);
      const h = setTimeout(() => setShown(false), BANNER_MS);
      const d = setTimeout(onDone, BANNER_MS + 400);
      return () => { clearTimeout(a); clearTimeout(h); clearTimeout(d); };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [items]);
    const par = parMap(t.course);
    const rows = items.map(c => ({ c, p: t.players.find(p => p.id === c.playerId) })).filter(x => x.p) as { c: Celebration; p: Player }[];
    if (!rows.length) return null;
    const MAX = 3;
    return (
      <div className={`banner${shown ? ' show' : ''}`} role="status" aria-live="polite">
        <svg className="cupsvg" viewBox="0 0 52 52" aria-hidden="true">
          <circle cx="26" cy="26" r="25" fill="#2f7d47" />
          <path d="M0 30 Q26 22 52 30 L52 52 L0 52Z" fill="#3a9157" opacity=".6" />
          <ellipse cx="30" cy="34" rx="7" ry="3" fill="#10190f" />
          <line x1="30" y1="34" x2="30" y2="10" stroke="#f4f4f4" strokeWidth="1.5" />
          <path className="flag" d="M30 10 L42 13.5 L30 17Z" fill="#f2c230" />
          <g className="ballg"><circle cx="30" cy="32" r="3.2" fill="#fff" stroke="#c9d1cc" strokeWidth=".6" /></g>
        </svg>
        <div className="t">
          <div className="kicker">{rows.length > 1 ? `${rows.length} EAGLES` : 'EAGLE'}</div>
          {rows.slice(0, MAX).map(({ c, p }) => (
            <div className="line" key={c.id}>
              <b>{p.name}</b> · {ordinal(c.hole)}, par {par[c.hole] ?? '?'} · <span className={toParClass(c.to)}>{fmtToPar(c.to)}</span>{c.toPos ? ` · ${c.toPos}` : ''}
            </div>
          ))}
          {rows.length > MAX && <div className="line">and {rows.length - MAX} more in the Live feed</div>}
        </div>
        <button type="button" onClick={() => { setShown(false); onShow(rows[0].p.id); }}>Show</button>
      </div>
    );
  };

const ACE_MS = 6500;
const TAU = Math.PI * 2;
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/** The green: the ball rolls in from the left, drops, the flag shakes, gold confetti bursts from the cup. */
const drawGreen = (c: HTMLCanvasElement, hole: number, ms: number) => {
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (!W || !H) return;
  if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const x = c.getContext('2d');
  if (!x) return;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const g = x.createRadialGradient(W * .62, H * .6, H * .1, W * .55, H * .55, W * .8);
  g.addColorStop(0, '#46a463'); g.addColorStop(.7, '#2f8149'); g.addColorStop(1, '#1f5e34');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.save(); x.globalAlpha = .07; x.fillStyle = '#ffffff';
  for (let i = -H; i < W; i += 44) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + H * .5, 0); x.lineTo(i + H * .5 + 22, 0); x.lineTo(i + 22, H); x.fill(); }
  x.restore();

  const cx = W * .66, cy = H * .64, cr = W * .042;
  const roll = 1700, u = Math.min(1, ms / roll), e = 1 - Math.pow(1 - u, 2.4);
  const path = (k: number): [number, number] => [lerp(-W * .06, cx, k), lerp(H * .9, cy - cr * .1, k) - Math.sin(k * Math.PI) * H * .07];
  const [bx, by] = path(e), br = W * .018;
  x.fillStyle = '#0f1a12'; x.beginPath(); x.ellipse(cx, cy, cr, cr * .42, 0, 0, TAU); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5; x.beginPath(); x.ellipse(cx, cy, cr, cr * .42, 0, Math.PI * .05, Math.PI * .95); x.stroke();

  const drop = Math.max(0, ms - roll), dk = Math.min(1, drop / 220);
  if (dk < 1) {
    const r = br * (1 - dk * .7), yy = by + dk * cr * .35;
    if (ms < roll) {
      const [tx, ty] = path(Math.max(0, e - .12));
      x.strokeStyle = 'rgba(255,255,255,.18)'; x.lineWidth = br * .7; x.lineCap = 'round';
      x.beginPath(); x.moveTo(tx, ty); x.lineTo(bx, by); x.stroke();
    }
    x.fillStyle = 'rgba(0,0,0,.25)'; x.beginPath(); x.ellipse(bx + r * .3, yy + r * .8, r, r * .35, 0, 0, TAU); x.fill();
    const bg = x.createRadialGradient(bx - r * .35, yy - r * .35, r * .1, bx, yy, r);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(1, '#cfd6d1');
    x.globalAlpha = 1 - dk * .6; x.fillStyle = bg; x.beginPath(); x.arc(bx, yy, r, 0, TAU); x.fill(); x.globalAlpha = 1;
  }

  const top = H * .1, shake = drop > 0 ? Math.sin(drop / 45) * Math.exp(-drop / 700) * 5 : 0, wv = Math.sin(ms / 220) * 3;
  x.strokeStyle = '#f5f5f0'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + shake * .4, top); x.stroke();
  x.fillStyle = '#f2c230'; x.beginPath(); x.moveTo(cx + shake * .4, top);
  x.quadraticCurveTo(cx + W * .07, top + 6 + wv, cx + W * .13 + shake, top + 10 + wv * 1.5);
  x.quadraticCurveTo(cx + W * .07, top + 18 + wv, cx + shake * .4, top + H * .13); x.closePath(); x.fill();
  x.fillStyle = '#1c5a3d'; x.font = `700 ${H * .075}px "Zilla Slab", Georgia, serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(ordinal(hole).toUpperCase(), cx + W * .055 + shake * .5, top + H * .065 + wv * .5);

  if (drop > 120) {
    const t = drop - 120, rnd = rng(5), cols = ['#f2c230', '#e8b84a', '#ffffff', '#fff3c4', '#8f6400'], tau = 380;
    const fade = 1 - Math.min(1, Math.max(0, (t - 3200) / 1200)), dec = 1 - Math.exp(-t / tau);
    for (let i = 0; i < 120; i++) {
      const vx = (rnd() - .5) * H * .006, vy = -(rnd() * .9 + .5) * H * .005, vt = H * .00012 * (.6 + rnd()), sz = 3 + rnd() * 4;
      const px = cx + vx * tau * dec + Math.sin(t / 200 + i) * H * .03, py = cy + vt * t + (vy - vt) * tau * dec;
      if (py > H + 10) continue;
      x.save(); x.globalAlpha = fade; x.fillStyle = cols[i % cols.length]; x.translate(px, py); x.rotate(i + t / 150); x.scale(Math.cos(t / 120 + i), 1);
      x.fillRect(-sz / 2, -sz * .3, sz, sz * .6); x.restore();
    }
  }
};

/** Hole-in-one or albatross: a card over the board; closes by itself or on a tap. */
export const AceCard: React.FC<{ c: Celebration; tournament: Tournament; onClose: () => void }> = ({ c, tournament: t, onClose }) => {
  const [shown, setShown] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const p = t.players.find(x => x.id === c.playerId);
  const hole = t.course?.holes.find(h => h.n === c.hole);
  const ace = c.kind === 'ace';

  useEffect(() => {
    const still = reduced();
    const a = setTimeout(() => setShown(true), 30);
    card.current?.focus({ preventScroll: true });
    const t0 = performance.now();
    let raf = 0;
    const loop = (ts: number) => {
      if (cv.current) drawGreen(cv.current, c.hole, still ? 4000 : ts - t0);
      if (!still && ts - t0 < ACE_MS) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    const font = document.fonts?.ready.then(() => { if (still && cv.current) drawGreen(cv.current, c.hole, 4000); });
    const close = setTimeout(onClose, ACE_MS);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { clearTimeout(a); cancelAnimationFrame(raf); clearTimeout(close); document.removeEventListener('keydown', onKey); void font; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.id]);

  if (!p) return null;
  const r = p.rounds.find(x => x.n === c.round);
  const lastHole = r && r.holes.length === 18 && r.holes[17].hole === c.hole;
  return (
    <div className={`ace-ov${shown ? ' show' : ''}`} onClick={onClose}>
      <div className="ace-card" ref={card} role="dialog" aria-modal="true" aria-labelledby="ace-h" tabIndex={-1}>
        <canvas ref={cv} aria-hidden="true" />
        <div className="ace-body">
          <h3 id="ace-h">{ace ? 'HOLE-IN-ONE' : 'ALBATROSS'}</h3>
          <div className="who">
            <Headshot p={p} />
            <div>
              <b>{p.flag && <img src={p.flag} alt="" />}{p.name}</b>
              <span>Round {c.round}{lastHole && r?.strokes ? ` · the last hole, for a ${r.strokes}` : ''}</span>
            </div>
          </div>
          <div className="ace-facts">
            <div><small>Hole</small><strong>{ordinal(c.hole)}</strong></div>
            {hole && <div><small>Par</small><strong>{hole.par}</strong></div>}
            {hole?.yards ? <div><small>Yards</small><strong>{hole.yards}</strong></div> : null}
            <div><small>To par</small><strong className={toParClass(c.to)}>{fmtToPar(c.to)}</strong></div>
            {c.toPos && <div><small>Position</small><strong>{c.toPos}</strong>{c.fromPos && c.fromPos !== c.toPos && <span>was {c.fromPos}</span>}</div>}
          </div>
          <div className="ace-bar"><i /></div>
          <p className="ace-hint">Tap anywhere to close</p>
        </div>
      </div>
    </div>
  );
};
