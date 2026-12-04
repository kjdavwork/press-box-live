import React, { useEffect, useRef } from 'react';
import { Team } from '../types';
import { teamColors } from '../utils/teamPalette';

// The halftime show, the basketball cousin of the NHL app's Zamboni. Replaces
// V1's dust-mop crew (approved 2026-11-10 from the "Halftime acts" mockup).
// Two acts alternate, in a
// side view of the arena dressed in the home team's colors:
//   1. Mascot trampoline dunk, three loops: front flip, 360 spin, windmill.
//   2. Half-court shot contest, three attempts: swish, off the front rim, airball.
// The home logo is painted at center court, is the mascot's head, is on the
// fan's shirt and on the scoreboard banner. The 38px card strip plays a simpler
// version with the logo beside the HALFTIME label. Each frame is a pure function
// of the page clock, so a card strip and the detail view stay in step.
// Static frame (the mascot at the rim) for prefers-reduced-motion.

interface Props {
  home: Team;
  variant: 'full' | 'compact';
}

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
/** The home team as the show draws it. */
interface Look { abbr: string; name: string; pc: string; sc: string; img: HTMLImageElement | null }
/** One person on the floor: pose plus clothing colors. Faces right. */
interface Fig {
  x: number; y: number; h: number; br: number; mascot: boolean; shirt: string; trim: string;
  crouch?: number; rot?: number; sx?: number; run?: number; legs?: 'tuck' | 'dangle';
  arms?: 'up' | 'shoot' | 'chest' | 'head' | 'dribble' | 'run' | 'windmill' | 'default';
  wind?: number; ball?: 'up' | 'chest' | 'hand'; spin?: number; chestLogo?: boolean;
}
type G = ReturnType<typeof geom>;

// Loaded logos, shared across mounts so reopening a game doesn't flash.
const logoCache = new Map<string, HTMLImageElement | null>();
const loadLogo = (url: string): HTMLImageElement | null => {
  if (!url) return null;
  if (logoCache.has(url)) return logoCache.get(url) ?? null;
  logoCache.set(url, null);
  const im = new Image();
  im.onload = () => logoCache.set(url, im);
  im.src = url;
  return null;
};

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a), 0, 1);
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const easeIO = (u: number) => u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
const easeIn = (u: number) => u * u;
const qb = (a: number, b: number, c: number, e: number) => (1 - e) * (1 - e) * a + 2 * (1 - e) * e * b + e * e * c;
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

/* ---------- drawing helpers ---------- */
function rr(x: Ctx, X: number, Y: number, w: number, h: number, r: number) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); }

function medallion(x: Ctx, t: Look, cx: number, cy: number, r: number) {
  x.save();
  x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fillStyle = t.pc; x.fill();
  x.lineWidth = Math.max(1, r * 0.08); x.strokeStyle = t.sc; x.stroke();
  x.beginPath(); x.arc(cx, cy, r * 0.84, 0, TAU); x.fillStyle = '#fff'; x.fill();
  if (t.img) { x.clip(); const d = r * 1.36; x.drawImage(t.img, cx - d / 2, cy - d / 2, d, d); }
  else if (r > 6) {
    x.fillStyle = t.pc; x.font = `700 ${Math.round(r * 0.62)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t.abbr, cx, cy);
  }
  x.restore();
}

function ball(x: Ctx, cx: number, cy: number, r: number, ang: number, alpha = 1) {
  x.save(); x.globalAlpha *= alpha; x.translate(cx, cy); x.rotate(ang);
  x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fillStyle = '#e0732c'; x.fill();
  if (r > 3) {
    x.strokeStyle = 'rgba(45,20,6,.8)'; x.lineWidth = Math.max(.8, r * .11);
    x.beginPath(); x.moveTo(-r, 0); x.lineTo(r, 0); x.moveTo(0, -r); x.lineTo(0, r); x.stroke();
    x.beginPath(); x.arc(-r * 1.35, 0, r * .95, -.75, .75); x.stroke();
    x.beginPath(); x.arc(r * 1.35, 0, r * .95, Math.PI - .75, Math.PI + .75); x.stroke();
  }
  x.restore();
}

/** y of a ball thrown up at vUp (px/ms, negative = down) from y0, bouncing on floorY. */
function proj(s: number, y0: number, vUp: number, floorY: number, g: number, e: number) {
  const d = Math.max(0, floorY - y0);
  const s1 = (vUp + Math.sqrt(vUp * vUp + 2 * g * d)) / g;
  if (s < s1) return y0 - vUp * s + 0.5 * g * s * s;
  s -= s1; let v = (g * s1 - vUp) * e;
  for (let i = 0; i < 8; i++) {
    const tt = 2 * v / g;
    if (s < tt) return floorY - (v * s - 0.5 * g * s * s);
    s -= tt; v *= e;
  }
  return floorY;
}

function shadow(x: Ctx, cx: number, gy: number, h: number, lift: number) {
  const k = 1 - Math.min(1, lift / (h * 1.5)) * 0.6;
  x.save(); x.fillStyle = `rgba(40,20,5,${0.28 * k})`;
  x.beginPath(); x.ellipse(cx, gy + 1, h * 0.2 * k, h * 0.045 * k + 0.6, 0, 0, TAU); x.fill(); x.restore();
}

/** Darken a #rrggbb color toward black by f (0..1); returns #rrggbb. */
function shade(hex: string, f: number) {
  const n = parseInt(hex.slice(1), 16), m = (v: number) => Math.round(v * (1 - f)).toString(16).padStart(2, '0');
  return `#${m(n >> 16)}${m((n >> 8) & 255)}${m(n & 255)}`;
}
function seg2(x: Ctx, a: Pt, b: Pt, w: number, color: string, outline: string | null) {
  x.lineCap = 'round';
  if (outline) { x.strokeStyle = outline; x.lineWidth = w + Math.max(1, w * .3); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
  x.strokeStyle = color; x.lineWidth = w; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
}

/**
 * A cartoon person facing right: tapered torso, two-tone limbs (sleeves and shorts),
 * hands, shoes, neck and a face. Far-side limbs are drawn first and darker for depth.
 * The mascot wears the home logo as its head, white gloves and tall socks.
 */
function figure(x: Ctx, t: Look, o: Fig) {
  const h = o.h, k = o.crouch || 0, mascot = o.mascot, big = h > 22;
  const OL = big ? 'rgba(20,12,6,.45)' : null;
  x.save(); x.translate(o.x, o.y);
  const hipY = -0.43 * h * (1 - 0.32 * k), shY = hipY - 0.3 * h;
  const headR = (mascot ? (h < 24 ? 0.26 : 0.17) : 0.1) * h;
  const headY = shY - (mascot ? headR * .92 : .05 * h + headR);
  const cy = (hipY + shY) / 2;
  x.translate(0, cy); x.rotate(o.rot || 0); x.scale(o.sx == null ? 1 : o.sx, 1); x.translate(0, -cy);
  x.lineJoin = 'round';

  const skin = '#b98463', fur = shade(t.pc, .45);
  const c = mascot
    ? { thigh: t.sc, shin: fur, sock: '#f4f4f4', upper: fur, fore: fur, hand: '#ffffff', shoe: '#1d1f24' }
    : { thigh: '#34495e', shin: '#34495e', sock: null, upper: t.pc, fore: skin, hand: skin, shoe: '#f2f2f2' };
  if (c.thigh.toLowerCase() === '#000000' && mascot) c.thigh = '#26282e';

  // legs: [front, back], angles from straight down, positive = forward
  const l = 0.215 * h;
  let legs: [number, number][];
  if (o.legs === 'tuck') legs = [[1.35, -0.3], [1.1, -0.5]];
  else if (o.legs === 'dangle') legs = [[0.14, -0.05], [-0.1, -0.22]];
  else if (o.run != null) { const s = Math.sin(o.run); legs = [[s * .75, s * .75 - .55 - .35 * Math.max(0, -Math.cos(o.run))], [-s * .75, -s * .75 - .55 - .35 * Math.max(0, Math.cos(o.run))]]; }
  else legs = [[.9 * k + .06, -.75 * k + .02], [.9 * k - .06, -.75 * k - .04]];
  const legPts = ([a, b]: [number, number], side: number): [Pt, Pt, Pt, number] => {
    const hip: Pt = [side * .03 * h, hipY], kn: Pt = [hip[0] + Math.sin(a) * l, hipY + Math.cos(a) * l];
    return [hip, kn, [kn[0] + Math.sin(b) * l, kn[1] + Math.cos(b) * l], b];
  };
  const drawLeg = (pts: [Pt, Pt, Pt, number], dark: boolean) => {
    const [hip, kn, ft, b] = pts, d = (col: string) => dark ? shade(col, .25) : col;
    seg2(x, kn, ft, .085 * h, d(c.shin), OL);
    if (c.sock) seg2(x, [lerp(kn[0], ft[0], .45), lerp(kn[1], ft[1], .45)], ft, .08 * h, d(c.sock), null);
    seg2(x, hip, kn, (mascot ? .13 : .11) * h, d(c.thigh), OL);
    // shoe, pointing forward along the foot
    x.save(); x.translate(ft[0], ft[1]); x.rotate(-b * .5);
    x.fillStyle = d(c.shoe); x.beginPath(); x.ellipse(.045 * h, .005 * h, .085 * h, .04 * h, 0, 0, TAU); x.fill();
    if (OL) { x.strokeStyle = OL; x.lineWidth = 1; x.stroke(); }
    x.restore();
  };

  // arms: each [elbow, hand]; angles from straight up, positive = forward
  const S: Pt = [0, shY + .05 * h], A = 0.165 * h;
  const dir = (b: number): Pt => [Math.sin(b), -Math.cos(b)];
  const arm = (b1: number, b2?: number): [Pt, Pt] => { const d1 = dir(b1), d2 = dir(b2 == null ? b1 : b2); const e: Pt = [S[0] + d1[0] * A, S[1] + d1[1] * A]; return [e, [e[0] + d2[0] * A, e[1] + d2[1] * A]]; };
  let arms: [Pt, Pt][];
  switch (o.arms) {
    case 'up': arms = [arm(.14), arm(-.1)]; break;
    case 'shoot': arms = [arm(.55, .35), arm(.75, .5)]; break;
    case 'chest': { const hd: Pt = [.16 * h, shY + .15 * h]; arms = [[[.07 * h, shY + .2 * h], hd], [[.04 * h, shY + .22 * h], [hd[0] - .03 * h, hd[1] + .02 * h]]]; break; }
    case 'head': arms = [[[.19 * h, shY - .01 * h], [.08 * h, headY - headR * .35]], [[-.19 * h, shY - .01 * h], [-.08 * h, headY - headR * .35]]]; break;
    case 'dribble': arms = [arm(Math.PI - .75), arm(Math.PI + .2, Math.PI + .05)]; break;
    case 'run': { const s = Math.sin(o.run); arms = [arm(Math.PI - s * .9, Math.PI - s * .9 - .9), arm(Math.PI + s * .9, Math.PI + s * .9 - .9)]; break; }
    case 'windmill': arms = [arm(o.wind), arm(Math.PI + .3)]; break;
    default: arms = [arm(Math.PI - .12, Math.PI - .3), arm(Math.PI + .15, Math.PI + .05)];
  }
  const drawArm = ([e, hd]: [Pt, Pt], dark: boolean) => {
    const d = (col: string) => dark ? shade(col, .25) : col;
    seg2(x, e, hd, .062 * h, d(c.fore), OL);
    seg2(x, S, e, .075 * h, d(mascot ? c.upper : skin), OL);
    if (!mascot) seg2(x, S, [lerp(S[0], e[0], .5), lerp(S[1], e[1], .5)], .095 * h, d(c.upper), null); // T-shirt sleeve
    x.fillStyle = d(c.hand); x.beginPath(); x.arc(hd[0], hd[1], .04 * h, 0, TAU); x.fill();
    if (OL) { x.strokeStyle = OL; x.lineWidth = 1; x.stroke(); }
  };

  // far side first
  drawArm(arms[1], true);
  drawLeg(legPts(legs[1], -1), true);

  // neck
  if (!mascot) seg2(x, [0, shY + .02 * h], [0, headY + headR * .6], .07 * h, skin, null);
  // torso: shoulders wider than the waist
  const sw = (mascot ? .34 : .29) * h, ww = (mascot ? .27 : .22) * h, r = .06 * h;
  x.beginPath();
  x.moveTo(-sw / 2 + r, shY); x.lineTo(sw / 2 - r, shY); x.quadraticCurveTo(sw / 2, shY, sw / 2, shY + r);
  x.lineTo(ww / 2, hipY + .02 * h); x.lineTo(-ww / 2, hipY + .02 * h); x.lineTo(-sw / 2, shY + r);
  x.quadraticCurveTo(-sw / 2, shY, -sw / 2 + r, shY); x.closePath();
  x.fillStyle = o.shirt; x.fill();
  if (OL) { x.strokeStyle = OL; x.lineWidth = 1; x.stroke(); }
  x.save(); x.clip();
  if (mascot) {
    x.fillStyle = o.trim;
    x.fillRect(-sw / 2, shY, sw * .12, hipY - shY + h * .02); x.fillRect(sw / 2 - sw * .12, shY, sw * .12, hipY - shY + h * .02);
    x.fillStyle = shade(t.pc, .45); x.beginPath(); x.arc(0, shY - .01 * h, .06 * h, 0, Math.PI); x.fill(); // neckline
    if (big) {
      x.fillStyle = o.trim; x.font = `800 ${.13 * h}px "Big Shoulders Display", "Arial Narrow", sans-serif`;
      x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('00', 0, shY + .15 * h);
    }
  } else {
    x.fillStyle = skin; x.beginPath(); x.arc(0, shY - .005 * h, .045 * h, 0, Math.PI); x.fill(); // collar
    x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(-sw / 2, hipY - .02 * h, sw, .04 * h);             // belt line
  }
  x.restore();
  if (o.chestLogo && big) medallion(x, t, .02 * h, shY + .13 * h, .065 * h);

  drawLeg(legPts(legs[0], 1), false);

  // head
  const drawHead = () => {
    if (mascot) { medallion(x, t, .02 * h, headY, headR); return; }
    x.fillStyle = skin; x.beginPath(); x.ellipse(.005 * h, headY, headR * .92, headR, 0, 0, TAU); x.fill();
    if (OL) { x.strokeStyle = OL; x.lineWidth = 1; x.stroke(); }
    // nose, ear, hair, eye, mouth (facing right)
    x.beginPath(); x.ellipse(headR * .92, headY + headR * .1, headR * .16, headR * .13, 0, 0, TAU); x.fill();
    x.fillStyle = '#2b211c';
    x.beginPath(); x.ellipse(-headR * .1, headY - headR * .35, headR * .98, headR * .72, -.15, Math.PI * .95, Math.PI * 2.05); x.fill();
    x.beginPath(); x.ellipse(-headR * .55, headY - headR * .1, headR * .45, headR * .55, 0, 0, TAU); x.fill();
    x.fillStyle = shade(skin, .15); x.beginPath(); x.ellipse(-headR * .15, headY + headR * .05, headR * .17, headR * .24, 0, 0, TAU); x.fill();
    if (big) {
      x.fillStyle = '#1b1410'; x.beginPath(); x.arc(headR * .5, headY - headR * .12, Math.max(.8, headR * .1), 0, TAU); x.fill();
      x.strokeStyle = '#6d3f2c'; x.lineWidth = Math.max(.8, headR * .08); x.beginPath(); x.arc(headR * .5, headY + headR * .3, headR * .2, .2, Math.PI * .6); x.stroke();
    }
  };
  if (o.arms === 'head') { drawHead(); drawArm(arms[0], false); }
  else { drawArm(arms[0], false); drawHead(); }

  if (o.ball) {
    let p: Pt;
    if (o.ball === 'up') p = [(arms[0][1][0] + arms[1][1][0]) / 2, Math.min(arms[0][1][1], arms[1][1][1]) - o.br * .7];
    else if (o.ball === 'chest') p = [arms[0][1][0] + o.br * .5, arms[0][1][1]];
    else p = [arms[0][1][0], arms[0][1][1] + o.br * .3];
    ball(x, p[0], p[1], o.br, o.spin || 0);
  }
  x.restore();
}

/* ---------- scene ---------- */
function geom(W: number, H: number, full: boolean) {
  if (full) {
    const bw = W * .08, bh = H * .21, bx = W * .88, by = H * .12, groundY = H * .77, rimY = by + bh * .82;
    return { full, W, H, floorTop: H * .57, groundY, figH: H * .28, bx, bw, bh, by, rimX: bx - bw * .1, rw: bw * .42, rimY,
      ballR: H * .028, netL: H * .095, trampX: W * .6, startX: -W * .06, shooterX: W * .43, logoX: W * .36,
      gpx: 2 * (groundY - rimY) / (380 * 380) };
  }
  const bw = 10, bh = 12, bx = W - 14, by = 2, groundY = H - 3, rimY = by + bh * .82, rimX = bx - 1;
  return { full, W, H, floorTop: H - 8, groundY, figH: 16, bx, bw, bh, by, rimX, rw: 4.4, rimY,
    ballR: 2.3, netL: 5.5, trampX: rimX - 46, startX: -14, shooterX: lerp(150, rimX, .3), logoX: 0,
    gpx: 2 * (groundY - rimY) / (380 * 380) };
}

function arena(x: Ctx, g: G, t: Look, ts: number, cheer: boolean, flash: string | null) {
  const { W, H, full, floorTop } = g;
  const gr = x.createLinearGradient(0, 0, 0, floorTop);
  gr.addColorStop(0, '#0e1015'); gr.addColorStop(1, '#20232b');
  x.fillStyle = gr; x.fillRect(0, 0, W, floorTop);
  if (full) {
    // crowd
    const r = rng(11), cols = [t.pc, t.sc, '#d9dde3', '#8a919c', '#5a606b', t.pc];
    const step = W / 52, dr = Math.max(1.5, H * .011);
    for (let i = 0; i < 8; i++) {
      const y0 = H * .05 + i * H * .05;
      for (let j = 0, cx = (i % 2) * step / 2; cx < W + step; j++, cx += step) {
        const c = cols[Math.floor(r() * cols.length)], a = .35 + r() * .35, ph = r() * TAU;
        const bob = cheer ? Math.abs(Math.sin(ts / 120 + ph)) * H * .016 : 0;
        x.globalAlpha = a; x.fillStyle = c; x.beginPath(); x.arc(cx, y0 - bob, dr * (0.6 + i * 0.06), 0, TAU); x.fill();
      }
    }
    x.globalAlpha = 1;
    // scrolling scorer's-table board
    const bt = H * .49, bh = H * .075;
    x.fillStyle = '#08090c'; x.fillRect(0, bt, W, bh);
    x.save(); x.beginPath(); x.rect(0, bt, W, bh); x.clip();
    if (flash) {
      const on = Math.floor(ts / 170) % 2;
      x.fillStyle = on ? t.pc : t.sc; x.fillRect(0, bt, W, bh);
      x.fillStyle = '#fff'; x.font = `800 ${bh * .78}px "Big Shoulders Display", "Arial Narrow", sans-serif`;
      x.textAlign = 'center'; x.textBaseline = 'middle';
      const s = `${flash}   ★   ${flash}   ★   ${flash}`; x.fillText(s, W / 2, bt + bh * .55);
    } else {
      x.font = `700 ${bh * .66}px "Barlow Condensed", "Arial Narrow", sans-serif`; x.textBaseline = 'middle'; x.textAlign = 'left';
      const unit = `${t.name.toUpperCase()}   ●   `, uw = x.measureText(unit).width || 100;
      const off = -((ts * .04) % uw);
      for (let i = 0, cx = off; cx < W; i++, cx += uw) { x.fillStyle = i % 2 ? t.sc : t.pc; if (x.fillStyle === '#000000') x.fillStyle = '#e8eaee'; x.fillText(unit, cx, bt + bh * .55); }
    }
    x.restore();
    // floor planks in perspective
    const wood = ['#d7a46b', '#cf9a60', '#dcae78', '#c99258'];
    for (let i = 0, y = floorTop; y < H; i++) {
      const th = lerp(H * .008, H * .03, (y - floorTop) / (H - floorTop));
      x.fillStyle = wood[i % 4]; x.fillRect(0, y, W, th + .5);
      x.fillStyle = 'rgba(90,50,20,.16)'; x.fillRect(0, y, W, 1);
      y += th;
    }
    const sideY = floorTop + H * .012;
    // key in the team's color, under the basket
    x.fillStyle = t.pc; x.globalAlpha = .9;
    x.beginPath(); x.moveTo(W * .74, sideY + H * .03); x.lineTo(W, sideY + H * .03); x.lineTo(W, H * .9); x.lineTo(W * .7, H * .9); x.closePath(); x.fill();
    x.globalAlpha = 1;
    x.strokeStyle = 'rgba(255,255,255,.92)'; x.lineWidth = 2; x.stroke();
    x.beginPath(); x.moveTo(0, sideY); x.lineTo(W, sideY); x.stroke();
    // half-court line and center circle with the home logo painted on the floor
    x.beginPath(); x.moveTo(g.logoX + W * .02, sideY); x.lineTo(g.logoX - W * .03, H); x.stroke();
    const ccy = floorTop + (H - floorTop) * .42, rx = W * .13, ry = (H - floorTop) * .33;
    x.save(); x.translate(g.logoX - W * .005, ccy); x.scale(1, ry / rx);
    x.globalAlpha = .92; medallion(x, t, 0, 0, rx * .78); x.globalAlpha = 1;
    x.beginPath(); x.arc(0, 0, rx, 0, TAU); x.lineWidth = 2 * rx / ry; x.strokeStyle = 'rgba(255,255,255,.92)'; x.stroke();
    x.restore();
  } else {
    x.fillStyle = t.pc; x.fillRect(0, floorTop - 3, W, 3);
    const wood = ['#d7a46b', '#cf9a60', '#dcae78', '#c99258'];
    for (let i = 0, y = floorTop; y < H; i++, y += 2) { x.fillStyle = wood[i % 4]; x.fillRect(0, y, W, 2); }
    x.fillStyle = t.pc; x.globalAlpha = .8; x.fillRect(g.rimX - 26, floorTop, W, H - floorTop); x.globalAlpha = 1;
    medallion(x, t, 124, H * .42, 11);
  }
}

function hoopBack(x: Ctx, g: G, t: Look, bend: number) {
  const { full, W, H, bx, bw, bh, by, rimX, rimY, rw, groundY } = g;
  x.save(); x.lineCap = 'round';
  const baseX = full ? W * .975 : W - 3;
  x.strokeStyle = '#6b717c'; x.lineWidth = full ? Math.max(3, W * .009) : 2;
  x.beginPath(); x.moveTo(baseX, groundY); x.lineTo(baseX, by + bh * .35); x.lineTo(bx + bw / 2, by + bh * .45); x.stroke();
  if (full) { x.fillStyle = t.pc; rr(x, W * .952, groundY - H * .09, W * .048 + 2, H * .11, 4); x.fill(); x.strokeStyle = t.sc; x.lineWidth = 2; x.stroke(); }
  x.fillStyle = 'rgba(238,242,246,.95)'; x.fillRect(bx - bw / 2, by, bw, bh);
  x.strokeStyle = '#30343b'; x.lineWidth = full ? 2 : 1; x.strokeRect(bx - bw / 2, by, bw, bh);
  if (full) { x.strokeStyle = '#d4472a'; x.lineWidth = 2; x.strokeRect(rimX - bw * .2, rimY - bh * .38, bw * .4, bh * .3); }
  x.strokeStyle = '#f26b1d'; x.lineWidth = full ? Math.max(2, rw * .14) : 1.4;
  x.beginPath(); x.ellipse(rimX, rimY + bend, rw, rw * .28, 0, Math.PI, TAU); x.stroke();
  x.restore();
}
function hoopFront(x: Ctx, g: G, bend: number, stretch: number) {
  const { full, rimX, rimY, rw, netL } = g, y0 = rimY + bend, nl = netL * (1 + stretch);
  x.save(); x.strokeStyle = 'rgba(255,255,255,.88)'; x.lineWidth = full ? Math.max(.8, rw * .06) : .7;
  for (let i = 0; i <= 4; i++) { const f = -1 + i / 2; x.beginPath(); x.moveTo(rimX + rw * f, y0 + rw * .2 * (1 - Math.abs(f))); x.lineTo(rimX + rw * .55 * f, y0 + nl); x.stroke(); }
  [.35, .7].forEach(fy => {
    const w = lerp(rw, rw * .55, fy), y = y0 + nl * fy;
    x.beginPath(); for (let i = 0; i <= 8; i++) { const xx = rimX - w + (2 * w) * i / 8; x.lineTo(xx, y + (i % 2 ? nl * .08 : 0)); } x.stroke();
  });
  x.strokeStyle = '#f26b1d'; x.lineWidth = full ? Math.max(2, rw * .14) : 1.4;
  x.beginPath(); x.ellipse(rimX, y0, rw, rw * .28, 0, 0, Math.PI); x.stroke();
  x.restore();
}

function tramp(x: Ctx, g: G, t: Look, comp: number) {
  const h = g.figH, w = h * .62, X = g.trampX, gy = g.groundY;
  const yL = gy - h * .1, yR = gy - h * .2, lw = Math.max(1, h * .035);
  x.save(); x.lineCap = 'round';
  x.strokeStyle = '#9aa1ab'; x.lineWidth = lw;
  x.beginPath(); x.moveTo(X - w / 2, yL); x.lineTo(X - w / 2, gy); x.moveTo(X + w / 2, yR); x.lineTo(X + w / 2 + w * .06, gy); x.stroke();
  x.fillStyle = t.pc; x.beginPath(); x.moveTo(X - w / 2, yL); x.lineTo(X + w / 2, yR); x.lineTo(X + w / 2, yR + h * .06); x.lineTo(X - w / 2, yL + h * .06); x.closePath(); x.fill();
  x.strokeStyle = '#15161a'; x.lineWidth = lw * 1.6;
  x.beginPath(); x.moveTo(X - w * .45, yL - lw); x.quadraticCurveTo(X, (yL + yR) / 2 - lw + comp * h * .14, X + w * .45, yR - lw); x.stroke();
  x.restore();
}

function confetti(x: Ctx, g: G, t: Look, ms: number, ox: number, oy: number, n: number) {
  if (ms < 0 || ms > 4200) return;
  const r = rng(7), cols = [t.pc, t.sc, '#ffffff', t.pc], H = g.H, tau = 320;
  const vt = H * (g.full ? .00014 : .00025), sz = g.full ? Math.max(3, H * .013) : 1.6;
  const fade = 1 - seg(ms, 3000, 4200), dec = 1 - Math.exp(-ms / tau);
  x.save();
  for (let i = 0; i < n; i++) {
    const vx = (r() - .5) * H * (g.full ? .0026 : .009), vy = -(r() * .8 + .5) * H * (g.full ? .0016 : .0012);
    const px = ox + vx * tau * dec + Math.sin(ms / 190 + i) * H * .02;
    const py = oy + vt * ms + (vy - vt) * tau * dec;
    if (py > g.groundY) continue;
    x.globalAlpha = fade; x.fillStyle = cols[i % cols.length];
    x.save(); x.translate(px, py); x.rotate(i + ms / 140); x.scale(Math.cos(ms / 110 + i), 1);
    x.fillRect(-sz / 2, -sz * .35, sz, sz * .7); x.restore();
  }
  x.restore();
}

function banner(x: Ctx, g: G, t: Look, l1: string, l2: string, hot: boolean, ts: number) {
  const bw = g.W * .34, bh = g.H * .16, X = g.W * .03, Y = g.H * .05;
  x.save();
  x.fillStyle = 'rgba(8,9,12,.92)'; rr(x, X, Y, bw, bh, 6); x.fill();
  x.lineWidth = 2; x.strokeStyle = hot && Math.floor(ts / 160) % 2 ? t.sc : t.pc; if (x.strokeStyle === '#000000') x.strokeStyle = '#e8eaee'; x.stroke();
  medallion(x, t, X + bh * .5, Y + bh / 2, bh * .36);
  const tx = X + bh * .95, room = bw - bh * .95 - 8;
  let f1 = bh * .4; x.font = `800 ${f1}px "Big Shoulders Display", "Arial Narrow", sans-serif`;
  const m = x.measureText(l1).width; if (m > room) { f1 *= room / m; x.font = `800 ${f1}px "Big Shoulders Display", "Arial Narrow", sans-serif`; }
  x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillText(l1, tx, Y + bh * .52);
  x.font = `600 ${bh * .22}px "Barlow Condensed", "Arial Narrow", sans-serif`; x.fillStyle = '#c9ced6'; x.fillText(l2, tx, Y + bh * .82, room);
  x.restore();
}

const MASCOT = (t: Look) => ({ mascot: true, shirt: t.pc, trim: t.sc });

function actDunk(x: Ctx, g: G, t: Look, ts: number) {
  const P = 7200, loop = Math.floor(ts / P), tt = (ts % P) / P, trick = loop % 3;
  const h = g.figH, gy = g.groundY, br = g.ballR * (g.full ? 1 : 1);
  const matY = gy - h * .15, hangX = g.rimX - g.rw * .75 - .03 * h, hangY = g.rimY + 1.04 * h;
  const slam = tt >= .6 ? (tt - .6) * P : -1;
  const bend = slam >= 0 ? h * .07 * Math.exp(-slam / 170) * Math.cos(slam / 45) : 0;
  arena(x, g, t, ts, tt > .6 && tt < .92, tt > .6 && tt < .86 ? 'SLAM DUNK!' : null);

  let comp = 0, lift = 0, fig: Fig;
  const base = { ...MASCOT(t), h, br, x: 0, y: 0 };
  if (tt < .32) {
    const u = tt / .32;
    fig = { ...base, x: lerp(g.startX, g.trampX - h * .32, u), y: gy, run: ts / 65, arms: 'run', ball: 'hand' };
  } else if (tt < .38) {
    const u = seg(tt, .32, .38); comp = Math.sin(u * Math.PI);
    fig = { ...base, x: lerp(g.trampX - h * .32, g.trampX, u), y: lerp(gy, matY, Math.min(1, u * 2)) + comp * h * .08, crouch: comp, arms: 'chest', ball: 'chest' };
  } else if (tt < .6) {
    const u = seg(tt, .38, .6);
    const p0 = [g.trampX, matY], p2 = [hangX, hangY + h * .02], p1 = [(p0[0] + p2[0]) / 2, Math.min(p0[1], p2[1]) - h * .95];
    fig = { ...base, x: qb(p0[0], p1[0], p2[0], u), y: qb(p0[1], p1[1], p2[1], u), legs: u > .1 && u < .85 ? 'tuck' : 'dangle' };
    const w = easeIO(seg(u, .05, .85));
    if (trick === 0) { fig.rot = w * TAU; fig.arms = u < .85 ? 'chest' : 'up'; fig.ball = u < .85 ? 'chest' : 'up'; }
    else if (trick === 1) { fig.sx = Math.cos(w * TAU); fig.arms = u < .85 ? 'chest' : 'up'; fig.ball = u < .85 ? 'chest' : 'up'; }
    else if (u < .9) { fig.arms = 'windmill'; fig.wind = Math.PI + seg(u, .1, .9) * (Math.PI + .15); fig.ball = 'hand'; }
    else { fig.arms = 'up'; fig.ball = 'up'; }
    lift = gy - fig.y;
  } else if (tt < .72) {
    fig = { ...base, x: hangX, y: hangY + bend, arms: 'up', legs: 'dangle', rot: .12 * Math.sin(slam / 110) * Math.exp(-slam / 350) };
    lift = gy - fig.y;
  } else if (tt < .8) {
    const u = seg(tt, .72, .8);
    fig = { ...base, x: hangX - u * h * .35, y: lerp(hangY, gy, u * u), arms: 'up', legs: 'dangle' };
    lift = gy - fig.y;
  } else if (tt < .88) {
    const u = seg(tt, .8, .88), hop = Math.abs(Math.sin(u * Math.PI * 2));
    fig = { ...base, x: hangX - h * .35, y: gy - hop * h * .18, arms: 'up' };
    lift = hop * h * .18;
  } else {
    const u = seg(tt, .88, 1);
    fig = { ...base, x: lerp(hangX - h * .35, g.W + h, easeIn(u)), y: gy, run: ts / 65, arms: 'run' };
  }

  tramp(x, g, t, comp);
  let bp: Pt | null = null, inNet = false;
  if (slam >= 0) {
    const y = proj(slam, g.rimY, -g.gpx * 120, gy - br, g.gpx, .55);
    bp = [g.rimX - Math.max(0, slam - 250) * g.W * .00006, y];
    inNet = slam < 600 && y < g.rimY + g.netL + br;
  }
  const ba = 1 - seg(tt, .9, .98);
  hoopBack(x, g, t, bend);
  if (bp && inNet) ball(x, bp[0], bp[1], br, slam / 60);
  hoopFront(x, g, bend, inNet ? .5 : 0);
  if (bp && !inNet) ball(x, bp[0], bp[1], br, slam / 60, ba);
  if (!comp) shadow(x, fig.x, gy, h, lift);
  figure(x, t, fig);
  confetti(x, g, t, slam, g.rimX - g.rw, g.rimY - g.bh * .3, g.full ? 90 : 30);
}

function actShot(x: Ctx, g: G, t: Look, ts: number) {
  const P = 8400, loop = Math.floor(ts / P), tt = (ts % P) / P, out = loop % 3;
  const h = g.full ? g.figH * .88 : g.figH, gy = g.groundY, br = g.ballR, fx = g.shooterX, floorY = gy - br;
  const R: Pt = [fx + .16 * h, gy - 1.03 * h - br];
  const T: Pt = out === 0 ? [g.rimX, g.rimY - br * .4] : out === 1 ? [g.rimX - g.rw * 1.05, g.rimY - br * .9] : [g.rimX - g.rw * 3.4, floorY];
  const apexY = g.full ? g.H * .06 : br + 1, a = (R[1] + T[1]) / 2 - apexY;
  const path = (p: number): Pt => [lerp(R[0], T[0], p), R[1] + (T[1] - R[1]) * p - 4 * a * p * (1 - p)];
  const tRel = .27, tHit = .66, k = .62, res = tt >= tHit ? (tt - tHit) * P : -1;
  arena(x, g, t, ts, out === 0 && res >= 0 && tt < .94, out === 0 && res >= 0 && tt < .9 ? 'SWISH!' : null);

  const fig: Fig = { h, mascot: false, shirt: t.pc, trim: t.sc, chestLogo: true, x: fx, y: gy, br };
  let bp: Pt | null = null, inNet = false, bend = 0, flightP = -1, lift = 0;
  if (tt < .2) {
    const ph = (ts % 440) / 440;
    fig.arms = 'dribble';
    bp = [fx + .24 * h, lerp(gy - .47 * h + br, floorY, Math.sin(ph * Math.PI))];
  } else if (tt < tRel) {
    const u = seg(tt, .2, tRel);
    fig.crouch = Math.sin(Math.min(1, u * 1.3) * Math.PI) * .8;
    if (u < .75) { fig.arms = 'chest'; fig.ball = 'chest'; } else { fig.arms = 'shoot'; bp = path(0); }
  } else if (tt < tHit) {
    const u = seg(tt, tRel, tHit); flightP = u + k * Math.sin(TAU * u) / TAU;
    bp = path(flightP); fig.arms = u < .5 ? 'shoot' : 'default';
  } else {
    const s = res;
    if (out === 0) {
      const y = proj(s, T[1], -g.gpx * 140, floorY, g.gpx, .5);
      bp = [g.rimX - Math.max(0, s - 400) * g.W * .00005, y];
      inNet = s < 700 && y < g.rimY + g.netL + br;
      const u = seg(tt, tHit + .02, .92), hop = u > 0 && u < 1 ? Math.abs(Math.sin(u * Math.PI * 4)) : 0;
      fig.y = gy - hop * h * .16; lift = hop * h * .16; fig.arms = 'up';
    } else if (out === 1) {
      bp = [T[0] - s * g.W * .00016, proj(s, T[1], g.gpx * 300, floorY, g.gpx, .55)];
      bend = (g.full ? g.H * .012 : 1) * Math.sin(s / 28) * Math.exp(-s / 220);
      fig.arms = tt > .7 ? 'head' : 'default';
    } else {
      bp = [T[0] + s * g.W * .00008, proj(s, floorY, g.gpx * 230, floorY, g.gpx, .5)];
      fig.arms = tt > .7 ? 'head' : 'default';
    }
  }

  hoopBack(x, g, t, bend);
  if (bp && inNet) ball(x, bp[0], bp[1], br, ts / 55);
  hoopFront(x, g, bend, inNet ? .5 : 0);
  shadow(x, fig.x, gy, h, lift);
  figure(x, t, fig);
  if (flightP > 0) {
    for (let j = 1; j <= 14; j++) {
      const pj = flightP - j * .022; if (pj <= 0) break;
      const q = path(pj); x.globalAlpha = .28 * (1 - j / 14); x.fillStyle = '#f5d2b3';
      x.beginPath(); x.arc(q[0], q[1], Math.max(.8, br * .35), 0, TAU); x.fill();
    }
    x.globalAlpha = 1;
  }
  if (bp && !inNet) ball(x, bp[0], bp[1], br, tt < .2 ? 0 : ts / 55);
  if (out === 0) confetti(x, g, t, res, g.full ? g.W * .62 : g.rimX - 20, g.full ? g.H * .1 : 4, g.full ? 110 : 30);

  const words = [['SWISH!', '$10,000 winner'], ['SO CLOSE!', 'Off the front rim'], ['AIRBALL', 'Thanks for playing']];
  if (g.full) {
    if (res >= 0 && tt > tHit + .02) banner(x, g, t, words[out][0], words[out][1], out === 0, ts);
    else banner(x, g, t, 'HALF-COURT SHOT', 'Make it, win $10,000', false, ts);
  } else if (res >= 0 && tt > tHit + .02 && tt < .96) {
    x.save(); x.font = '800 12px "Big Shoulders Display", "Arial Narrow", sans-serif'; x.fillStyle = '#fff';
    x.textAlign = 'right'; x.textBaseline = 'middle'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 3;
    x.fillText(words[out][0], g.rimX - g.rw - 10, 11); x.restore();
  }
  const fade = tt < .03 ? 1 - tt / .03 : tt > .97 ? (tt - .97) / .03 : 0;
  if (fade > 0) { x.fillStyle = `rgba(11,12,16,${fade})`; x.fillRect(0, 0, g.W, g.H); }
}

/** One cycle: three dunks, then three half-court shots. */
const DUNK = 7200, SHOT = 8400, CYCLE = 3 * DUNK + 3 * SHOT;
const STILL = DUNK * .555;

const draw = (c: HTMLCanvasElement, home: Team, full: boolean, ts: number) => {
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
  if (!W || !H) return;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const x = c.getContext('2d');
  if (!x) return;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.clearRect(0, 0, W, H);
  const [pc, sc] = teamColors(home.abbreviation, home.color);
  const look: Look = { abbr: home.abbreviation, name: home.nickname || home.shortName || home.abbreviation, pc, sc, img: loadLogo(home.logo) };
  const g = geom(W, H, full), t = ts % CYCLE;
  if (t < 3 * DUNK) actDunk(x, g, look, t);
  else actShot(x, g, look, t - 3 * DUNK);
};

const HalftimeShow: React.FC<Props> = ({ home, variant }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const full = variant === 'full';
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    if (reduce) {
      draw(c, home, full, STILL);
      // redraw once the logo and fonts have had time to load
      const t = setTimeout(() => draw(c, home, full, STILL), 600);
      return () => clearTimeout(t);
    }
    const tick = (ts: number) => { draw(c, home, full, ts); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [home, variant]);
  return <canvas ref={ref} aria-hidden="true" />;
};

export default HalftimeShow;
