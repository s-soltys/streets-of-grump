/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batches 05, 07, and 09: Super Power-Up Mode, Power HUD, Combat Craft & Atmosphere
 * using real game sprites and art for crisp Before/After Split-Wipe comparisons.
 */

import { HELD_WEAPON_FRAMES, HERO_V4_FRAMES } from '../data/spriteFrames';
import * as motion from '../systems/CombatMotion';
import { VISUAL_FLAG_BATCHES, type VisualFlagKey } from '../systems/VisualFlags';

const CELL = 120;
const DANNY_COLS = 10;
const SUPER_DANNY_COLS = 8;
const CORNER_COLS = 6;
const BOSS_EXT_COLS = 4;
const WEAPONS_COLS = 12;

const dannyImg = new Image();
const superDannyImg = new Image();
const brianImg = new Image();
const cornerImg = new Image();
const bossImg = new Image();
const weaponsImg = new Image();
const itemsImg = new Image();
const dannyPortImg = new Image();
const conePortImg = new Image();
const titleBgImg = new Image();
const cutsceneImg = new Image();
let assetsStarted = false;

export function ensurePreviewAssetsLoaded(): void {
  if (assetsStarted) return;
  assetsStarted = true;
  dannyImg.src = '../assets/sprites/hero-danny.png';
  superDannyImg.src = '../assets/sprites/super-danny.png';
  brianImg.src = '../assets/sprites/hero-brian.png';
  cornerImg.src = '../assets/sprites/enemy-corner.png';
  bossImg.src = '../assets/sprites/boss-conehead.png';
  weaponsImg.src = '../assets/sprites/held-weapons.png';
  itemsImg.src = '../assets/sprites/items.png';
  dannyPortImg.src = '../assets/art/portrait-danny-anim.png';
  conePortImg.src = '../assets/art/portrait-boss-conehead-anim.png';
  titleBgImg.src = '../assets/art/title-bg.png';
  cutsceneImg.src = '../assets/art/cutscene-intro.png';
}

function drawCell(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cols: number,
  frame: number,
  x: number,
  groundY: number,
  z = 0,
  facing: 1 | -1 = 1,
  angleDeg = 0,
  alpha = 1,
  cellW = CELL,
  cellH = CELL,
  footY = 114,
  pivotY = -34
): void {
  if (!img.complete || img.naturalWidth <= 0) return;
  const sx = (frame % cols) * cellW;
  const sy = Math.floor(frame / cols) * cellH;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(groundY - z));
  if (angleDeg !== 0) {
    if (pivotY !== 0) ctx.translate(0, pivotY);
    ctx.rotate((angleDeg * Math.PI) / 180);
    if (pivotY !== 0) ctx.translate(0, -pivotY);
  }
  ctx.scale(facing, 1);
  ctx.drawImage(img, sx, sy, cellW, cellH, -cellW / 2, -footY, cellW, cellH);
  ctx.restore();
}

function drawSuperWaveformMonitor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  variant: string,
  progress: number,
  label: string
): void {
  const bx = 10;
  const by = h - 42;
  const bw = w - 20;
  const bh = 36;
  ctx.fillStyle = '#070a14';
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = variant === 'off' ? '#475569' : variant === 'arena_drop' ? '#ffcf44' : '#48e0f0';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, bw, bh);

  const bins = 64;
  const midY = by + bh * 0.54;
  const barW = (bw - 12) / bins;
  for (let i = 0; i < bins; i++) {
    const u = i / bins;
    const raw =
      variant === 'arena_drop'
        ? (u < 0.25 ? 0.92 * Math.exp(-u * 2.5) : 0.72 * Math.exp(-(u - 0.25) * 2.1)) * (0.75 + 0.25 * Math.sin(u * 40))
        : variant === 'synth_surge'
          ? Math.min(1, (0.28 + u * 0.9) * Math.exp(-Math.max(0, u - 0.58) * 3.8) * (0.7 + 0.3 * Math.cos(u * 46)))
          : Math.exp(-u * 2.8) * (0.65 + 0.35 * Math.sin(u * 24));
    const amp = Math.max(1, Math.round(raw * (bh * 0.4)));
    ctx.fillStyle = u <= progress
      ? (variant === 'off' ? '#94a3b8' : variant === 'arena_drop' ? '#ffcf44' : '#48e0f0')
      : (variant === 'off' ? '#334155' : '#254a60');
    ctx.fillRect(Math.round(bx + 6 + i * barW), Math.round(midY - amp), Math.max(1, Math.floor(barW) - 1), amp * 2);
  }
  const headX = Math.round(bx + 6 + Math.min(1, Math.max(0, progress)) * (bw - 12));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(headX, by + 2, 1, bh - 4);
  ctx.font = 'bold 8px monospace';
  ctx.fillStyle = variant === 'off' ? '#cbd5e1' : '#ffcf44';
  ctx.fillText(label, bx + 6, by + 10);
}

function renderBatch09Preview(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  tSec: number,
  w: number,
  h: number,
  cx: number,
  groundY: number
): void {
  const half = tSec % 2;
  const u = (tSec % 4) / 4;

  if (flagKey === 'superCinema') {
    const active = u > 0.14 && u < 0.84;
    const isEclipse = variant === 'time_eclipse';
    const isOver = variant === 'neon_overdrive';
    if (active) {
      ctx.fillStyle = isOver ? 'rgba(11, 16, 44, 0.72)' : isEclipse ? 'rgba(5, 6, 14, 0.86)' : 'rgba(5, 6, 14, 0.74)';
      ctx.fillRect(0, 0, w, h);
      const barH = isEclipse ? 16 : 12;
      ctx.fillStyle = '#05060e';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
      ctx.fillStyle = isOver ? '#48e0f0' : '#ffcf44';
      ctx.fillRect(0, barH, w, 1);
      ctx.fillRect(0, h - barH - 1, w, 1);
      if (isEclipse && u > 0.18 && u < 0.34) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.fillRect(0, groundY - 46, w, 4);
      }
      if (isOver) {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 224, 240, 0.55)' : 'rgba(255, 207, 68, 0.55)';
          ctx.fillRect(0, 22 + i * 32 + ((tSec * 20) % 8), w, 2);
        }
      }
      ctx.fillStyle = 'rgba(255, 207, 68, 0.24)';
      ctx.fillRect(cx - 26, 0, 52, h);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.fillRect(cx - 6, 0, 12, h);
    }
    const slowX = cx + 68 + (active ? Math.sin(tSec * (isEclipse ? 1.2 : 2.2)) * 4 : Math.sin(tSec * 6) * 14);
    drawShadow(ctx, slowX, groundY);
    drawCell(ctx, cornerImg, CORNER_COLS, 0, slowX, groundY, 0, -1);
    drawShadow(ctx, cx - 24, groundY);
    drawCell(ctx, superDannyImg, SUPER_DANNY_COLS, Math.floor(tSec * 8) % SUPER_DANNY_COLS, cx - 24, groundY, 0, 1);
    return;
  }

  if (flagKey === 'superBlastStyle') {
    const firing = u > 0.2 && u < 0.85;
    const bx = 46;
    drawShadow(ctx, bx, groundY);
    drawShadow(ctx, cx + 22, groundY);
    drawShadow(ctx, cx + 92, groundY);
    if (firing) {
      if (variant === 'nova_storm') {
        for (let i = 0; i < 8; i++) {
          const px = 22 + i * 38;
          const pulse = 0.5 + 0.5 * Math.sin(tSec * 14 + i * 0.9);
          ctx.fillStyle = `rgba(72, 224, 240, ${0.28 + pulse * 0.26})`;
          ctx.fillRect(px - 12, 0, 24, h);
          ctx.fillStyle = '#ffcf44';
          ctx.fillRect(px - 4, 0, 8, h);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(px - 1, 0, 2, h);
        }
      } else {
        const beamH = variant === 'prism_cannon' ? 46 : 36;
        const my = groundY - 40;
        ctx.fillStyle = 'rgba(63, 169, 245, 0.45)';
        ctx.fillRect(bx + 18, my - beamH / 2, w - bx, beamH);
        ctx.fillStyle = 'rgba(72, 224, 240, 0.72)';
        ctx.fillRect(bx + 18, my - beamH * 0.3, w - bx, beamH * 0.6);
        ctx.fillStyle = '#ffcf44';
        ctx.fillRect(bx + 18, my - 7, w - bx, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(bx + 18, my - 2, w - bx, 4);
        for (let r = 0; r < 5; r++) {
          const rx = bx + 36 + (((tSec * 180 + r * 52) % (w - 80)));
          ctx.strokeStyle = r % 2 === 0 ? '#ffffff' : '#ffcf44';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(rx, my, 6, beamH * 0.55, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (variant === 'prism_cannon') {
          ctx.fillStyle = 'rgba(255, 207, 68, 0.45)';
          ctx.fillRect(bx + 18, groundY - 2, w - bx, 6);
        }
      }
    }
    drawCell(ctx, cornerImg, CORNER_COLS, firing ? 6 : 0, cx + 22, groundY, 0, -1);
    drawCell(ctx, cornerImg, CORNER_COLS, firing ? 6 : 0, cx + 92, groundY, 0, -1);
    drawCell(ctx, superDannyImg, SUPER_DANNY_COLS, firing ? Math.min(7, 2 + Math.floor(tSec * 8) % 5) : 0, bx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'superAuraStyle') {
    const hx = cx - 42 + ((tSec * 44) % 84);
    ctx.strokeStyle = '#ffcf44';
    ctx.fillStyle = 'rgba(255, 207, 68, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(hx, groundY + 2, 26 + Math.sin(tSec * 8) * 3, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCell(ctx, dannyImg, DANNY_COLS, HERO_V4_FRAMES.sprint[Math.floor(tSec * 10) % HERO_V4_FRAMES.sprint.length], hx - 16, groundY, 0, 1, 0, variant === 'star_sovereign' ? 0.5 : 0.34);
    if (variant === 'flame_stride') {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#f97316';
        ctx.fillRect(Math.round(hx - 14 - i * 16 - ((tSec * 30) % 10)), groundY - 2 - i * 2, 14, 4);
      }
    }
    drawShadow(ctx, hx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, HERO_V4_FRAMES.sprint[Math.floor(tSec * 12) % HERO_V4_FRAMES.sprint.length], hx, groundY, 0, 1);
    if (variant === 'star_sovereign') {
      for (let s = 0; s < 4; s++) {
        const ang = tSec * 4 + s * (Math.PI * 0.5);
        const sx = Math.round(hx + Math.cos(ang) * 28);
        const sy = Math.round(groundY - 46 + Math.sin(ang) * 14);
        ctx.fillStyle = s % 2 === 0 ? '#ffcf44' : '#48e0f0';
        ctx.fillRect(sx - 3, sy - 3, 6, 6);
      }
    } else {
      for (let m = 0; m < 4; m++) {
        ctx.fillStyle = m % 2 === 0 ? '#ffcf44' : '#ffffff';
        ctx.fillRect(Math.round(hx - 16 + m * 11), Math.round(groundY - 12 - ((tSec * 46 + m * 18) % 52)), 3, 3);
      }
    }
    return;
  }

  if (flagKey === 'superChargeCue') {
    const ct = Math.min(1, (half % 1.4) / 1.4);
    if (variant === 'pillar_build') {
      const pw = 10 + ct * 28;
      ctx.fillStyle = ct > 0.65 ? 'rgba(255, 207, 68, 0.36)' : 'rgba(72, 224, 240, 0.3)';
      ctx.fillRect(Math.round(cx - pw / 2), 0, Math.round(pw), groundY + 4);
    }
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 2, 34 - ct * 14, 12 - ct * 4, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (variant === 'converge_ring') {
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + tSec * 6;
        const rad = 42 - ct * 30;
        ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#48e0f0';
        ctx.fillRect(Math.round(cx + Math.cos(ang) * rad) - 2, Math.round(groundY - 36 + Math.sin(ang) * rad * 0.7) - 1, 5, 3);
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, superDannyImg, SUPER_DANNY_COLS, ct > 0.7 ? 1 : 0, cx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'throwImpactSpec') {
    const airborne = half < 1.15;
    const p = Math.min(1, half / 1.15);
    const ex = airborne ? cx - 64 + p * 124 : cx + 60;
    const z = airborne ? Math.round(Math.sin(p * Math.PI) * 52) : 0;
    const frame = airborne ? 30 + (Math.floor(half * 8) % 4) : 7;
    if (variant === 'bowling_shock' && airborne) {
      ctx.strokeStyle = '#48e0f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 26, groundY - z - 28);
      ctx.lineTo(ex - 12, groundY - z - 20);
      ctx.lineTo(ex - 26, groundY - z - 12);
      ctx.stroke();
    }
    if (!airborne) {
      const lp = (half - 1.15) / 0.85;
      if (variant === 'bowling_shock') {
        ctx.strokeStyle = `rgba(255, 207, 68, ${Math.max(0, 1 - lp)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ex, groundY + 1, 14 + lp * 38, 6 + lp * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (variant === 'skid_furrow') {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = `rgba(220, 228, 248, ${Math.max(0, 0.72 - lp)})`;
          ctx.beginPath();
          ctx.ellipse(ex - 12 - i * 12, groundY - 4 - i * 2, 10 + lp * 6, 5 + lp * 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    drawShadow(ctx, ex, groundY, z);
    drawCell(ctx, cornerImg, CORNER_COLS, frame, ex, groundY, z, 1);
    return;
  }

  if (flagKey === 'heroCapeFlow') {
    const hx = cx - 56 + (half / 2) * 112;
    const seq = HERO_V4_FRAMES.sprint;
    const fr = half < 1.2 ? seq[Math.floor(half * 12) % seq.length] : 20;
    if (variant === 'velocity_echo' && half < 1.2) {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = `rgba(72, 224, 240, ${0.42 - i * 0.12})`;
        ctx.fillRect(Math.round(hx - 18 - i * 12), groundY - 38 + i * 5, 18, 6);
      }
    }
    if (variant === 'hero_rim' && half >= 1.2) {
      drawCell(ctx, dannyImg, DANNY_COLS, fr, hx + 2, groundY, 0, 1, 0, 0.45);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.beginPath();
      ctx.ellipse(hx, groundY - 38, 22, 30, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawShadow(ctx, hx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, fr, hx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'bossPhaseSurge') {
    const burst = u > 0.2 && u < 0.75;
    const bp = burst ? (u - 0.2) / 0.55 : 0;
    if (burst) {
      if (variant === 'wrath_pillar') {
        const pw = Math.max(4, Math.round(44 * (1 - bp * 0.75)));
        ctx.fillStyle = `rgba(249, 115, 22, ${(1 - bp) * 0.65})`;
        ctx.fillRect(cx - pw / 2, 0, pw, groundY + 4);
      } else if (variant === 'crimson_shock') {
        ctx.strokeStyle = `rgba(249, 115, 22, ${1 - bp})`;
        ctx.fillStyle = `rgba(5, 6, 14, ${(1 - bp) * 0.5})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, groundY, 24 + bp * 64, 8 + bp * 20, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        for (let e = 0; e < 8; e++) {
          ctx.fillStyle = e % 2 === 0 ? '#ffffff' : '#f97316';
          ctx.fillRect(cx - 42 + e * 12, Math.round(groundY - 10 - bp * 68), 3, 6);
        }
      } else {
        ctx.strokeStyle = `rgba(249, 115, 22, ${1 - bp})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, groundY - 26, 20 + bp * 32, 20 + bp * 32, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, bossImg, BOSS_EXT_COLS, burst ? 7 : 0, cx, groundY, 0, -1, 0, 1, 160, 160, 152);
    return;
  }

  if (flagKey === 'weaponImpactBloom') {
    const hit = half > 0.35 && half < 0.95;
    const hp = hit ? (half - 0.35) / 0.6 : 0;
    drawShadow(ctx, cx - 28, groundY);
    drawShadow(ctx, cx + 28, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, hit ? 23 : 56, cx - 28, groundY, 0, 1);
    drawCell(ctx, weaponsImg, WEAPONS_COLS, HELD_WEAPON_FRAMES.hero_sword, cx - 8, groundY - 38, 0, 1, hit ? 64 : -18, 1, 60, 60, 48, 0);
    drawCell(ctx, cornerImg, CORNER_COLS, hit ? 6 : 0, cx + 28, groundY, 0, -1);
    if (hit) {
      if (variant === 'blade_flare') {
        ctx.fillStyle = `rgba(72, 224, 240, ${(1 - hp) * 0.85})`;
        ctx.fillRect(cx - 8, groundY - 40, 44, Math.max(2, Math.round(8 * (1 - hp))));
        ctx.fillStyle = `rgba(255, 255, 255, ${1 - hp})`;
        ctx.fillRect(cx - 2, groundY - 38, 32, 2);
      } else if (variant === 'steel_sparks') {
        for (let i = 0; i < 6; i++) {
          const ang = -0.9 + i * 0.36;
          ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#ffcf44';
          ctx.fillRect(Math.round(cx + 12 + Math.cos(ang) * hp * 36), Math.round(groundY - 38 + Math.sin(ang) * hp * 28), 5, 2);
        }
      } else {
        drawCross(ctx, cx + 10, groundY - 38, '#48e0f0', Math.round(9 * (1 - hp * 0.5)));
      }
    }
    return;
  }

  if (flagKey === 'neonHorizonPulse') {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#111830' : '#0d1328';
      ctx.fillRect(14 + i * 74, 22 + (i % 2) * 14, 58, groundY - 22 - (i % 2) * 14);
      if (variant === 'storefront_glow') {
        const a = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(tSec * 3.2 + i * 1.4));
        ctx.fillStyle = i % 2 === 0 ? `rgba(72, 224, 240, ${a})` : `rgba(255, 207, 68, ${a})`;
        ctx.fillRect(22 + i * 74, groundY - 62, 42, 28);
      } else if (variant === 'skyline_strobe') {
        const on = Math.sin(tSec * 5 + i * 1.1) > 0.35;
        ctx.fillStyle = on ? (i % 2 === 0 ? '#e63946' : '#48e0f0') : '#232c48';
        ctx.fillRect(42 + i * 74, 24 + (i % 2) * 14, 5, 5);
      }
    }
    drawShadow(ctx, cx - 24 + Math.sin(tSec * 2) * 20, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, HERO_V4_FRAMES.walk[Math.floor(tSec * 8) % HERO_V4_FRAMES.walk.length], cx - 24 + Math.sin(tSec * 2) * 20, groundY, 0, 1);
    return;
  }

  if (flagKey === 'ambientStageLife') {
    ctx.fillStyle = 'rgba(168, 220, 255, 0.24)';
    for (let i = 0; i < 10; i++) {
      ctx.fillRect(((i * 31 - tSec * 30) % w + w) % w, (i * 23 + tSec * 160) % groundY, 1, 9);
    }
    if (variant === 'city_drift') {
      for (let i = 0; i < 3; i++) {
        const wx = ((tSec * (32 + i * 10) + i * 110) % (w + 20)) - 10;
        ctx.fillStyle = 'rgba(155, 226, 255, 0.56)';
        ctx.fillRect(Math.round(wx), Math.round(52 + i * 26 + Math.sin(tSec * 2 + i) * 5), 14, 3);
      }
    } else if (variant === 'ember_motes') {
      for (let i = 0; i < 3; i++) {
        const ey = groundY - 12 - ((tSec * (26 + i * 8) + i * 32) % 88);
        ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#f97316';
        ctx.fillRect(Math.round(68 + i * 94 + Math.sin(tSec * 3 + i) * 6), Math.round(ey), 4, 4);
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, HERO_V4_FRAMES.idle[Math.floor(tSec * 4) % HERO_V4_FRAMES.idle.length], cx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'finisherZoomCut') {
    const ko = half > 0.4 && half < 1.25;
    const kp = ko ? (half - 0.4) / 0.85 : 0;
    const zoom = variant === 'snap_zoom' && ko ? 1 + 0.1 * Math.sin(kp * Math.PI) : 1;
    ctx.save();
    ctx.translate(cx, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -h / 2);
    drawStreet(ctx, w, h, groundY);
    if (variant === 'ko_freeze_cut' && ko) {
      ctx.fillStyle = `rgba(5, 6, 14, ${0.78 * (1 - kp * 0.4)})`;
      ctx.fillRect(0, 16, w, h - 32);
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(0, 16, w, 2);
      ctx.fillRect(0, h - 18, w, 2);
    }
    const pushX = ko ? Math.round(kp * 26) : 0;
    const bounceZ = ko ? Math.round(Math.sin(kp * Math.PI) * 18) : 0;
    drawShadow(ctx, cx - 28, groundY);
    drawShadow(ctx, cx + 28 + pushX, groundY, bounceZ);
    drawCell(ctx, dannyImg, DANNY_COLS, ko ? 20 : (half < 0.4 ? 19 : 8), cx - 28 + (ko ? 4 : 0), groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, ko ? 24 : 0, cx + 28 + pushX, groundY, bounceZ, -1);
    if (ko && kp < 0.65) drawCross(ctx, cx + 6 + pushX * 0.3, groundY - 40, '#ffcf44', Math.round(14 * (1 - kp)));
    ctx.restore();
    return;
  }

  if (flagKey === 'superAudioDrama') {
    const sg = groundY - 26;
    drawStreet(ctx, w, h - 42, sg);
    drawShadow(ctx, cx, sg);
    drawCell(ctx, superDannyImg, SUPER_DANNY_COLS, Math.floor(tSec * 7) % SUPER_DANNY_COLS, cx, sg, 0, 1);
    const label = variant === 'arena_drop' ? 'ARENA BASS DROP' : variant === 'synth_surge' ? 'SYNTH SURGE' : 'BASE SUPER MIX';
    drawSuperWaveformMonitor(ctx, w, h, variant, (half % 1.4) / 1.4, label);
    return;
  }

  if (flagKey === 'enemyPowerDisplay') {
    // Mini viewport comparing bottom-left slab vs clean underfoot bars + compact top header
    ctx.fillStyle = 'rgba(5, 6, 14, 0.9)';
    ctx.fillRect(0, 0, w, 28);
    ctx.fillStyle = '#3b4466';
    ctx.fillRect(0, 28, w, 1);
    if (dannyPortImg.complete && dannyPortImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(dannyPortImg, 0, 0, 96, 96, 4, 4, 20, 20);
    }
    ctx.fillStyle = '#ffd633';
    ctx.fillRect(28, 12, 72, 4);
    ctx.fillStyle = '#48e0f0';
    ctx.fillRect(28, 18, 72, 2);

    const pulseHp = 0.45 + 0.35 * Math.sin(tSec * 2.2);
    const dx = 68;
    const gx = cx - 4;
    const bx = cx + 82;
    drawShadow(ctx, dx, groundY - 12);
    drawShadow(ctx, gx, groundY - 12);
    drawShadow(ctx, bx, groundY - 12);
    drawCell(ctx, dannyImg, DANNY_COLS, u < 0.5 ? 17 : 8, dx, groundY - 12, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, 6, gx, groundY - 12, 0, -1);
    drawCell(ctx, bossImg, BOSS_EXT_COLS, 0, bx, groundY - 12, 0, -1, 0, 1, 160, 160, 152);

    if (variant === 'off') {
      ctx.fillStyle = 'rgba(7, 8, 18, 0.9)';
      ctx.fillRect(6, h - 34, 178, 28);
      ctx.strokeStyle = '#47527c';
      ctx.strokeRect(6, h - 34, 178, 28);
      ctx.fillStyle = '#ffb454';
      ctx.font = 'bold 8px monospace';
      ctx.fillText('CORNER PUNK', 32, h - 22);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(32, h - 16, Math.round(140 * pulseHp), 5);
    } else {
      // Compact top-right boss/enemy bar
      ctx.fillStyle = 'rgba(7, 8, 18, 0.92)';
      ctx.fillRect(w - 134, 4, 128, 21);
      ctx.strokeStyle = '#47527c';
      ctx.strokeRect(w - 134, 4, 128, 21);
      if (conePortImg.complete && conePortImg.naturalWidth > 0) {
        ctx.drawImage(conePortImg, 0, 0, 96, 96, w - 25, 6, 17, 17);
      }
      ctx.fillStyle = '#ffb454';
      ctx.font = 'bold 7px monospace';
      ctx.fillText(variant === 'underfoot_clean' ? 'CONEHEAD x3' : 'CORNER PUNK', w - 129, 12);
      ctx.fillStyle = variant === 'underfoot_clean' ? '#3be07e' : '#e63946';
      ctx.fillRect(w - 129, 16, Math.round(98 * pulseHp), 4);

      // Underfoot bars
      const gw = variant === 'underfoot_clean' ? 28 : 22;
      ctx.fillStyle = '#05060e';
      ctx.fillRect(gx - gw / 2 - 1, groundY - 6, gw + 2, variant === 'underfoot_clean' ? 5 : 4);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(gx - gw / 2, groundY - 5, Math.max(2, Math.round(gw * pulseHp)), variant === 'underfoot_clean' ? 3 : 2);
      if (variant === 'underfoot_clean') {
        ctx.fillStyle = '#05060e';
        ctx.fillRect(bx - 21, groundY - 6, 42, 5);
        ctx.fillStyle = '#3be07e';
        ctx.fillRect(bx - 20, groundY - 5, Math.round(40 * pulseHp), 3);
        for (let p = 0; p < 3; p++) {
          ctx.fillStyle = p < 2 ? '#48e0f0' : '#181d32';
          ctx.fillRect(bx - 8 + p * 6, groundY, 4, 2);
        }
      }
    }
    return;
  }

  // heroPowerHud (P102)
  const phase = u; // 0..0.33=1pip, 0.33..0.66=3pips ready, 0.66..1=Encore +25%
  const isEncore = phase >= 0.66;
  const isFull = phase >= 0.33 && !isEncore;
  const ratio = isEncore ? 1 - (phase - 0.66) / 0.34 : isFull ? 1 : 0.33 + phase * 1.1;
  ctx.fillStyle = 'rgba(5, 6, 14, 0.92)';
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = '#3b4466';
  ctx.fillRect(0, 46, w, 1);

  const pSize = variant === 'compact_crest' ? 28 : 34;
  ctx.strokeStyle = isEncore || isFull ? '#ffcf44' : '#48e0f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 6, pSize, pSize);
  if (dannyPortImg.complete && dannyPortImg.naturalWidth > 0) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(dannyPortImg, 0, 0, 96, 96, 8, 6, pSize, pSize);
  }
  ctx.fillStyle = '#ffd633';
  ctx.fillRect(52, 19, 130, 6);

  if (variant === 'off') {
    ctx.fillStyle = '#13172b';
    ctx.fillRect(52, 29, 130, 4);
    ctx.fillStyle = isEncore ? '#ffcf44' : isFull ? '#fff3a8' : '#48e0f0';
    ctx.fillRect(52, 29, Math.round(130 * ratio), 4);
  } else if (variant === 'power_gauge') {
    for (let i = 0; i < 3; i++) {
      const seg = Math.max(0, Math.min(1, ratio * 3 - i));
      const sx = 52 + i * 44;
      ctx.fillStyle = '#111528';
      ctx.fillRect(sx, 29, 41, 6);
      ctx.strokeStyle = isEncore || isFull ? '#ffcf44' : '#48e0f0';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx, 29, 41, 6);
      ctx.fillStyle = isEncore ? (Math.floor(tSec * 8) % 2 === 0 ? '#ffcf44' : '#48e0f0') : isFull ? '#ffcf44' : '#48e0f0';
      ctx.fillRect(sx + 1, 30, Math.round(39 * seg), 4);
    }
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = isEncore || isFull ? '#ffcf44' : '#48e0f0';
    ctx.fillText(isEncore ? 'PWR +25%' : isFull ? 'HOLD C' : 'LV1 SP', 194, 24);
  } else {
    for (let i = 0; i < 3; i++) {
      const lit = isEncore || ratio >= ((3 - i) / 3) - 0.01;
      ctx.fillStyle = lit ? (isEncore || isFull ? '#ffcf44' : '#48e0f0') : '#1a2036';
      ctx.fillRect(40, 8 + i * 10, 6, 7);
    }
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = isEncore || isFull ? '#ffcf44' : '#48e0f0';
    ctx.fillText(isEncore ? 'OVR!' : isFull ? 'MAX C' : 'SP', 194, 24);
  }

  drawShadow(ctx, cx, groundY - 4);
  if (isEncore) {
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, groundY - 2, 26, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawCell(ctx, dannyImg, DANNY_COLS, isEncore ? HERO_V4_FRAMES.sprint[Math.floor(tSec * 10) % HERO_V4_FRAMES.sprint.length] : 8, cx, groundY - 4, 0, 1);
  if (variant === 'compact_crest') {
    if (isEncore) {
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(cx - 14, groundY + 3, Math.max(2, Math.round(28 * ratio)), 3);
    } else {
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ratio >= (i + 1) / 3 - 0.01 ? (isFull ? '#ffcf44' : '#48e0f0') : '#1a2036';
        ctx.fillRect(cx - 13 + i * 10, groundY + 3, 8, 3);
      }
    }
  }
}

function drawStreet(ctx: CanvasRenderingContext2D, w: number, h: number, groundY: number): void {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#141c33';
  ctx.fillRect(0, groundY - 38, w, 26);
  ctx.fillStyle = '#1a223b';
  ctx.fillRect(0, groundY - 12, w, h - (groundY - 12));
  ctx.fillStyle = 'rgba(255, 207, 68, 0.25)';
  ctx.fillRect(0, groundY - 12, w, 1);
}

function drawShadow(ctx: CanvasRenderingContext2D, x: number, groundY: number, z = 0): void {
  ctx.fillStyle = 'rgba(5, 6, 14, 0.54)';
  ctx.beginPath();
  ctx.ellipse(Math.round(x), groundY + 2, Math.max(8, 17 - z * 0.14), 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCross(ctx: CanvasRenderingContext2D, x: number, y: number, col = '#ffcf44', sz = 10): void {
  ctx.fillStyle = '#05060e';
  ctx.fillRect(Math.round(x) - 2, Math.round(y) - sz, 4, sz * 2);
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x) - sz, Math.round(y) - 2, sz * 2, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6);
}

const combo = [185, 200, 300];
const attackNames = ['jab1', 'jab2', 'finisher'] as const;
// Reconstruct the unmodified clips at their registered rates. The proposed side
// samples the game's motion functions directly, including when seeking backwards.
function clip(seq: readonly number[], ms: number, fps: number): number {
  return seq[Math.min(seq.length - 1, Math.floor(ms * fps / 1000))];
}

function comboPreview(ctx: CanvasRenderingContext2D, mode: string, seconds: number, cx: number, ground: number): void {
  const dir = seconds % 4 < 2 ? 1 : -1;
  const ms = (seconds % 2) * 1000;
  const durations = combo;
  let elapsed = ms - 230;
  let i = 0;
  let x = cx - dir * 22;
  // Integrate the same exponential step decay as P55 at 60 Hz.
  for (; i < 3 && elapsed >= 0; i++) {
    const ticks = Math.min(durations[i], elapsed) * 0.06;
    const decay = Math.pow(0.015, 1 / 60);
    x += dir * [65, 95, 145][i] / 60 * (1 - decay ** ticks) / (1 - decay);
    if (elapsed < durations[i]) break;
    elapsed -= durations[i];
  }
  let frame = 8;
  let offset = 0;
  if (i < 3 && elapsed >= 0) {
    const p = elapsed / durations[i];
    const name = attackNames[i];
    const pose = mode !== 'off' ? motion.comboPose(name, p, [0.14, 0.16, 0.24][i], [0.66, 0.68, 0.7][i], i < 2, true, mode) : undefined;
    frame = pose?.frame ?? clip(HERO_V4_FRAMES[name], elapsed, [24, 22, 20][i]);
    offset = pose?.x ?? (i === 2 ? 7 : 4);
  }
  drawShadow(ctx, x, ground);
  drawCell(ctx, dannyImg, DANNY_COLS, frame, x + offset * dir, ground, 0, dir);
}

export function renderPitchPreviewFrame(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  tSec: number,
  w: number,
  h: number
): void {
  ensurePreviewAssetsLoaded();
  const groundY = Math.round(h - 24);
  const cx = Math.round(w * 0.5);
  const u = (tSec % 3.2) / 3.2;

  drawStreet(ctx, w, h, groundY);
  if (VISUAL_FLAG_BATCHES[flagKey] === 'batch-09') {
    renderBatch09Preview(ctx, flagKey, variant, tSec, w, h, cx, groundY);
    return;
  }
  if (VISUAL_FLAG_BATCHES[flagKey] === 'batch-07') {
    comboPreview(ctx, variant, tSec, cx, groundY);
    return;
  }

  if (flagKey === 'perfectEvadeDrama') {
    const rollP = Math.min(1, u / 0.55);
    const hx = cx - 48 + rollP * 92;
    if (variant !== 'off' && u > 0.25 && u < 0.72) {
      drawCell(ctx, dannyImg, DANNY_COLS, 41, cx - 10, groundY, 0, 1, 0, 0.35);
      if (variant === 'mirror_phantom' && u > 0.45) {
        for (let s = 0; s < 6; s++) {
          const ang = (s / 6) * Math.PI * 2;
          const dist = (u - 0.45) * 90;
          ctx.fillStyle = s % 2 === 0 ? '#48e0f0' : '#ffffff';
          ctx.fillRect(
            Math.round(cx - 10 + Math.cos(ang) * dist),
            Math.round(groundY - 34 + Math.sin(ang) * dist),
            4,
            4
          );
        }
      }
      if (variant === 'time_snap') {
        ctx.strokeStyle = '#48e0f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(hx, groundY - 28, 22 + (u - 0.25) * 50, 18 + (u - 0.25) * 40, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    drawShadow(ctx, cx - 64, groundY);
    drawCell(ctx, cornerImg, CORNER_COLS, 4, cx - 64, groundY, 0, 1);
    drawShadow(ctx, hx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, u < 0.55 ? 41 : 8, hx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'cutscenePanelMotion') {
    const panX = variant === 'slow_pan' ? Math.sin(tSec * 1.4) * 8 : Math.sin(tSec * 1.2) * 2;
    const panelH = Math.round(h * 0.58);
    ctx.fillStyle = '#090a14';
    ctx.fillRect(0, 0, w, h);
    if (cutsceneImg.complete && cutsceneImg.naturalWidth > 0) {
      const zoom = variant === 'slow_pan' ? 1.05 : 1;
      const dw = w * zoom;
      const dh = panelH * zoom;
      ctx.drawImage(cutsceneImg, (w - dw) / 2 + panX, (panelH - dh) / 2 + 8, dw, dh);
    }
    if (variant === 'slow_pan') {
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(0, 8, w, 1);
      ctx.fillRect(0, panelH + 8, w, 1);
    }
    // Dialogue box & speaking portrait
    ctx.fillStyle = '#101324';
    ctx.fillRect(10, panelH + 14, w - 20, h - panelH - 22);
    ctx.strokeStyle = '#5c6896';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, panelH + 14, w - 20, h - panelH - 22);

    const pulse = variant === 'speaker_pulse' && u < 0.25 ? 1 + (1 - u / 0.25) * 0.14 : 1;
    const sz = Math.round(42 * pulse);
    const px = 40;
    const py = panelH + 40;
    ctx.strokeStyle = variant === 'speaker_pulse' && u < 0.14 ? '#ffffff' : '#ffcf44';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - sz / 2 - 2, py - sz / 2 - 2, sz + 4, sz + 4);
    if (dannyPortImg.complete && dannyPortImg.naturalWidth > 0) {
      const frame = Math.floor(tSec * 6) % 3;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(dannyPortImg, frame * 96, 0, 96, 96, px - sz / 2, py - sz / 2, sz, sz);
    }
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 10px monospace';
    ctx.fillText('DANNY', 74, panelH + 34);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(74, panelH + 42, 110, 4);
    ctx.fillRect(74, panelH + 52, 82, 4);
    return;
  }

  if (flagKey === 'stageClearRankSlam') {
    ctx.fillStyle = '#0b0e1e';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#f5b942';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    drawShadow(ctx, cx - 56, groundY - 4);
    drawCell(ctx, dannyImg, DANNY_COLS, 28, cx - 56, groundY - 4, 0, 1);

    const bx = cx + 44;
    const by = Math.round(h * 0.48);
    if (variant === 'neon_halo') {
      const p = 1 + 0.18 * Math.sin(tSec * 6);
      ctx.strokeStyle = 'rgba(255, 207, 68, 0.72)';
      ctx.fillStyle = 'rgba(255, 207, 68, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(bx, by, 34 * p, 26 * p, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    const slamP = Math.min(1, u / 0.25);
    const scale = variant === 'stamp_slam' ? 1 + (1 - slamP) * 1.3 : 1 + (1 - slamP) * 0.6;
    ctx.save();
    ctx.translate(bx, by);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#0b0d18';
    ctx.fillRect(-24, -18, 48, 36);
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 2;
    ctx.strokeRect(-24, -18, 48, 36);
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('S', 0, 7);
    ctx.restore();
    ctx.textAlign = 'left';

    if (variant === 'stamp_slam' && u > 0.2 && u < 0.65) {
      const sp = (u - 0.2) / 0.45;
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        ctx.fillStyle = i % 3 === 0 ? '#ffcf44' : i % 3 === 1 ? '#ffffff' : '#48e0f0';
        ctx.fillRect(
          Math.round(bx + Math.cos(ang) * (20 + sp * 36)),
          Math.round(by + Math.sin(ang) * (16 + sp * 26)),
          4,
          2
        );
      }
    }
    return;
  }

  if (flagKey === 'bossSplashDrama') {
    ctx.fillStyle = '#090512';
    ctx.fillRect(0, 0, w, h);
    // Diagonal slash ribbon
    ctx.fillStyle = '#16050e';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.lineTo(w, h * 0.16);
    ctx.lineTo(w, h * 0.72);
    ctx.lineTo(0, h * 0.84);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.28);
    ctx.lineTo(w, h * 0.16);
    ctx.stroke();

    if (variant === 'diagonal_cut') {
      ctx.fillStyle = '#05060e';
      ctx.beginPath();
      ctx.moveTo(22, 16);
      ctx.lineTo(132, 16);
      ctx.lineTo(106, h - 16);
      ctx.lineTo(-4, h - 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(132, 16);
      ctx.lineTo(140, 16);
      ctx.lineTo(114, h - 16);
      ctx.lineTo(106, h - 16);
      ctx.closePath();
      ctx.fill();
    }

    const jitterX = variant === 'roar_shake' ? Math.sin(tSec * 52) * 1.8 : 0;
    const jitterY = variant === 'roar_shake' ? Math.cos(tSec * 64) * 1.3 : 0;
    const pulse = variant === 'roar_shake' ? 1 + 0.04 * Math.sin(tSec * 14) : 1;
    const psz = Math.round(68 * pulse);
    const px = 70 + jitterX;
    const py = h * 0.5 + jitterY;
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 2;
    ctx.strokeRect(px - psz / 2 - 2, py - psz / 2 - 2, psz + 4, psz + 4);
    if (conePortImg.complete && conePortImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(conePortImg, 288, 0, 96, 96, px - psz / 2, py - psz / 2, psz, psz);
    }
    ctx.fillStyle = '#ff4c4c';
    ctx.font = 'bold 9px monospace';
    ctx.fillText('BOSS CHALLENGER', 140, h * 0.4);
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 16px monospace';
    ctx.fillText('CONEHEAD', 140, h * 0.56);
    return;
  }

  if (flagKey === 'assistCallFlash') {
    drawShadow(ctx, cx - 54, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx - 54, groundY, 0, 1);
    const ax = cx + 26;
    if (u > 0.18 && u < 0.78) {
      const p = (u - 0.18) / 0.6;
      if (variant === 'accent_beam' && p < 0.45) {
        const bw = Math.round(28 * (1 - p / 0.45));
        ctx.fillStyle = 'rgba(72, 224, 240, 0.52)';
        ctx.fillRect(ax - bw / 2, 0, bw, groundY + 4);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
        ctx.fillRect(ax - Math.max(1, bw / 4), 0, Math.max(2, bw / 2), groundY + 4);
        ctx.strokeStyle = '#48e0f0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ax, groundY + 2, 18 + p * 44, 6 + p * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (variant === 'twin_echo') {
        drawCell(ctx, brianImg, 8, 28, ax - 18, groundY, 12 + p * 10, 1, 0, 0.42);
        drawCell(ctx, brianImg, 8, 28, ax - 32, groundY, 24 + p * 16, 1, 0, 0.25);
      }
      drawShadow(ctx, ax, groundY);
      drawCell(ctx, brianImg, 8, 28, ax, groundY, 0, 1);
    }
    return;
  }

  if (flagKey === 'guardClashSparks') {
    const isBreak = u > 0.5;
    drawShadow(ctx, cx - 34, groundY);
    drawShadow(ctx, cx + 32, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 18, cx - 34, groundY, 0, 1);
    drawCell(ctx, bossImg, 4, 7, cx + 32, groundY, 0, -1, 0, 1, 160, 160, 152);
    const ix = cx + 6;
    const iy = groundY - 40;
    if (variant !== 'off') {
      if (!isBreak && u > 0.12 && u < 0.4) {
        ctx.save();
        ctx.translate(ix, iy);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#48e0f0';
        ctx.fillRect(-14, -2, 28, 4);
        ctx.rotate(-Math.PI / 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-14, -2, 28, 4);
        ctx.restore();
      } else if (isBreak && u < 0.85) {
        const p = (u - 0.5) / 0.35;
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#ffffff';
          ctx.fillRect(Math.round(ix + Math.cos(ang) * p * 34), Math.round(iy + Math.sin(ang) * p * 26), 6, 2);
        }
        if (variant === 'knock_wave') {
          ctx.strokeStyle = '#ffcf44';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.ellipse(ix, iy, 10 + p * 38, 10 + p * 38, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    } else if (u > 0.12 && u < 0.35) {
      drawCross(ctx, ix, iy, '#99eeff', 7);
    }
    return;
  }

  if (flagKey === 'healPickupAura') {
    if (variant === 'soft_glow' && u > 0.2 && u < 0.85) {
      const p = (u - 0.2) / 0.65;
      ctx.strokeStyle = '#3be07e';
      ctx.fillStyle = 'rgba(59, 224, 126, 0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 2, 16 + p * 28, 6 + p * 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx, groundY, 0, 1);
    if (u < 0.3 && itemsImg.complete && itemsImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(itemsImg, 0, 0, 36, 36, cx + 18, groundY - 26, 24, 24);
    }
    if (variant === 'emerald_rise' && u > 0.2) {
      for (let i = 0; i < 6; i++) {
        const sy = groundY - 10 - ((tSec * 48 + i * 18) % 52);
        const sx = cx + (i - 2.5) * 9;
        ctx.fillStyle = i % 2 === 0 ? '#3be07e' : '#ffffff';
        ctx.fillRect(Math.round(sx), Math.round(sy), 3, 3);
      }
    }
    return;
  }

  if (flagKey === 'specialCastRipple') {
    if (variant === 'flash_frame' && u > 0.15 && u < 0.35) {
      ctx.fillStyle = 'rgba(5, 6, 14, 0.56)';
      ctx.fillRect(0, 0, w, h);
    }
    if (variant === 'bloom_ripple' && u > 0.12 && u < 0.78) {
      const p = (u - 0.12) / 0.66;
      for (let i = 0; i < 2; i++) {
        const rp = Math.max(0, p - i * 0.12);
        ctx.strokeStyle = i === 0 ? '#ffffff' : '#ffcf44';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx, groundY - 30, 18 + rp * 54, 12 + rp * 34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (let s = 0; s < 6; s++) {
        const ang = (s / 6) * Math.PI * 2;
        ctx.fillStyle = s % 2 === 0 ? '#ffcf44' : '#ffffff';
        ctx.fillRect(
          Math.round(cx + Math.cos(ang) * p * 44),
          Math.round(groundY - 30 + Math.sin(ang) * p * 32),
          4,
          2
        );
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, u < 0.5 ? 25 : 8, cx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'rainFloorRipples') {
    // Rain streaks across wet street
    ctx.fillStyle = 'rgba(168, 220, 255, 0.3)';
    for (let i = 0; i < 14; i++) {
      const rx = ((i * 29 - tSec * 36) % w + w) % w;
      const ry = ((i * 21 + tSec * 190) % groundY);
      ctx.fillRect(Math.round(rx), Math.round(ry), 1, 10);
    }
    if (variant === 'subtle_puddles') {
      for (let i = 0; i < 5; i++) {
        const cycle = (tSec * 0.8 + i * 0.21) % 1;
        ctx.strokeStyle = i % 2 === 0 ? `rgba(72, 224, 240, ${(1 - cycle) * 0.68})` : `rgba(255, 255, 255, ${(1 - cycle) * 0.6})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(38 + i * 58, groundY - 4 + (i % 2) * 10, 6 + cycle * 12, 2 + cycle * 4, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (variant === 'mist_shimmer') {
      for (let i = 0; i < 5; i++) {
        const a = 0.16 + 0.22 * (0.5 + 0.5 * Math.sin(tSec * 3 + i * 1.3));
        const sx = 24 + i * 58 + Math.sin(tSec + i) * 10;
        ctx.fillStyle = i % 2 === 0 ? `rgba(72, 224, 240, ${a})` : `rgba(255, 207, 68, ${a})`;
        ctx.fillRect(Math.round(sx), groundY - 6 + (i % 2) * 12, 26, 2);
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, Math.floor(tSec * 10) % 8, cx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'heavyHitCameraKick') {
    const kickP = u > 0.28 && u < 0.52 ? 1 - (u - 0.28) / 0.24 : 0;
    const kickOx = variant !== 'off' ? Math.round(kickP * 8) : 0;
    const zoom = variant === 'punch_zoom' ? 1 + kickP * 0.045 : 1;
    ctx.save();
    ctx.translate(cx + kickOx, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-cx, -h / 2);
    drawStreet(ctx, w, h, groundY);
    drawShadow(ctx, cx - 26, groundY);
    drawShadow(ctx, cx + 28, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, u > 0.24 && u < 0.55 ? 20 : 8, cx - 26, groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, u > 0.28 && u < 0.62 ? 23 : 0, cx + 28, groundY, 0, -1);
    if (u > 0.28 && u < 0.45) drawCross(ctx, cx + 8, groundY - 40, '#ffcf44', 12);
    ctx.restore();
    return;
  }

  if (flagKey === 'titleBackdropAlive') {
    if (titleBgImg.complete && titleBgImg.naturalWidth > 0) {
      ctx.drawImage(titleBgImg, 0, 0, w, h);
    }
    if (variant === 'neon_breathe') {
      const a = 0.14 + 0.14 * (0.5 + 0.5 * Math.sin(tSec * 2.2));
      ctx.fillStyle = `rgba(72, 224, 240, ${a})`;
      ctx.fillRect(0, h * 0.44, w, 24);
    } else if (variant === 'spotlight_sweep') {
      const sway = Math.sin(tSec * 1.1) * 28;
      ctx.fillStyle = 'rgba(255, 207, 68, 0.14)';
      ctx.beginPath();
      ctx.moveTo(54, 0);
      ctx.lineTo(14 + sway, h);
      ctx.lineTo(94 + sway, h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(72, 224, 240, 0.14)';
      ctx.beginPath();
      ctx.moveTo(w - 54, 0);
      ctx.lineTo(w - 94 - sway, h);
      ctx.lineTo(w - 14 - sway, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(10, 11, 20, 0.86)';
    ctx.fillRect(cx - 56, h * 0.34, 112, 64);
    ctx.strokeStyle = '#454e72';
    ctx.strokeRect(cx - 56, h * 0.34, 112, 64);
    if (variant === 'neon_breathe') {
      ctx.fillStyle = 'rgba(255, 207, 68, 0.25)';
      ctx.fillRect(cx - 50, h * 0.34 + 8, 100, 16);
      ctx.strokeStyle = '#ffcf44';
      ctx.strokeRect(cx - 50, h * 0.34 + 8, 100, 16);
    }
    ctx.fillStyle = '#ffcf44';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('> 1P GAME', cx, h * 0.34 + 20);
    ctx.fillStyle = '#dce2f5';
    ctx.fillText('2P CO-OP', cx, h * 0.34 + 38);
    ctx.textAlign = 'left';
    drawShadow(ctx, 42, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, 42, groundY, 0, 1);
    return;
  }

  // knockdownDustWave
  const falling = u < 0.36;
  const ez = falling ? Math.round((1 - u / 0.36) * 44) : 0;
  drawShadow(ctx, cx, groundY, ez);
  drawCell(ctx, cornerImg, CORNER_COLS, falling ? 31 : 24, cx, groundY, ez, -1);
  if (!falling && u < 0.72) {
    const p = (u - 0.36) / 0.36;
    if (variant !== 'off') {
      ctx.strokeStyle = `rgba(255, 207, 68, ${1 - p})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 1, 16 + p * 34, 5 + p * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const dir = i === 0 ? -1 : 1;
        ctx.fillStyle = i === 1 ? '#ffcf44' : '#dbe2f4';
        ctx.fillRect(
          Math.round(cx + dir * (6 + i * 4 + p * 16)),
          Math.round(groundY - Math.sin(p * Math.PI) * (10 + i * 3)),
          3,
          3
        );
      }
    }
    if (variant === 'impact_flash' && p < 0.3) {
      ctx.fillStyle = '#05060e';
      ctx.fillRect(cx - 20, groundY - 2, 40, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 18, groundY - 1, 36, 3);
    }
  }
}

export function renderSplitComparison(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  variantLabel: string,
  splitRatio: number,
  tSec: number,
  w: number,
  h: number
): void {
  const splitX = Math.max(8, Math.min(w - 8, Math.round(w * splitRatio)));
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, 'off', tSec, w, h);
  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, variant, tSec, w, h);
  ctx.restore();

  ctx.fillStyle = '#05060e';
  ctx.fillRect(splitX - 1, 0, 3, h);
  ctx.fillStyle = '#ffcf44';
  ctx.fillRect(splitX, 0, 1, h);

  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = 'rgba(5, 6, 14, 0.78)';
  ctx.fillRect(4, 4, 46, 13);
  ctx.fillRect(w - 84, 4, 80, 13);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('BEFORE', 8, 13);
  ctx.fillStyle = '#48e0f0';
  ctx.fillText(variantLabel.slice(0, 12).toUpperCase(), w - 80, 13);
}
