/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batch 10 (P103-P114): Hero Supers, Scenes, Co-Op Link Cues, Boss Craft,
 * Pickups, and Race Turbo Feel using real game sprites and art.
 */

import { HERO_V3_FRAMES, HERO_V4_FRAMES } from '../data/spriteFrames';
import type { VisualFlagKey } from '../systems/VisualFlags';

const CELL = 120;
const DANNY_COLS = 10;
const HERO_COLS = 8;
const CORNER_COLS = 6;
const BOSS_COLS = 4;

const dannyImg = new Image();
const brianImg = new Image();
const arinImg = new Image();
const cornerImg = new Image();
const bossImg = new Image();
const itemsImg = new Image();
const dannyPortImg = new Image();
const brianPortImg = new Image();
const conePortImg = new Image();
const worldMapImg = new Image();
let assetsStarted = false;

export function ensurePreviewAssetsLoaded(): void {
  if (assetsStarted) return;
  assetsStarted = true;
  dannyImg.src = '../assets/sprites/hero-danny.png';
  brianImg.src = '../assets/sprites/hero-brian.png';
  arinImg.src = '../assets/sprites/hero-arin.png';
  cornerImg.src = '../assets/sprites/enemy-corner.png';
  bossImg.src = '../assets/sprites/boss-conehead.png';
  itemsImg.src = '../assets/sprites/items.png';
  dannyPortImg.src = '../assets/art/portrait-danny-anim.png';
  brianPortImg.src = '../assets/art/portrait-brian-anim.png';
  conePortImg.src = '../assets/art/portrait-boss-conehead-anim.png';
  worldMapImg.src = '../assets/art/world-map-bg.png';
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
  footY = 114
): void {
  if (!img.complete || img.naturalWidth <= 0) return;
  const sx = (frame % cols) * cellW;
  const sy = Math.floor(frame / cols) * cellH;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(x), Math.round(groundY - z));
  if (angleDeg !== 0) {
    ctx.translate(0, -34);
    ctx.rotate((angleDeg * Math.PI) / 180);
    ctx.translate(0, 34);
  }
  ctx.scale(facing, 1);
  ctx.drawImage(img, sx, sy, cellW, cellH, -cellW / 2, -footY, cellW, cellH);
  ctx.restore();
}

function drawCross(ctx: CanvasRenderingContext2D, x: number, y: number, col = '#ffcf44', sz = 10): void {
  ctx.fillStyle = '#05060e';
  ctx.fillRect(Math.round(x) - 2, Math.round(y) - sz, 4, sz * 2);
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x) - sz, Math.round(y) - 2, sz * 2, 4);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(Math.round(x) - 3, Math.round(y) - 3, 6, 6);
}

function drawSharedBeam(ctx: CanvasRenderingContext2D, bx: number, my: number, w: number, tSec: number): void {
  ctx.fillStyle = 'rgba(63, 169, 245, 0.42)';
  ctx.fillRect(bx + 18, my - 20, w - bx, 40);
  ctx.fillStyle = 'rgba(72, 224, 240, 0.72)';
  ctx.fillRect(bx + 18, my - 11, w - bx, 22);
  ctx.fillStyle = '#ffcf44';
  ctx.fillRect(bx + 18, my - 4, w - bx, 8);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + 18, my - 1, w - bx, 2);
  for (let r = 0; r < 4; r++) {
    const rx = bx + 30 + ((tSec * 170 + r * 58) % Math.max(40, w - bx - 30));
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(rx, my, 5, 22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBossWaveform(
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
  ctx.strokeStyle = variant === 'off' ? '#475569' : variant === 'sub_roar' ? '#e63946' : '#ffcf44';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx, by, bw, bh);

  const bins = 64;
  const midY = by + bh * 0.56;
  const barW = (bw - 12) / bins;
  for (let i = 0; i < bins; i++) {
    const u = i / bins;
    const raw =
      variant === 'sub_roar'
        ? Math.min(1, (0.95 * Math.exp(-u * 1.9) + 0.35 * Math.sin(u * 26) ** 2))
        : variant === 'arcade_sting'
          ? Math.min(1, (u < 0.22 ? 0.88 : 0.72 * Math.exp(-(u - 0.22) * 3.1)) * (0.65 + 0.35 * Math.abs(Math.sin(u * 48))))
          : Math.exp(-u * 2.6) * (0.6 + 0.4 * Math.sin(u * 20));
    const amp = Math.max(1, Math.round(raw * (bh * 0.38)));
    ctx.fillStyle = u <= progress
      ? (variant === 'off' ? '#94a3b8' : variant === 'sub_roar' ? '#e63946' : '#ffcf44')
      : (variant === 'off' ? '#334155' : '#2a223d');
    ctx.fillRect(Math.round(bx + 6 + i * barW), Math.round(midY - amp), Math.max(1, Math.floor(barW) - 1), amp * 2);
  }
  const headX = Math.round(bx + 6 + Math.min(1, Math.max(0, progress)) * (bw - 12));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(headX, by + 2, 1, bh - 4);
  ctx.font = 'bold 8px monospace';
  ctx.fillStyle = variant === 'off' ? '#cbd5e1' : variant === 'sub_roar' ? '#ff9aa2' : '#ffcf44';
  ctx.fillText(label, bx + 6, by + 10);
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
  const half = tSec % 2;
  const u = (tSec % 4) / 4;

  drawStreet(ctx, w, h, groundY);

  if (flagKey === 'brianSuperStyle') {
    const active = u > 0.16 && u < 0.86;
    const p = active ? (u - 0.16) / 0.7 : 0;
    const bx = 76;
    if (active && variant === 'shadow_eclipse') {
      ctx.fillStyle = 'rgba(10, 12, 32, 0.78)';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4; i++) {
        const sy = groundY - 62 + i * 16;
        const sx = Math.round((p * 1.4 - i * 0.12) * w) - 90;
        ctx.fillStyle = i % 2 === 0 ? '#48e0f0' : '#ffffff';
        ctx.fillRect(sx, sy, 130, 3);
      }
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(0, 10, w, 1);
      ctx.fillRect(0, h - 11, w, 1);
    } else if (active && variant === 'shuriken_vortex') {
      for (let i = 0; i < 6; i++) {
        const ang = tSec * 9 + (i / 6) * Math.PI * 2;
        const rad = 28 + Math.sin(p * Math.PI) * 52;
        const sx = Math.round(cx + Math.cos(ang) * rad);
        const sy = Math.round(groundY - 36 + Math.sin(ang) * rad * 0.42);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(tSec * 14 + i);
        ctx.fillStyle = i % 2 === 0 ? '#48e0f0' : '#c084fc';
        ctx.fillRect(-7, -2, 14, 4);
        ctx.fillRect(-2, -7, 4, 14);
        ctx.restore();
      }
    } else if (active) {
      drawSharedBeam(ctx, bx, groundY - 40, w, tSec);
    }
    drawShadow(ctx, cx + 64, groundY);
    drawCell(ctx, cornerImg, CORNER_COLS, active ? 6 : 0, cx + 64, groundY, 0, -1);
    drawShadow(ctx, variant === 'shuriken_vortex' ? cx : bx, groundY);
    drawCell(ctx, brianImg, HERO_COLS, active ? 25 : 8, variant === 'shuriken_vortex' ? cx : bx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'arinSuperStyle') {
    const active = u > 0.16 && u < 0.86;
    const p = active ? (u - 0.16) / 0.7 : 0;
    const ax = variant === 'grump_cyclone' ? cx : 76;
    if (active && variant === 'rage_quake') {
      for (let i = 0; i < 4; i++) {
        const wp = (p * 1.4 - i * 0.18);
        if (wp <= 0 || wp >= 1) continue;
        const rx = ax + 24 + wp * 210;
        ctx.strokeStyle = i % 2 === 0 ? '#e63946' : '#ffcf44';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(rx, groundY + 1, 14 + wp * 24, 6 + wp * 10, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffcf44';
        ctx.fillRect(Math.round(rx - 4), Math.round(groundY - Math.sin(wp * Math.PI) * 34), 6, 6);
      }
    } else if (active && variant === 'grump_cyclone') {
      for (let r = 0; r < 6; r++) {
        const ry = groundY - 8 - r * 16;
        const rw = 22 + r * 8 + Math.sin(tSec * 14 + r) * 6;
        ctx.fillStyle = r % 2 === 0 ? 'rgba(230, 57, 70, 0.56)' : 'rgba(255, 207, 68, 0.44)';
        ctx.fillRect(Math.round(cx - rw), ry, Math.round(rw * 2), 6);
      }
    } else if (active) {
      drawSharedBeam(ctx, ax, groundY - 40, w, tSec);
    }
    drawShadow(ctx, cx + 68, groundY);
    drawCell(ctx, cornerImg, CORNER_COLS, active ? 23 : 0, cx + 68, groundY, 0, -1);
    drawShadow(ctx, ax, groundY);
    drawCell(ctx, arinImg, HERO_COLS, active ? 20 : 8, ax, groundY, 0, 1);
    return;
  }

  if (flagKey === 'charSelectPolish') {
    ctx.fillStyle = '#070914';
    ctx.fillRect(0, 0, w, h);
    const focusIdx = Math.floor(tSec / 1.33) % 3;
    const xs = [66, cx, w - 66];
    const imgs = [dannyImg, brianImg, arinImg];
    const cols = [DANNY_COLS, HERO_COLS, HERO_COLS];
    const colors = ['#48e0f0', '#c084fc', '#e63946'];
    for (let i = 0; i < 3; i++) {
      const focused = i === focusIdx;
      const bounce = focused && variant === 'roster_preview' ? Math.round(Math.abs(Math.sin(tSec * 8)) * 4) : 0;
      if (focused && variant === 'stage_spotlight') {
        ctx.fillStyle = 'rgba(255, 207, 68, 0.16)';
        ctx.beginPath();
        ctx.moveTo(xs[i] - 20, 0);
        ctx.lineTo(xs[i] + 20, 0);
        ctx.lineTo(xs[i] + 44, groundY + 10);
        ctx.lineTo(xs[i] - 44, groundY + 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = focused ? '#161b30' : '#0f1324';
      ctx.fillRect(xs[i] - 40, 26, 80, h - 42);
      ctx.strokeStyle = focused ? '#ffcf44' : '#334155';
      ctx.lineWidth = focused ? 2 : 1;
      ctx.strokeRect(xs[i] - 40, 26, 80, h - 42);
      if (focused && variant === 'roster_preview') {
        ctx.fillStyle = colors[i];
        ctx.fillRect(xs[i] - 42, 24, 12, 3);
        ctx.fillRect(xs[i] + 30, 24, 12, 3);
        ctx.fillRect(xs[i] - 42, h - 16, 12, 3);
        ctx.fillRect(xs[i] + 30, h - 16, 12, 3);
      }
      drawShadow(ctx, xs[i], groundY - 6, bounce);
      const idleSeq = i === 0 ? HERO_V4_FRAMES.idle : HERO_V3_FRAMES.idle;
      const idleFrame = focused ? idleSeq[Math.floor(tSec * 4) % idleSeq.length] : 0;
      drawCell(ctx, imgs[i], cols[i], idleFrame, xs[i], groundY - 6, bounce, 1);
    }
    return;
  }

  if (flagKey === 'worldMapLive') {
    if (worldMapImg.complete && worldMapImg.naturalWidth > 0) {
      ctx.drawImage(worldMapImg, 0, 0, w, h);
    } else {
      ctx.fillStyle = '#0d152a';
      ctx.fillRect(0, 0, w, h);
    }
    if (variant === 'sky_clouds') {
      for (let i = 0; i < 4; i++) {
        const cw = 54 + (i % 2) * 18;
        const cxCloud = ((tSec * (16 + i * 5) + i * 95) % (w + cw)) - cw;
        ctx.fillStyle = 'rgba(200, 232, 255, 0.24)';
        ctx.fillRect(Math.round(cxCloud), 16 + i * 14, cw, 10);
      }
    }
    const pts = [[54, 118], [162, 86], [266, 98]];
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    ctx.lineTo(pts[1][0], pts[1][1]);
    ctx.lineTo(pts[2][0], pts[2][1]);
    ctx.stroke();
    if (variant === 'route_pulse') {
      const seg = (tSec * 0.9) % 1;
      const px = seg < 0.5 ? pts[0][0] + (pts[1][0] - pts[0][0]) * (seg * 2) : pts[1][0] + (pts[2][0] - pts[1][0]) * ((seg - 0.5) * 2);
      const py = seg < 0.5 ? pts[0][1] + (pts[1][1] - pts[0][1]) * (seg * 2) : pts[1][1] + (pts[2][1] - pts[1][1]) * ((seg - 0.5) * 2);
      ctx.fillStyle = '#48e0f0';
      ctx.fillRect(Math.round(px - 4), Math.round(py - 4), 8, 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(px - 2), Math.round(py - 2), 4, 4);
    }
    for (let i = 0; i < pts.length; i++) {
      const nodeSize = i === 1 ? 8 + Math.round(Math.sin(tSec * 4.5) * 3) : 8;
      const halfNode = Math.round(nodeSize / 2);
      ctx.fillStyle = '#05060e';
      ctx.fillRect(pts[i][0] - halfNode - 2, pts[i][1] - halfNode - 2, nodeSize + 4, nodeSize + 4);
      ctx.fillStyle = i === 1 ? '#ffcf44' : '#48e0f0';
      ctx.fillRect(pts[i][0] - halfNode, pts[i][1] - halfNode, nodeSize, nodeSize);
    }
    return;
  }

  if (flagKey === 'comboStyleShift') {
    const count = 4 + Math.floor(tSec * 4) % 16;
    const fill = 1 - ((tSec * 0.65) % 1);
    const barCol = variant === 'rank_glow' ? (count >= 14 ? '#e63946' : count >= 8 ? '#ffcf44' : '#48e0f0') : '#ffcf44';
    const bw = variant === 'compact_ticker' ? 76 : 96;
    const bh = variant === 'compact_ticker' ? 24 : 34;
    if (variant === 'rank_glow') {
      ctx.strokeStyle = barCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(w - bw - 14, 12, bw + 4, bh + 4);
    }
    ctx.fillStyle = 'rgba(5, 6, 14, 0.92)';
    ctx.fillRect(w - bw - 12, 14, bw, bh);
    ctx.strokeStyle = variant === 'rank_glow' ? barCol : '#47527c';
    ctx.lineWidth = variant === 'rank_glow' ? 2 : 1;
    ctx.strokeRect(w - bw - 12, 14, bw, bh);
    ctx.font = variant === 'compact_ticker' ? 'bold 11px monospace' : 'bold 14px monospace';
    ctx.fillStyle = barCol;
    ctx.fillText(`${count} HIT`, w - bw - 4, variant === 'compact_ticker' ? 29 : 34);
    if (variant === 'rank_glow') {
      const rank = count >= 14 ? 'S' : count >= 8 ? 'A' : 'B';
      ctx.font = 'bold 10px monospace';
      ctx.fillText(rank, w - 26, 26);
    }
    ctx.fillStyle = '#181d32';
    ctx.fillRect(w - bw - 6, 14 + bh - 6, bw - 12, variant === 'compact_ticker' ? 2 : 4);
    ctx.fillStyle = barCol;
    ctx.fillRect(w - bw - 6, 14 + bh - 6, Math.round((bw - 12) * fill), variant === 'compact_ticker' ? 2 : 4);
    drawShadow(ctx, cx - 28, groundY);
    drawShadow(ctx, cx + 28, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, HERO_V4_FRAMES.jab1[Math.floor(tSec * 12) % HERO_V4_FRAMES.jab1.length], cx - 28, groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, 6, cx + 28, groundY, 0, -1);
    return;
  }

  if (flagKey === 'enemySpawnEntry') {
    const ep = (half % 1.8) / 1.8;
    let ex = cx + 110 - ep * 120;
    let ez = 0;
    if (variant === 'edge_dash') {
      const dash = Math.min(1, ep / 0.45);
      ex = cx + 128 - (1 - (1 - dash) ** 3) * 116;
      if (ep < 0.45) {
        ctx.fillStyle = 'rgba(72, 224, 240, 0.36)';
        ctx.fillRect(Math.round(ex + 12), groundY - 38, 28, 6);
        ctx.fillRect(Math.round(ex + 18), groundY - 22, 20, 4);
      }
    } else if (variant === 'shadow_drop') {
      ex = cx + 24;
      const dp = Math.min(1, ep / 0.35);
      ez = Math.round((1 - dp * dp) * 96);
      if (ep >= 0.35 && ep < 0.65) {
        const lp = (ep - 0.35) / 0.3;
        ctx.strokeStyle = `rgba(255, 207, 68, ${1 - lp})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(ex, groundY + 1, 14 + lp * 28, 5 + lp * 8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    drawShadow(ctx, cx - 54, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx - 54, groundY, 0, 1);
    drawShadow(ctx, ex, groundY, ez);
    drawCell(ctx, cornerImg, CORNER_COLS, 0, ex, groundY, ez, -1);
    return;
  }

  if (flagKey === 'coopLinkCue') {
    const active = half > 0.3 && half < 1.3;
    const p = active ? (half - 0.3) / 1.0 : 0;
    const dx = variant === 'swap_tether' ? cx - 64 : cx - 34;
    const bx = variant === 'swap_tether' ? cx + 38 : cx + 34;
    const gx = cx;
    drawShadow(ctx, dx, groundY);
    drawShadow(ctx, bx, groundY);
    drawShadow(ctx, gx, groundY);
    if (active && variant === 'swap_tether') {
      ctx.strokeStyle = `rgba(72, 224, 240, ${1 - p})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dx, groundY - 34);
      ctx.quadraticCurveTo(cx, groundY - 76, bx, groundY - 34);
      ctx.stroke();
    }
    if (active && variant === 'assist_synergy') {
      drawCross(ctx, gx, groundY - 40, '#ffcf44', Math.round(16 * (1 - p * 0.4)));
      ctx.fillStyle = '#ffcf44';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LINK +250', gx, groundY - 68 - Math.round(p * 10));
      ctx.textAlign = 'left';
    }
    const lunge = Math.round(Math.sin(tSec * 6) * 3);
    const dannyJab = HERO_V4_FRAMES.jab1[Math.floor(tSec * 8) % HERO_V4_FRAMES.jab1.length];
    const brianJab = HERO_V3_FRAMES.jab1[Math.floor(tSec * 8) % HERO_V3_FRAMES.jab1.length];
    drawCell(ctx, dannyImg, DANNY_COLS, dannyJab, dx + lunge, groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, active ? 6 : 0, gx, groundY, 0, -1);
    drawCell(ctx, brianImg, HERO_COLS, brianJab, bx - lunge, groundY, 0, -1);
    return;
  }

  if (flagKey === 'bossArenaMood') {
    if (variant === 'eclipse_tint') {
      ctx.fillStyle = 'rgba(10, 6, 26, 0.56)';
      ctx.fillRect(0, 0, w, h);
    } else if (variant === 'spotlight_lock') {
      const pulse = 0.24 + 0.16 * Math.sin(tSec * 4.5);
      ctx.fillStyle = `rgba(249, 115, 22, ${pulse})`;
      ctx.fillRect(0, 0, 12, h);
      ctx.fillRect(w - 12, 0, 12, h);
      ctx.fillStyle = `rgba(255, 207, 68, ${pulse * 0.8})`;
      ctx.fillRect(12, 0, 2, h);
      ctx.fillRect(w - 14, 0, 2, h);
    }
    drawShadow(ctx, cx - 56, groundY);
    drawShadow(ctx, cx + 48, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx - 56, groundY, 0, 1);
    drawCell(ctx, bossImg, BOSS_COLS, Math.floor(tSec * 4) % 4, cx + 48, groundY, 0, -1, 0, 1, 160, 160, 152);
    return;
  }

  if (flagKey === 'pickupBeaconPolish') {
    const bob = variant === 'gentle_bob' ? Math.round(Math.sin(tSec * 4.5) * 3) + 3 : 0;
    ctx.strokeStyle = 'rgba(255, 207, 68, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 2, 18 + Math.sin(tSec * 5) * 3, 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    drawShadow(ctx, cx, groundY, bob);
    if (itemsImg.complete && itemsImg.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(itemsImg, 0, 0, 36, 36, cx - 18, groundY - 34 - bob, 36, 36);
    } else {
      ctx.fillStyle = '#3be07e';
      ctx.fillRect(cx - 10, groundY - 22 - bob, 20, 20);
    }
    if (variant === 'shine_sweep') {
      const sx = cx - 22 + (((tSec * 42) % 1) * 44);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(Math.round(sx), groundY - 32 - bob, 3, 30);
    }
    return;
  }

  if (flagKey === 'raceTurboFeel') {
    const roadY = Math.round(h * 0.55);
    ctx.fillStyle = '#181c36';
    ctx.fillRect(0, roadY - 32, w, 72);
    ctx.fillStyle = '#ffcf44';
    for (let i = 0; i < 8; i++) {
      ctx.fillRect(((i * 58 - tSec * 240) % (w + 58) + w + 58) % (w + 58) - 29, roadY + 2, 28, 3);
    }
    if (variant === 'speed_vignette') {
      for (let i = 0; i < 6; i++) {
        const ly = i < 3 ? 10 + i * 11 : h - 14 - (i - 3) * 11;
        const lx = ((w - ((tSec * (280 + i * 40) + i * 70) % (w + 60))));
        ctx.fillStyle = i % 2 === 0 ? '#48e0f0' : '#ffcf44';
        ctx.fillRect(Math.round(lx), ly, 44, 2);
      }
    }
    const bx = 94 + Math.sin(tSec * 5) * 3;
    if (variant === 'boost_trails') {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(72, 224, 240, 0.65)' : 'rgba(255, 207, 68, 0.52)';
        ctx.fillRect(Math.round(bx - 16 - i * 18 - ((tSec * 80) % 14)), roadY - 18 + (i % 2) * 8, 20, 4);
      }
    }
    drawShadow(ctx, bx, roadY + 12);
    drawCell(ctx, dannyImg, DANNY_COLS, HERO_V4_FRAMES.sprint[Math.floor(tSec * 12) % HERO_V4_FRAMES.sprint.length], bx, roadY + 12, 0, 1);
    return;
  }

  if (flagKey === 'bossDefeatFinale') {
    const p = (tSec % 2.4) / 2.4;
    for (let i = 0; i < 6; i++) {
      const sy = Math.round(groundY - 8 - ((tSec * 40 + i * 22) % 72));
      const sx = Math.round(cx - 50 + i * 20);
      ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#48e0f0';
      ctx.fillRect(sx, sy, 3, 3);
    }
    if (variant === 'dramatic_fade') {
      const barH = Math.round(14 * Math.min(1, p * 3));
      ctx.fillStyle = `rgba(5, 6, 14, ${0.52 * Math.sin(p * Math.PI)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#05060e';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);
    } else if (variant === 'gold_burst') {
      ctx.strokeStyle = `rgba(255, 207, 68, ${1 - p})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY - 26, 20 + p * 84, 14 + p * 44, 0, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 + p * 0.6;
        ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#48e0f0';
        ctx.fillRect(Math.round(cx + Math.cos(ang) * p * 92), Math.round(groundY - 28 + Math.sin(ang) * p * 54), 4, 4);
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 28, cx, groundY, 0, 1);
    return;
  }

  // bossVoiceAudio (P114)
  const sg = groundY - 26;
  drawStreet(ctx, w, h - 42, sg);
  drawShadow(ctx, cx, sg);
  drawCell(ctx, bossImg, BOSS_COLS, 7, cx, sg, 0, -1, 0, 1, 160, 160, 152);
  const label = variant === 'sub_roar' ? 'SUB-BASS ROAR' : variant === 'arcade_sting' ? 'ARCADE STING' : 'BASE BOSS MIX';
  drawBossWaveform(ctx, w, h, variant, (half % 1.4) / 1.4, label);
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
