import React, { useEffect, useRef } from 'react';
import { Team } from '../types';

// V12 (2026-12-01): the halftime show, Pitch Live's cousin of NHL's Zamboni and the NBA/NFL
// shows, from the mockup the user approved that day
// (soccer/mockup/halftime_template.html — this file is that drawing code, ported as-is).
// A penalty challenge in the home team's stadium, seen from behind the spot: the kicker in the home
// kit (ESPN `color` shirt, `alternateColor` trim and shorts), the goalkeeper in a keeper colour picked
// to stand out from both, stands/banner/boards in the club's colours with its crest, a scoreboard tally.
// Five kicks of 5.6 s (goal, save, top corner, post, Panenka), then again. "full" is the 2:1 scene at
// the top of the match sheet; "compact" the 38 px card strip. Both run off the page clock
// (requestAnimationFrame's timestamp), so a card and the sheet stay in step. Reduced motion: a still of
// the top-corner goal.

interface ShowTeam { id: string; name: string; abbr: string; color: string; alt: string; logo: string }
const hex6 = (c: string, fallback: string) => { const h = (c || '').replace('#', ''); return /^[0-9a-f]{6}$/i.test(h) ? h : fallback; };
const toShowTeam = (t: Team): ShowTeam => ({
  id: t.id, name: t.name, abbr: t.abbreviation || t.shortName.slice(0, 3).toUpperCase(),
  color: hex6(t.color, '1f9a56'), alt: hex6(t.altColor, 'ffffff'), logo: t.logo,
});

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const seg = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const lerp = (a, b, u) => a + (b - a) * u;
const easeOut = u => 1 - (1 - u) * (1 - u);
const easeIO = u => u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
const rgb = (h: string): number[] => { const n = parseInt(h.replace("#", ""), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const hex = ([r, g, b]: number[]) => "#" + [r, g, b].map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("");
const shade = (h, f) => hex(rgb(h).map(v => v * (1 - f)));
const lum = h => { const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * r + .7152 * g + .0722 * b; };
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const dist = (a, b) => { const p = rgb(a), q = rgb(b); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

// The home team's look: kit, keeper kit, stand colours.
const looks = new Map();
function look(team) {
  const lk = `${team.id}|${team.color}|${team.alt}`;
  if (looks.has(lk)) return looks.get(lk);
  const p = "#" + team.color, a = "#" + team.alt;
  const light = lum(p) > .6;
  const trim = contrast(p, a) >= 1.6 ? a : (light ? "#16181c" : "#ffffff");
  const shorts = light ? trim : (lum(a) > .6 ? "#f4f4f4" : a);
  const base = light ? (lum(a) < .5 ? a : shade(p, .55)) : p;       // the darker club colour, for seats, banner, boards
  const keeper = ["#b8f135", "#ff8a1f", "#25cde6", "#ff4fa3", "#ffd21f", "#8b5cff"]
    .map(c => [c, Math.min(dist(c, p), dist(c, a))] as [string, number]).sort((x, y) => y[1] - x[1])[0][0];
  const img = new Image(); if (team.logo) img.src = team.logo;
  const L = { team, p, a, trim, shorts, base, keeper, keeperTrim: lum(keeper) > .5 ? "#1a1d22" : "#ffffff",
    bannerText: contrast(base, a) > 2.2 ? a : (lum(base) > .5 ? "#111" : "#fff"), img };
  looks.set(lk, L);
  return L;
}

/* The camera stands behind the penalty spot: world X metres across (right +), Y up, Z metres out from the goal line toward the camera. */
const CAM = { zc: 24, h: 3.5, f: 1082, hz: 82, cx: 400 };
const P = (c, X, Y, Z) => { const d = c.zc - Z; return [c.cx + c.f * X / d, c.hz + c.f * (c.h - Y) / d, c.f / d]; };

// The five kicks. dir: which way the keeper dives (+1 = to the right as seen from behind the kicker).
const KICKS = [
  { tx: -2.7, ty: .32, dir: 1, high: 0, dur: .48, out: "goal", say: "GOAL!", line: "Low to the left, the keeper goes the wrong way" },
  { tx: 2.35, ty: .55, dir: 1, high: 0, dur: .55, out: "save", say: "SAVED!", line: "To the right, the keeper guesses right and parries it wide" },
  { tx: -3.2, ty: 2.12, dir: -1, high: 1, dur: .52, out: "goal", say: "TOP CORNER!", line: "Top left corner, just past the keeper's fingertips" },
  { tx: 3.66, ty: 1.0, dir: -1, high: 0, dur: .5, out: "post", say: "OFF THE POST!", line: "Against the right post and away" },
  { tx: .1, ty: 1.45, dir: 1, high: 0, dur: 1.15, out: "goal", say: "PANENKA!", line: "Chipped down the middle as the keeper dives" },
];
const KT = 5.6;               // seconds per kick
const STRIKE = 1.62;          // the kick, seconds into each
const impactAt = k => STRIKE + k.dur;

function clockAt(ms) {
  const s = ms / 1000, n = Math.floor(s / KT);
  const ki = n % KICKS.length, t = s - n * KT;
  let goals = 0, misses = 0;
  const marks = KICKS.map((k, i) => {
    const done = i < ki || (i === ki && t >= impactAt(k));
    if (!done) return null;
    if (k.out === "goal") goals++; else misses++;
    return k.out === "goal";
  });
  return { ki, k: KICKS[ki], t, goals, misses, marks };
}

// The ball in world coordinates at time t of kick k.
function ballAt(k, t) {
  const s = t - STRIKE;
  if (s < 0) return { X: 0, Y: .11, Z: 11, spin: 0 };
  const u = s / k.dur;
  if (u <= 1) {
    const arc = k.dur > 1 ? 1.9 * Math.sin(Math.PI * u) : .25 * Math.sin(Math.PI * u);
    return { X: lerp(0, k.tx, u), Y: lerp(.11, k.ty, u) + arc, Z: lerp(11, k.out === "save" ? .35 : 0, u), spin: s * 18 };
  }
  const s2 = s - k.dur;
  if (k.out === "goal") {
    const z = -1.55 * easeOut(seg(s2, 0, .22));
    const fall = Math.max(0, s2 - .18), y0 = k.ty;
    let Y = y0 - 4.9 * fall * fall; let b = 0;
    if (Y < .11) { const tHit = Math.sqrt((y0 - .11) / 4.9); const r = fall - tHit; b = Math.max(0, 1.6 * r - 4.9 * r * r); Y = .11 + b; }
    return { X: k.tx * (1 + .04 * seg(s2, 0, .2)), Y, Z: z, spin: (k.dur + .2) * 18 };
  }
  if (k.out === "save") {
    const X = k.tx + 5 * s2, Z = .35 + 7 * s2;
    let Y = k.ty + 3.2 * s2 - 4.9 * s2 * s2; if (Y < .11) Y = .11 + Math.abs(Math.sin(s2 * 6)) * .3 * Math.max(0, 1 - s2);
    return { X, Y, Z, spin: k.dur * 18 + s2 * 25 };
  }
  // post: back out and wide
  const X = k.tx + 3.5 * s2, Z = 6.5 * s2;
  let Y = k.ty + 1.5 * s2 - 4.9 * s2 * s2; if (Y < .11) Y = .11 + Math.abs(Math.sin(s2 * 5)) * .25 * Math.max(0, 1 - s2 / 1.5);
  return { X, Y, Z, spin: k.dur * 18 - s2 * 22 };
}
const netBulge = (k, t) => k.out !== "goal" ? 0 : (() => { const s = t - impactAt(k); return s < 0 ? 0 : Math.sin(Math.min(1, s / .22) * Math.PI / 2) * Math.exp(-Math.max(0, s - .22) * 2.2) * .55; })();

/* ---------- drawing ---------- */
function rr(x, X, Y, w, h, r) { x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, r); else x.rect(X, Y, w, h); }
function limb(x, a, b, w, col) { x.strokeStyle = col; x.lineWidth = w; x.lineCap = "round"; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke(); }
const polar = (o, len, ang) => [o[0] + Math.sin(ang) * len, o[1] + Math.cos(ang) * len];

function drawBall(x, px, py, r, spin) {
  x.save(); x.translate(px, py); x.rotate(spin);
  x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fillStyle = "#fbfbf8"; x.fill();
  if (r > 2.2) {
    x.lineWidth = Math.max(.6, r * .08); x.strokeStyle = "rgba(0,0,0,.35)"; x.stroke();
    x.fillStyle = "#15171a";
    const pent = (cx, cy, rad, rot) => { x.beginPath(); for (let i = 0; i < 5; i++) { const a = rot + i * TAU / 5; x.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); } x.closePath(); x.fill(); };
    pent(0, 0, r * .36, -Math.PI / 2);
    x.save(); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.clip();
    for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * TAU / 5 + TAU / 10; pent(Math.cos(a) * r * .92, Math.sin(a) * r * .92, r * .3, a); }
    x.restore();
  } else { x.fillStyle = "rgba(0,0,0,.4)"; x.beginPath(); x.arc(0, 0, r * .4, 0, TAU); x.fill(); }
  x.restore();
}

/*
 * A player seen from behind ("back", the kicker) or from the front ("front", the keeper), standing at screen
 * point (gx, gy) with s pixels per metre. o.rot tips the body about the hip (diving); o.drop lowers it so a
 * dive ends on the grass; o.lift raises it (jumping). Legs and arms take angles from straight down, positive
 * outward; leg "fold" shortens the shin and lifts the boot (a stride or the kick seen end-on).
 */
function person(x, L, gx, gy, s, o) {
  const keeper = o.view === "front";
  const shirt = keeper ? L.keeper : L.p, trim = keeper ? L.keeperTrim : L.trim;
  const shorts = keeper ? shade(L.keeper, .55) : L.shorts, socks = keeper ? L.keeper : L.p;
  const skin = o.skin || "#c08a64", hair = o.hair || "#2a1d14";
  const hipY = -.95 * s * (1 - .18 * (o.crouch || 0)), shY = hipY - .5 * s, headR = .115 * s, headY = shY - .2 * s;
  x.save();
  x.translate(gx, gy - (o.lift || 0) * s + (o.drop || 0) * s);
  x.translate(0, hipY); x.rotate(o.rot || 0); x.translate(0, -hipY);
  // shadow stays on the grass
  // legs
  for (const [i, lg] of [[-1, o.legs[0]], [1, o.legs[1]]]) {
    const hip = [i * .085 * s, hipY + .05 * s];
    const knee = polar(hip, .44 * s, i * lg.a);
    const fold = clamp(lg.fold || 0, 0, 1.3);
    const foot = polar(knee, .45 * s * (1 - .62 * Math.sin(fold)), i * (lg.a + (lg.k || 0)));
    limb(x, hip, knee, .15 * s, keeper ? skin : skin);
    limb(x, polar(knee, .02 * s, i * lg.a), foot, .12 * s, socks);
    limb(x, polar(knee, .12 * s, i * lg.a), polar(knee, .17 * s, i * lg.a), .125 * s, trim);
    x.fillStyle = "#17191d"; x.beginPath(); x.ellipse(foot[0], foot[1], .075 * s, (fold > .3 ? .07 : .045) * s, 0, 0, TAU); x.fill();
    if (fold > .4 && s > 30) { x.fillStyle = "#e9e9e9"; x.beginPath(); x.ellipse(foot[0], foot[1] - .01 * s, .05 * s, .035 * s, 0, 0, TAU); x.fill(); }
  }
  // shorts
  x.fillStyle = shorts;
  rr(x, -.19 * s, hipY - .05 * s, .38 * s, .24 * s, .05 * s); x.fill();
  // arms behind the torso
  const arm = (i, ar) => {
    const sh = [i * .2 * s, shY + .06 * s];
    const el = polar(sh, .29 * s, i * ar.a);
    const hand = polar(el, .27 * s, i * (ar.a + (ar.b || 0)));
    limb(x, sh, el, .11 * s, shirt);
    limb(x, el, hand, .09 * s, keeper ? shirt : skin);
    if (keeper) { x.fillStyle = "#f2f2f2"; x.beginPath(); x.arc(hand[0], hand[1], .075 * s, 0, TAU); x.fill(); x.strokeStyle = trim; x.lineWidth = Math.max(1, .02 * s); x.stroke(); }
    else { x.fillStyle = skin; x.beginPath(); x.arc(hand[0], hand[1], .05 * s, 0, TAU); x.fill(); }
  };
  arm(-1, o.arms[0]); arm(1, o.arms[1]);
  // torso
  x.fillStyle = shirt;
  x.beginPath();
  x.moveTo(-.22 * s, shY); x.quadraticCurveTo(0, shY - .05 * s, .22 * s, shY);
  x.lineTo(.17 * s, hipY + .02 * s); x.lineTo(-.17 * s, hipY + .02 * s); x.closePath(); x.fill();
  x.fillStyle = trim; rr(x, -.17 * s, hipY - .01 * s, .34 * s, .035 * s, .01 * s); x.fill();     // hem
  if (s > 24) {
    if (!keeper) {   // the back of the shirt: name bar and number
      x.fillStyle = trim; x.textAlign = "center"; x.textBaseline = "middle";
      x.font = `800 ${Math.round(.25 * s)}px "Sofia Sans Condensed", "Arial Narrow", sans-serif`;
      x.fillText("10", 0, shY + .27 * s);
      x.font = `700 ${Math.round(.075 * s)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
      x.fillText(L.team.abbr, 0, shY + .1 * s);
    } else if (L.img.complete && L.img.naturalWidth) {
      const d = .13 * s; x.drawImage(L.img, .04 * s, shY + .08 * s, d, d);
      x.fillStyle = L.keeperTrim; x.globalAlpha = .5; rr(x, -.15 * s, shY + .1 * s, .1 * s, .02 * s, .01 * s); x.fill(); x.globalAlpha = 1;
    }
  }
  // neck and head
  limb(x, [0, shY], [0, headY + headR * .6], .08 * s, skin);
  x.fillStyle = skin; x.beginPath(); x.arc(0, headY, headR, 0, TAU); x.fill();
  x.fillStyle = hair;
  if (!keeper) { x.beginPath(); x.arc(0, headY - headR * .05, headR * 1.02, Math.PI * .92, Math.PI * 2.08); x.closePath(); x.fill(); x.fillRect(-headR * .98, headY - headR * .2, headR * 1.96, headR * .75); }
  else {
    x.beginPath(); x.arc(0, headY - headR * .15, headR * 1.02, Math.PI * 1.02, Math.PI * 1.98); x.closePath(); x.fill();
    if (s > 30) { x.fillStyle = "#1a1410"; x.beginPath(); x.arc(-headR * .38, headY + headR * .1, headR * .12, 0, TAU); x.arc(headR * .38, headY + headR * .1, headR * .12, 0, TAU); x.fill(); }
  }
  x.restore();
}

// The kicker's pose and spot on the pitch at time t.
function kickerAt(k, t) {
  const run = seg(t, .45, 1.5);
  let X = lerp(-2.1, -.45, easeIO(run)), Z = lerp(14.3, 11.25, easeIO(run));
  const ph = (t - .45) * 10.5;
  let legs: any[] = [{ a: .06 }, { a: .06 }], arms: any[] = [{ a: .18, b: -.2 }, { a: .18, b: -.2 }], rot = 0, lift = 0, crouch = 0;
  if (t > .45 && t < 1.45) {
    legs = [{ a: .05, fold: Math.max(0, Math.sin(ph)) }, { a: .05, fold: Math.max(0, -Math.sin(ph)) }];
    arms = [{ a: .3 + .25 * Math.sin(ph), b: -.5 }, { a: .3 - .25 * Math.sin(ph), b: -.5 }];
    lift = Math.abs(Math.sin(ph)) * .05;
  } else if (t >= 1.45 && t < 2.3) {
    const back = seg(t, 1.45, STRIKE), thru = seg(t, STRIKE, STRIKE + .16);
    legs = [{ a: .1, k: -.05 }, { a: .02 + .25 * thru, fold: 1.2 * back * (1 - thru) + .8 * thru }];
    arms = [{ a: .9 + .4 * back, b: -.3 }, { a: .5 + .3 * back, b: -.2 }];
    rot = -.12 * back * (1 - .5 * thru);
    X += .1 * thru; Z -= .3 * thru;
  } else if (t >= 2.3) {
    const r = seg(t, 2.3, 2.6);
    if (k.out === "goal") {   // arms up, a few jumps
      arms = [{ a: lerp(.5, 2.75, r), b: .1 }, { a: lerp(.5, 2.75, r), b: .1 }];
      lift = t < 3.9 ? Math.abs(Math.sin((t - 2.4) * 6.5)) * .22 * r : 0;
      legs = [{ a: .12 }, { a: .12 }];
    } else {                  // hands on head
      arms = [{ a: lerp(.5, 2.55, r), b: lerp(0, 2.3, r) }, { a: lerp(.5, 2.55, r), b: lerp(0, 2.3, r) }];
      crouch = .15 * r; legs = [{ a: .08 }, { a: .08 }];
    }
    X += .1; Z -= .3;
  }
  return { X, Z, pose: { view: "back", legs, arms, rot, lift, crouch } };
}

// The keeper on the line: ready, then the dive, down on the grass, back up.
function keeperAt(k, t) {
  const start = STRIKE - .05, end = k.dur > 1 ? STRIKE + .5 : impactAt(k) + .06;
  const d = easeOut(seg(t, start, end));
  const up = seg(t, 4.3, 4.95);
  const reach = k.out === "goal" && k.dir * k.tx < 0 ? 2.3 : clamp(Math.abs(k.tx) - .6, 1.4, 2.7);
  const sway = Math.sin(t * 3.2) * .22 * (1 - d);
  let X = sway + k.dir * reach * d, rot = k.dir * (k.high ? 1.2 : 1.42) * d * (1 - up);
  const flight = Math.sin(Math.PI * Math.min(1, d * 1.02)) * (k.high ? 1.15 : .35);
  const drop = .8 * Math.sin(Math.abs(rot)) - flight;
  const hop = d === 0 ? Math.abs(Math.sin(t * 3.2)) * .06 : 0;
  const ready = 1 - Math.max(d, 0);
  const arms = d > 0 && up < 1
    ? [{ a: lerp(1, 2.9, d), b: 0 }, { a: lerp(1, 2.9, d), b: 0 }]
    : [{ a: 1.0, b: .35 }, { a: 1.0, b: .35 }];
  const legs = d > 0 && up < 1 ? [{ a: .12 }, { a: .18 }] : [{ a: .26, k: -.2 }, { a: .26, k: -.2 }];
  return { X, Z: .25, pose: { view: "front", legs, arms, rot, drop: d > 0 ? drop * (1 - up) : -hop, crouch: .35 * ready } };
}

// Stands, banner, boards and pitch for one team at one size, drawn once and reused.
const backdrops = new Map();
function backdrop(L, W, H, dpr) {
  const key = `${L.team.id}|${W}|${H}|${dpr}`;
  if (backdrops.has(key)) return backdrops.get(key);
  if (backdrops.size > 24) backdrops.clear();
  const c = document.createElement("canvas"); c.width = W * dpr; c.height = H * dpr;
  const x = c.getContext("2d"); x.scale(dpr * W / 800, dpr * H / 400);
  // roof and stands
  const g = x.createLinearGradient(0, 0, 0, 190); g.addColorStop(0, shade(L.base, .78)); g.addColorStop(1, shade(L.base, .5));
  x.fillStyle = g; x.fillRect(0, 0, 800, 230);
  x.fillStyle = "rgba(255,255,255,.08)"; for (let i = 0; i < 9; i++) x.fillRect(40 + i * 90, 0, 3, 14);   // roof girders
  x.fillStyle = shade(L.base, .85); x.fillRect(0, 0, 800, 14);
  const R = rng(+L.team.id || 7);
  const crowd = [L.p, L.p, L.a, "#f3f3f3", L.p, shade(L.base, .2), "#2b2f36"];
  const tier = (y0, y1, size) => {
    for (let y = y0; y < y1; y += size * 2.4) {
      x.fillStyle = shade(L.base, .38 + ((y / size) % 2 ? .06 : 0)); x.fillRect(0, y + size * .9, 800, size * 1.1);
      for (let px = R() * size; px < 800; px += size * (1.7 + R() * .9)) {
        x.fillStyle = crowd[Math.floor(R() * crowd.length)];
        x.fillRect(px, y + size * .2, size * 1.1, size * 1.3);
        x.fillStyle = R() < .5 ? "#d6a27e" : "#8a5a3c"; x.fillRect(px + size * .15, y - size * .55, size * .8, size * .8);
      }
    }
  };
  tier(20, 82, 3.2);
  // the banner across the front of the upper tier
  x.fillStyle = L.base; x.fillRect(0, 84, 800, 24); x.fillStyle = L.a; x.fillRect(0, 84, 800, 2); x.fillRect(0, 106, 800, 2);
  x.fillStyle = L.bannerText; x.font = `800 17px "Sofia Sans Condensed", "Arial Narrow", sans-serif`; x.textBaseline = "middle"; x.textAlign = "center";
  const nm = L.team.name.toUpperCase();
  for (let cx = 130; cx < 800; cx += 270) x.fillText(nm, cx, 97);
  tier(112, 194, 3.8);
  // pitch: mown bands from the boards to the camera
  const yAt = Z => P(CAM, 0, 0, Z)[1];
  for (let Z = -3, i = 0; Z < 23; Z += 2.2, i++) {
    x.fillStyle = i % 2 ? "#3f9147" : "#367f3e";
    x.fillRect(0, yAt(Z), 800, yAt(Math.min(23.5, Z + 2.2)) - yAt(Z) + 1);
  }
  // lines: goal line, six-yard box, penalty box sides, the spot
  x.strokeStyle = "rgba(245,248,240,.9)"; x.lineCap = "round";
  const line = (a: number[], b: number[], w: number) => { const p = P(CAM, a[0], a[1], a[2]), q = P(CAM, b[0], b[1], b[2]); x.lineWidth = w; x.beginPath(); x.moveTo(p[0], p[1]); x.lineTo(q[0], q[1]); x.stroke(); };
  line([-40, 0, 0], [40, 0, 0], 2);
  line([-9.16, 0, 0], [-9.16, 0, 5.5], 2.2); line([9.16, 0, 0], [9.16, 0, 5.5], 2.2); line([-9.16, 0, 5.5], [9.16, 0, 5.5], 2.4);
  line([-20.16, 0, 0], [-20.16, 0, 16.5], 3); line([20.16, 0, 0], [20.16, 0, 16.5], 3);
  const sp = P(CAM, 0, 0, 11); x.fillStyle = "rgba(245,248,240,.95)"; x.beginPath(); x.ellipse(sp[0], sp[1], 6, 2.6, 0, 0, TAU); x.fill();
  backdrops.set(key, c);
  return c;
}

function drawBoards(x, L, T) {
  // LED boards behind the goal, scrolling
  const y0 = 196, h = 27;
  x.fillStyle = shade(L.base, .2); x.fillRect(0, y0, 800, h);
  x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(0, y0 + h - 3, 800, 3);
  x.save(); x.beginPath(); x.rect(0, y0, 800, h); x.clip();
  const msg = `HALFTIME  •  PENALTY CHALLENGE  •  ${L.team.name.toUpperCase()}  •  `;
  x.font = `800 15px "Sofia Sans Condensed", "Arial Narrow", sans-serif`; x.textBaseline = "middle"; x.textAlign = "left";
  const w = x.measureText(msg).width || 400, off = (T * 42) % w;
  x.fillStyle = L.bannerText === "#111" ? "#fff" : L.bannerText;
  for (let px = -off; px < 800; px += w) x.fillText(msg, px, y0 + h / 2 + 1);
  if (L.img.complete && L.img.naturalWidth) for (let px = -off + w - 22; px < 800; px += w) x.drawImage(L.img, px, y0 + 4, 19, 19);
  x.restore();
}

function drawNet(x, c, bx, by, B) {
  const back = -1.8, topBack = 2.2;
  const disp = (X, Y) => B * Math.exp(-((X - bx) ** 2 + (Y - by) ** 2) / .7);
  const pt = (X, Y, Z) => P(c, X, Y, Z);
  x.strokeStyle = "rgba(240,244,240,.55)"; x.lineWidth = Math.max(.6, c.f / 1082);
  const path = pts => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1])); x.stroke(); };
  // verticals: crossbar -> back top -> down the back
  for (let X = -3.66; X <= 3.661; X += .366) {
    const pts = [];
    for (let u = 0; u <= 1.001; u += .2) pts.push(pt(X, lerp(2.44, topBack, u), lerp(0, back, u) - disp(X, topBack) * u));
    for (let Y = topBack; Y >= -.001; Y -= .2) pts.push(pt(X, Y, back - disp(X, Y)));
    path(pts);
  }
  // horizontals around the back and sides
  for (let Y = 0; Y <= topBack + .001; Y += .275) {
    const pts = [pt(-3.66, Y, 0)];
    for (let X = -3.66; X <= 3.661; X += .25) pts.push(pt(X, Y, back - disp(X, Y)));
    pts.push(pt(3.66, Y, 0));
    path(pts);
  }
  // roof lines
  for (let u = .25; u < 1; u += .25) { const Z = lerp(0, back, u), Y = lerp(2.44, topBack, u); path([pt(-3.66, Y, Z), pt(3.66, Y, Z)]); }
}

function drawFrame(x, c, flash) {
  const lp = P(c, -3.66, 0, 0), rp = P(c, 3.66, 0, 0), lt = P(c, -3.66, 2.44, 0), rt = P(c, 3.66, 2.44, 0);
  const w = Math.max(1.5, .12 * lp[2]);
  x.lineCap = "square"; x.strokeStyle = "#f7f7f2"; x.lineWidth = w;
  x.beginPath(); x.moveTo(lp[0], lp[1]); x.lineTo(lt[0], lt[1]); x.lineTo(rt[0], rt[1]); x.lineTo(rp[0], rp[1]); x.stroke();
  if (flash > 0) { x.save(); x.globalAlpha = flash; x.strokeStyle = "#fff8b0"; x.lineWidth = w * 3; x.shadowColor = "#fff6a0"; x.shadowBlur = 18; x.beginPath(); x.moveTo(rp[0], rp[1]); x.lineTo(rt[0], rt[1]); x.stroke(); x.restore(); }
}

function shadowAt(x, c, X, Z, r, lift) {
  const p = P(c, X, 0, Z); const k = 1 - Math.min(.7, lift * .25);
  x.fillStyle = `rgba(10,30,12,${.32 * k})`; x.beginPath(); x.ellipse(p[0], p[1], r * p[2] * k, r * .32 * p[2] * k + .4, 0, 0, TAU); x.fill();
}

function drawFull(cv, team, ms) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const x = cv.getContext("2d"), L = look(team), T = ms / 1000, C = clockAt(ms), k = C.k, t = C.t;
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.clearRect(0, 0, cv.width, cv.height);
  x.drawImage(backdrop(L, W, H, dpr), 0, 0);
  x.setTransform(dpr * W / 800, 0, 0, dpr * H / 400, 0, 0);
  // the crowd jumps for a goal
  const cheer = k.out === "goal" && t > impactAt(k) && t < impactAt(k) + 2.2;
  if (cheer) { x.fillStyle = "rgba(255,255,255,.06)"; x.fillRect(0, 14, 800, 168); }
  drawBoards(x, L, T);
  const b = ballAt(k, t);
  const kp = keeperAt(k, t), kk = kickerAt(k, t);
  drawNet(x, CAM, b.X, b.Y, netBulge(k, t));
  const drawB = () => { const p = P(CAM, b.X, b.Y, b.Z); shadowAt(x, CAM, b.X, b.Z, .13, b.Y); drawBall(x, p[0], p[1], Math.max(1.6, .11 * p[2]), b.spin); };
  if (b.Z < 0) drawB();
  const flash = k.out === "post" ? Math.max(0, 1 - (t - impactAt(k)) / .35) * (t >= impactAt(k) ? 1 : 0) : 0;
  drawFrame(x, CAM, flash);
  // keeper
  { const g = P(CAM, kp.X, 0, kp.Z); shadowAt(x, CAM, kp.X, kp.Z, .45, 0); person(x, L, g[0], g[1], g[2], { ...kp.pose, skin: "#a8734f", hair: "#1c140e" }); }
  if (b.Z >= 0 && b.Z < 11.3) drawB();
  // kicker
  { const g = P(CAM, kk.X, 0, kk.Z); shadowAt(x, CAM, kk.X, kk.Z, .38, kk.pose.lift); person(x, L, g[0], g[1], g[2], kk.pose); }
  if (b.Z >= 11.3) drawB();
  // the scoreboard
  x.save();
  x.fillStyle = "rgba(8,12,10,.78)"; rr(x, 596, 22, 188, 62, 8); x.fill();
  x.fillStyle = L.base; rr(x, 596, 22, 188, 20, [8, 8, 0, 0]); x.fill();
  x.fillStyle = L.bannerText; x.font = `800 13px "Sofia Sans Condensed", "Arial Narrow", sans-serif`; x.textAlign = "left"; x.textBaseline = "middle";
  x.fillText(`${L.team.abbr} PENALTY CHALLENGE`, 606, 32.5);
  C.marks.forEach((m, i) => {
    const cx = 612 + i * 22, cy = 58;
    x.beginPath(); x.arc(cx, cy, 7.5, 0, TAU);
    if (m === null) { x.strokeStyle = "rgba(255,255,255,.4)"; x.lineWidth = 1.5; x.stroke(); }
    else { x.fillStyle = m ? "#3fcf6e" : "#ff5a5f"; x.fill(); x.strokeStyle = "#0c120e"; x.lineWidth = 2; x.beginPath();
      if (m) { x.moveTo(cx - 3.5, cy); x.lineTo(cx - 1, cy + 3); x.lineTo(cx + 4, cy - 3); } else { x.moveTo(cx - 3, cy - 3); x.lineTo(cx + 3, cy + 3); x.moveTo(cx + 3, cy - 3); x.lineTo(cx - 3, cy + 3); } x.stroke(); }
    if (i === C.ki) { x.strokeStyle = "#fff"; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, 10, 0, TAU); x.stroke(); }
  });
  x.fillStyle = "#fff"; x.font = `700 15px "Barlow Condensed", "Arial Narrow", sans-serif`; x.textAlign = "right";
  x.fillText(`${C.goals}–${C.misses}`, 774, 58);
  x.restore();
  // the call
  const sa = t - impactAt(k);
  if (sa > 0 && sa < 2.6) {
    const pop = Math.min(1, sa / .18), fade = 1 - seg(sa, 2.1, 2.6);
    x.save(); x.globalAlpha = fade; x.translate(400, 92); x.scale(.6 + .4 * easeOut(pop), .6 + .4 * easeOut(pop));
    x.font = `800 54px "Sofia Sans Condensed", "Arial Narrow", sans-serif`; x.textAlign = "center"; x.textBaseline = "middle";
    x.lineJoin = "round"; x.lineWidth = 9; x.strokeStyle = shade(L.base, .5); x.strokeText(k.say, 0, 0);
    x.fillStyle = k.out === "goal" ? "#ffffff" : "#ffd9d9"; x.fillText(k.say, 0, 0);
    x.restore();
  }
  // between kicks: a quick dip to reset
  const dip = Math.max(seg(t, KT - .45, KT), 1 - seg(t, 0, .35));
  if (dip > 0) { x.fillStyle = `rgba(4,8,5,${.55 * dip})`; x.fillRect(0, 0, 800, 400); }
}

// The 38px card strip: the club's colours behind a small goal, the keeper and the ball. Same clock as the sheet.
function drawCompact(cv, team, ms) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const x = cv.getContext("2d"), L = look(team), C = clockAt(ms), k = C.k, t = C.t;
  x.setTransform(dpr, 0, 0, dpr, 0, 0);
  const cam = { zc: 24, h: 3.5, f: 230, hz: 0, cx: W - 64 };
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, shade(L.base, .35)); g.addColorStop(1, shade(L.base, .65));
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const R = rng(+team.id || 3); const crowd = [L.p, L.a, "#eee", L.p];
  for (let y = 3; y < 22; y += 4.5) for (let px = 120 + R() * 4; px < W; px += 4 + R() * 3) { x.fillStyle = crowd[Math.floor(R() * 4)]; x.globalAlpha = .55; x.fillRect(px, y, 2.2, 2.6); }
  x.globalAlpha = 1;
  const gy = P(cam, 0, 0, 0)[1];
  x.fillStyle = shade(L.base, .15); x.fillRect(110, gy - 7, W, 5);   // board
  for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? "#3f9147" : "#367f3e"; const y0 = gy - 2 + i * 1.6; x.fillRect(0, y0, W, 1.7); }
  x.fillStyle = "#367f3e"; x.fillRect(0, gy + 7, W, H);
  x.fillStyle = "rgba(0,0,0,.35)"; x.fillRect(0, 0, 118, H);   // behind the HALFTIME label
  const b = ballAt(k, t), kp = keeperAt(k, t);
  drawNet(x, cam, b.X, b.Y, netBulge(k, t));
  const drawB = () => { const p = P(cam, b.X, b.Y, b.Z); if (p[1] < H + 3) drawBall(x, p[0], p[1], Math.max(1.8, .11 * p[2] * 1.6), b.spin); };
  if (b.Z < 0) drawB();
  const flash = k.out === "post" && t >= impactAt(k) ? Math.max(0, 1 - (t - impactAt(k)) / .35) : 0;
  drawFrame(x, cam, flash);
  { const p = P(cam, kp.X, 0, kp.Z); person(x, L, p[0], p[1], p[2], { ...kp.pose, skin: "#a8734f", hair: "#1c140e" }); }
  if (b.Z >= 0) drawB();
  const sa = t - impactAt(k), calling = sa > 0 && sa < 2.4;
  x.font = `800 13px "Sofia Sans Condensed", "Arial Narrow", sans-serif`;
  // On a narrow card the call needs the crest's room: the crest steps aside while it shows.
  const roomy = !calling || cam.cx - 44 - x.measureText(k.say).width > 152;
  if (roomy && L.img.complete && L.img.naturalWidth) { x.fillStyle = "#fff"; x.beginPath(); x.arc(134, H / 2, 12, 0, TAU); x.fill(); x.drawImage(L.img, 125, H / 2 - 9, 18, 18); }
  if (calling) {
    x.globalAlpha = 1 - seg(sa, 2, 2.4);
    x.textAlign = "right"; x.textBaseline = "middle";
    x.lineWidth = 3; x.strokeStyle = "rgba(0,0,0,.6)"; x.strokeText(k.say, cam.cx - 44, H / 2); x.fillStyle = "#fff"; x.fillText(k.say, cam.cx - 44, H / 2);
    x.globalAlpha = 1;
  }
  const dip = Math.max(seg(t, KT - .45, KT), 1 - seg(t, 0, .35));
  if (dip > 0) { x.fillStyle = `rgba(4,8,5,${.45 * dip})`; x.fillRect(118, 0, W, H); }
}

const STILL = 2 * KT * 1000 + (impactAt(KICKS[2]) + .25) * 1000;   // the top-corner goal

// Canvas text needs the web fonts: drop the cached backdrops once they're in.
if (typeof document !== 'undefined' && document.fonts) document.fonts.ready.then(() => backdrops.clear());

const HalftimeShow: React.FC<{ home: Team; variant: 'full' | 'compact' }> = ({ home, variant }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const { id, name, abbreviation, shortName, color, altColor, logo } = home;
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const team = toShowTeam({ id, name, abbreviation, shortName, color, altColor, logo } as Team);
    const draw = variant === 'full' ? drawFull : drawCompact;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      draw(c, team, STILL);
      // again once the crest and fonts have had time to load
      const t = setTimeout(() => draw(c, team, STILL), 800);
      return () => clearTimeout(t);
    }
    let raf = 0;
    const tick = (ts: number) => { draw(c, team, ts); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [id, name, abbreviation, shortName, color, altColor, logo, variant]);
  return <canvas ref={ref} aria-hidden="true" />;
};

export default HalftimeShow;
