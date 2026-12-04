
import React, { useEffect, useRef } from 'react';
import { Team } from '../types';
import { getTeamColors } from '../utils/teamPalette';
import { mixHex, hexToRgba } from '../utils/color';

interface Props {
  variant: 'full' | 'compact';
  homeTeam: Team;
}

// Fixed "tailgate" tokens — constant across every matchup. Only the medallion
// glow, pennants, and ticker subtitle pull from the home team's own colors;
// everything else (lights, wood props, dusk ground) stays put so the show
// reads as one consistent identity no matter who's playing.
const INK = '#16110c';
const INK_2 = '#211a12';
const INK_3 = '#2b2118';
const CREAM = '#f3e9d6';
const AMBER = '#ffb648';
const AMBER_SOFT = '#ffe1a1';
const AMBER_DEEP = '#c97a12';
const LEATHER = '#7c4423';

interface Particle {
  x: number;
  y: number;
  size: number;
  born: number;
  life: number;
}

// Cache loaded team-logo images across mounts/remounts (modal open/close,
// GameCard re-renders) so the medallion doesn't re-fetch or flash blank.
const logoCache: Record<string, HTMLImageElement> = {};

const HalftimeShow: React.FC<Props> = ({ variant, homeTeam }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isFull = variant === 'full';
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dpr = Math.max(1, window.devicePixelRatio || 1);

    const { primary, secondary } = getTeamColors(homeTeam);
    const brandGlow = mixHex(primary, '#ffffff', 0.45);
    const brandDeep = mixHex(primary, '#000000', 0.32);

    let logo = logoCache[homeTeam.logo];
    if (!logo && homeTeam.logo) {
      logo = new Image();
      logo.src = homeTeam.logo;
      logoCache[homeTeam.logo] = logo;
    }

    const bulbCount = isFull ? 16 : 10;
    const pennantCount = isFull ? 14 : 0;
    const particles: Particle[] = [];
    let lastSpawn = -Infinity;
    let raf = 0;

    const dims = () => {
      const rect = canvas.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    };

    const resize = () => {
      const { w, h } = dims();
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const drawGround = (d: { w: number; h: number }) => {
      const grad = ctx.createLinearGradient(0, 0, 0, d.h);
      grad.addColorStop(0, '#1c150e');
      grad.addColorStop(0.55, INK);
      grad.addColorStop(1, '#0f0b07');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, d.w, d.h);

      const glow = ctx.createRadialGradient(d.w / 2, d.h * 0.4, 4, d.w / 2, d.h * 0.4, d.w * 0.5);
      glow.addColorStop(0, hexToRgba(primary, 0.18));
      glow.addColorStop(1, hexToRgba(primary, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, d.w, d.h);
    };

    const drawSkyline = (d: { w: number; h: number }, baseY: number) => {
      ctx.fillStyle = INK_2;
      const buildings = [
        [0.02, 0.35, 0.07], [0.11, 0.55, 0.05], [0.18, 0.28, 0.08],
        [0.74, 0.3, 0.08], [0.83, 0.5, 0.05], [0.91, 0.32, 0.08],
      ];
      buildings.forEach(([x, h, w]) => {
        const bw = d.w * w;
        const bh = baseY * h;
        ctx.fillRect(d.w * x, baseY - bh, bw, bh);
      });
      // Light-tower poles
      ctx.strokeStyle = INK_3;
      ctx.lineWidth = 2;
      [[0.145, 0.6], [0.865, 0.55]].forEach(([x, h]) => {
        const px = d.w * x;
        const py = baseY * (1 - h);
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, baseY - baseY * h * 1.15);
        ctx.stroke();
        ctx.fillStyle = AMBER_SOFT;
        ctx.beginPath();
        ctx.arc(px, baseY - baseY * h * 1.15, 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
    };

    const drawLights = (d: { w: number; h: number }, t: number) => {
      const y0 = d.h * 0.06;
      const margin = d.w * 0.05;
      const span = d.w - margin * 2;
      for (let i = 0; i < bulbCount; i++) {
        const p = i / (bulbCount - 1);
        const x = margin + span * p;
        const sag = Math.sin(p * Math.PI) * d.h * 0.05;
        const y = y0 + sag;
        const twinkle = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.8 + i * 0.9));
        ctx.beginPath();
        ctx.fillStyle = hexToRgba(AMBER, twinkle * 0.9);
        ctx.arc(x, y, Math.max(2.2, d.h * (isFull ? 0.012 : 0.05)) * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = AMBER_SOFT;
        ctx.globalAlpha = twinkle;
        ctx.arc(x, y, Math.max(1.4, d.h * (isFull ? 0.007 : 0.028)), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    };

    const drawPennants = (d: { w: number; h: number }) => {
      if (!pennantCount) return;
      const y0 = d.h * 0.16;
      const margin = d.w * 0.07;
      const span = d.w - margin * 2;
      const pw = span / pennantCount;
      for (let i = 0; i < pennantCount; i++) {
        const x = margin + i * pw;
        const ph = d.h * 0.05;
        ctx.fillStyle = i % 2 === 0 ? primary : secondary;
        ctx.beginPath();
        ctx.moveTo(x, y0);
        ctx.lineTo(x + pw * 0.7, y0);
        ctx.lineTo(x + pw * 0.35, y0 + ph);
        ctx.closePath();
        ctx.fill();
      }
    };

    const drawMedallion = (d: { w: number; h: number }, cx: number, cy: number, r: number) => {
      const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      grad.addColorStop(0, brandGlow);
      grad.addColorStop(0.55, primary);
      grad.addColorStop(1, brandDeep);
      ctx.save();
      ctx.shadowColor = hexToRgba(primary, 0.55);
      ctx.shadowBlur = r * 0.5;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (logo && logo.complete && logo.naturalWidth > 0) {
        const inner = r * 0.72;
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, inner, 0, Math.PI * 2);
        ctx.clip();
        ctx.drawImage(logo, cx - inner, cy - inner, inner * 2, inner * 2);
        ctx.restore();
      } else {
        ctx.fillStyle = CREAM;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `900 ${Math.round(r * 0.6)}px Oswald, -apple-system, sans-serif`;
        ctx.fillText(homeTeam.abbreviation, cx, cy);
      }

      ctx.save();
      ctx.setLineDash([r * 0.12, r * 0.1]);
      ctx.strokeStyle = hexToRgba(CREAM, 0.4);
      ctx.lineWidth = Math.max(1.5, r * 0.03);
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    // Lens-shaped football, seams + laces — replaces an earlier cooler icon
    // that read as an unclear brown box at this size (per design feedback).
    const drawFootball = (cx: number, cy: number, s: number) => {
      const sx = s;
      const sy = s * 0.74;
      const px = (x: number) => cx + x * sx;
      const py = (y: number) => cy + y * sy;

      ctx.save();
      ctx.fillStyle = LEATHER;
      ctx.beginPath();
      ctx.moveTo(px(-1), py(0));
      ctx.bezierCurveTo(px(-1), py(-0.643), px(-0.526), py(-1), px(0), py(-1));
      ctx.bezierCurveTo(px(0.526), py(-1), px(1), py(-0.643), px(1), py(0));
      ctx.bezierCurveTo(px(1), py(0.643), px(0.526), py(1), px(0), py(1));
      ctx.bezierCurveTo(px(-0.526), py(1), px(-1), py(0.643), px(-1), py(0));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = hexToRgba(CREAM, 0.85);
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.max(1.4, s * 0.07);
      ctx.beginPath();
      ctx.moveTo(px(-0.429), py(0));
      ctx.lineTo(px(0.429), py(0));
      ctx.stroke();

      ctx.lineWidth = Math.max(1.1, s * 0.055);
      [-0.25, 0, 0.25].forEach(xx => {
        ctx.beginPath();
        ctx.moveTo(px(xx), py(-0.184));
        ctx.lineTo(px(xx), py(0.184));
        ctx.stroke();
      });
      ctx.restore();
    };

    // Tapered glass, gradient-shaded amber, glass-toned handle, cloud foam
    // cap with bubbles, a shine streak and a couple of condensation marks —
    // deliberately generic (no can, no label) per the "no branded beer" rule.
    const drawMug = (cx: number, cy: number, s: number) => {
      const sx = s;
      const sy = s * 1.25;
      const px = (x: number) => cx + x * sx;
      const py = (y: number) => cy + y * sy;

      ctx.save();

      const grad = ctx.createLinearGradient(px(-0.55), 0, px(0.45), 0);
      grad.addColorStop(0, AMBER_SOFT);
      grad.addColorStop(0.55, AMBER);
      grad.addColorStop(1, AMBER_DEEP);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(px(-0.55), py(-0.4));
      ctx.lineTo(px(0.45), py(-0.4));
      ctx.lineTo(px(0.3), py(0.8));
      ctx.bezierCurveTo(px(0.3), py(0.888), px(0.21), py(0.96), px(0.1), py(0.96));
      ctx.lineTo(px(-0.2), py(0.96));
      ctx.bezierCurveTo(px(-0.31), py(0.96), px(-0.4), py(0.888), px(-0.4), py(0.8));
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = hexToRgba(AMBER_DEEP, 0.6);
      ctx.lineWidth = Math.max(1, s * 0.05);
      ctx.beginPath();
      ctx.moveTo(px(-0.55), py(-0.4));
      ctx.lineTo(px(0.45), py(-0.4));
      ctx.stroke();

      ctx.lineCap = 'round';
      const handlePath = () => {
        ctx.beginPath();
        ctx.moveTo(px(0.4), py(-0.2));
        ctx.bezierCurveTo(px(0.9), py(-0.28), px(1.0), py(0.24), px(0.55), py(0.44));
        ctx.bezierCurveTo(px(0.45), py(0.492), px(0.35), py(0.464), px(0.335), py(0.372));
      };
      handlePath();
      ctx.strokeStyle = AMBER_DEEP;
      ctx.lineWidth = Math.max(3, s * 0.23);
      ctx.stroke();
      handlePath();
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = Math.max(1.5, s * 0.105);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(CREAM, 0.22);
      ctx.lineWidth = Math.max(2, s * 0.13);
      ctx.beginPath();
      ctx.moveTo(px(-0.21), py(-0.24));
      ctx.lineTo(px(-0.15), py(0.76));
      ctx.stroke();

      ctx.fillStyle = hexToRgba(CREAM, 0.32);
      ctx.beginPath();
      ctx.ellipse(px(-0.25), py(0.24), s * 0.05, s * 0.08, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hexToRgba(CREAM, 0.28);
      ctx.beginPath();
      ctx.ellipse(px(0.075), py(0.56), s * 0.045, s * 0.07, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.moveTo(px(-0.6), py(-0.36));
      ctx.bezierCurveTo(px(-0.7), py(-0.36), px(-0.75), py(-0.48), px(-0.65), py(-0.56));
      ctx.bezierCurveTo(px(-0.7), py(-0.72), px(-0.45), py(-0.8), px(-0.35), py(-0.68));
      ctx.bezierCurveTo(px(-0.25), py(-0.84), px(0), py(-0.84), px(0.05), py(-0.68));
      ctx.bezierCurveTo(px(0.2), py(-0.8), px(0.4), py(-0.72), px(0.35), py(-0.56));
      ctx.bezierCurveTo(px(0.45), py(-0.48), px(0.4), py(-0.36), px(0.3), py(-0.36));
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = hexToRgba(AMBER_SOFT, 0.6);
      [[-0.375, -0.62, 0.05], [-0.1, -0.712, 0.04], [0.15, -0.6, 0.045]].forEach(([bx, by, br]) => {
        ctx.beginPath();
        ctx.arc(px(bx), py(by), s * br, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    };

    const spawnParticle = (d: { w: number; h: number }, cx: number, cy: number) => {
      particles.push({
        x: cx + (Math.random() - 0.5) * d.w * 0.05,
        y: cy,
        size: 2 + Math.random() * 2.5,
        born: performance.now(),
        life: 2600 + Math.random() * 1400,
      });
    };

    const drawParticles = (now: number, riseHeight: number) => {
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const age = now - p.born;
        if (age > p.life) {
          particles.splice(i, 1);
          continue;
        }
        const progress = age / p.life;
        const y = p.y - progress * riseHeight;
        const alpha = progress < 0.15 ? progress / 0.15 : 1 - (progress - 0.15) / 0.85;
        ctx.beginPath();
        ctx.fillStyle = hexToRgba(CREAM, Math.max(0, alpha) * 0.55);
        ctx.arc(p.x, y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawTicker = (d: { w: number; h: number }, t: number, barH: number) => {
      const y0 = d.h - barH;
      ctx.fillStyle = INK_2;
      ctx.fillRect(0, y0, d.w, barH);
      ctx.strokeStyle = INK_3;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.lineTo(d.w, y0);
      ctx.stroke();

      // Bulb-chase along the very bottom edge
      const dashLen = Math.max(6, d.h * 0.012);
      const gap = dashLen * 1.7;
      const offset = (t * 40) % (dashLen + gap);
      ctx.strokeStyle = AMBER;
      ctx.lineWidth = 3;
      ctx.setLineDash([dashLen, gap]);
      ctx.lineDashOffset = -offset;
      ctx.beginPath();
      ctx.moveTo(0, d.h - 1.5);
      ctx.lineTo(d.w, d.h - 1.5);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.textAlign = 'center';
      ctx.fillStyle = CREAM;
      ctx.font = `italic 900 ${Math.round(barH * 0.46)}px Oswald, -apple-system, sans-serif`;
      const wordY = isFull ? y0 + barH * 0.42 : d.h / 2 - (isFull ? 0 : 2);
      ctx.textBaseline = 'middle';
      ctx.fillText('HALFTIME', d.w / 2, wordY);

      if (isFull) {
        ctx.fillStyle = brandGlow;
        ctx.font = `600 ${Math.round(barH * 0.17)}px Oswald, -apple-system, sans-serif`;
        ctx.fillText(`${homeTeam.name.toUpperCase()} TAILGATE`, d.w / 2, y0 + barH * 0.76);
      }
    };

    const drawFull = (now: number, t: number) => {
      const d = dims();
      drawGround(d);
      const barH = Math.max(40, d.h * 0.16);
      drawSkyline(d, d.h - barH - d.h * 0.02);
      drawLights(d, t);
      drawPennants(d);

      const cx = d.w / 2;
      const cy = d.h * 0.48;
      const r = Math.min(d.w, d.h) * 0.16;
      drawFootball(cx - d.w * 0.22, cy + r * 0.15, r * 0.55);
      drawMug(cx + d.w * 0.22, cy + r * 0.15, r * 0.5);
      drawMedallion(d, cx, cy, r);

      if (!reduceMotion) {
        if (now - lastSpawn > 420) {
          spawnParticle(d, cx + d.w * 0.22, cy - r * 0.1);
          lastSpawn = now;
        }
        drawParticles(now, d.h * 0.35);
      }

      drawTicker(d, t, barH);
    };

    const drawCompact = (t: number) => {
      const d = dims();
      const grad = ctx.createLinearGradient(0, 0, d.w, 0);
      grad.addColorStop(0, mixHex(INK_2, primary, 0.14));
      grad.addColorStop(1, INK_2);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, d.w, d.h);

      drawLights(d, t);

      const r = d.h * 0.32;
      const cx = d.w * 0.13;
      const cy = d.h * 0.55;
      drawMedallion(d, cx, cy, r);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = CREAM;
      ctx.font = `italic 900 ${Math.round(d.h * 0.32)}px Oswald, -apple-system, sans-serif`;
      ctx.fillText('HALFTIME', cx + r + d.w * 0.04, cy);

      drawFootball(d.w - d.w * 0.09, d.h * 0.62, d.h * 0.16);
      drawMug(d.w - d.w * 0.17, d.h * 0.6, d.h * 0.15);
    };

    const draw = (now: number) => {
      const t = now / 1000;
      if (isFull) drawFull(now, t);
      else drawCompact(t);
      raf = requestAnimationFrame(draw);
    };

    if (reduceMotion) {
      if (isFull) drawFull(performance.now(), 0);
      else drawCompact(0);
      if (logo) logo.onload = () => { if (isFull) drawFull(performance.now(), 0); else drawCompact(0); };
    } else {
      raf = requestAnimationFrame(draw);
    }

    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [variant, homeTeam.abbreviation, homeTeam.logo, homeTeam.name]);

  return <canvas ref={canvasRef} aria-hidden="true" className="w-full h-full block" />;
};

export default HalftimeShow;
