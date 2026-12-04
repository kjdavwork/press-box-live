import React, { useEffect, useRef } from 'react';
import { Team } from '../types';

// The seventh-inning stretch (approved in the mockup 2026-11-11): a ballpark
// at dusk in the home team's colors, a lit scoreboard with the team's logo,
// fans doing the wave and organ notes drifting up. `full` in the game
// detail, a 40px strip on the card. One still frame for reduced motion.
// Drawn from the page clock, so every copy on screen shows the same moment.

const imgCache = new Map<string, HTMLImageElement>();
const loadImg = (src: string) => {
  let im = imgCache.get(src);
  // No crossOrigin: the canvas is never read back, so a tainted canvas is fine.
  if (!im) { im = new Image(); im.src = src; imgCache.set(src, im); }
  return im;
};
const hex = (h: string) => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0);
const shade = (h: string, k: number) => `rgb(${hex(h).map(v => Math.round(v * (1 - k))).join(',')})`;
const SKIN = ['#f1c9a5', '#c68f62', '#8d5a3b', '#e0ac7e'];

const draw = (cv: HTMLCanvasElement, team: Team, full: boolean, t: number, still: boolean) => {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d');
  if (!c) return;
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  const p1 = team.color || '1a3366', p2 = team.alt || 'cccccc';
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#0b1430'); sky.addColorStop(1, shade(p1, .55));
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  if (full) {
    for (const lx of [W * .08, W * .92]) {
      c.fillStyle = 'rgba(255,244,200,.9)'; c.fillRect(lx - 14, 14, 28, 8);
      const glow = c.createRadialGradient(lx, 18, 2, lx, 18, 60);
      glow.addColorStop(0, 'rgba(255,240,190,.35)'); glow.addColorStop(1, 'rgba(255,240,190,0)');
      c.fillStyle = glow; c.fillRect(lx - 60, 0, 120, 80);
    }
    const bw = Math.min(360, W * .6), bx = (W - bw) / 2, by = 16, bh = 70;
    c.fillStyle = '#0a0f1a'; c.fillRect(bx, by, bw, bh);
    const per = (bw * 2 + bh * 2) / 40;
    for (let i = 0; i < 40; i++) {
      const s = i * per;
      const [x, y] = s < bw ? [bx + s, by] : s < bw + bh ? [bx + bw, by + s - bw] : s < bw * 2 + bh ? [bx + bw - (s - bw - bh), by + bh] : [bx, by + bh - (s - bw * 2 - bh)];
      c.fillStyle = (Math.floor(t * 6) + i) % 4 === 0 ? '#ffd966' : '#5a4a1a';
      c.beginPath(); c.arc(x, y, 2.2, 0, 7); c.fill();
    }
    const im = team.logo ? loadImg(team.logo) : null;
    if (im?.complete && im.naturalWidth) {
      c.save(); c.beginPath(); c.arc(bx + 38, by + bh / 2, 24, 0, 7); c.fillStyle = '#fff'; c.fill(); c.clip();
      c.drawImage(im, bx + 16, by + bh / 2 - 22, 44, 44); c.restore();
    }
    c.textBaseline = 'middle';
    c.fillStyle = '#ffd966'; c.font = '700 26px "Barlow Condensed", sans-serif'; c.fillText('7TH INNING STRETCH', bx + 72, by + bh / 2 - 8);
    c.fillStyle = '#cfd8ea'; c.font = '600 13px "Barlow", sans-serif'; c.fillText(`${team.short.toUpperCase()} FANS ON THEIR FEET`, bx + 72, by + bh / 2 + 16);
  } else {
    c.textBaseline = 'middle'; c.fillStyle = '#ffd966'; c.font = '700 15px "Barlow Condensed", sans-serif'; c.fillText('7TH-INNING STRETCH', 10, H / 2);
  }
  const rows = full ? 4 : 1, top = full ? H * .52 : 4, rowH = full ? (H - top) / rows : H - 4, startX = full ? 0 : 150;
  for (let r = 0; r < rows; r++) {
    const y0 = top + r * rowH + rowH * .85;
    c.fillStyle = r % 2 ? shade(p1, .35) : shade(p2, .45);
    c.fillRect(startX, top + r * rowH + rowH * .55, W - startX, rowH * .45);
    const step = full ? 18 : 13, s = full ? 1 : .7;
    for (let x = startX + 8 + (r % 2) * step / 2; x < W - 4; x += step) {
      const wave = still ? .6 : Math.max(0, Math.sin(t * 2.2 - x * .018 - r * .5));
      const rise = (wave * 9 + (still ? 0 : Math.sin(t * 5 + x) * .6)) * s;
      const shirt = (Math.floor(x / step) + r) % 3 ? `#${p1}` : `#${p2}`;
      c.fillStyle = shirt; c.fillRect(x - 5 * s, y0 - 14 * s - rise, 10 * s, 14 * s);
      c.fillStyle = SKIN[Math.floor(x * 7 + r) % 4];
      c.beginPath(); c.arc(x, y0 - 18 * s - rise, 4.5 * s, 0, 7); c.fill();
      if (wave > .5) {
        c.strokeStyle = shirt; c.lineWidth = 2.5 * s; c.beginPath();
        c.moveTo(x - 4 * s, y0 - 13 * s - rise); c.lineTo(x - 8 * s, y0 - 26 * s - rise);
        c.moveTo(x + 4 * s, y0 - 13 * s - rise); c.lineTo(x + 8 * s, y0 - 26 * s - rise); c.stroke();
      }
    }
  }
  const notes = full ? 9 : 4;
  for (let i = 0; i < notes; i++) {
    const ph = ((still ? .4 : t * .25) + i / notes) % 1;
    const nx = (full ? W * .1 : startX + 20) + (i * 97 % (full ? W * .8 : Math.max(1, W - startX - 40)));
    const ny = (full ? H * .55 : H) - ph * (full ? H * .45 : H);
    c.globalAlpha = 1 - ph; c.fillStyle = '#ffd966'; c.font = `${full ? 20 : 13}px serif`;
    c.fillText(i % 2 ? '♪' : '♫', nx + Math.sin(ph * 6 + i) * 6, ny); c.globalAlpha = 1;
  }
};

const Stretch: React.FC<{ team: Team; variant: 'full' | 'strip' }> = ({ team, variant }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    const loop = (ts: number) => { draw(cv, team, variant === 'full', ts / 1000, still); if (!still) raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    // Redraw a still frame once the logo arrives.
    const im = team.logo ? loadImg(team.logo) : null;
    const onLoad = () => { if (still) draw(cv, team, variant === 'full', 1.2, true); };
    im?.addEventListener('load', onLoad);
    return () => { cancelAnimationFrame(raf); im?.removeEventListener('load', onLoad); };
  }, [team, variant]);
  return <canvas ref={ref} className={variant === 'full' ? 'stretch-full' : 'stretch-strip'} role="img" aria-label="Seventh-inning stretch animation" />;
};

export default Stretch;
