/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batch 04 (P31-P42): Combat Craft, World Polish & Arcade Drama using real
 * game sprites for crisp Before/After Split-Wipe comparisons.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

const CELL = 120;
const DANNY_COLS = 10;
const CORNER_COLS = 6;

const dannyImg = new Image();
const brianImg = new Image();
const cornerImg = new Image();
const bikerImg = new Image();
const propsImg = new Image();
const heldImg = new Image();
const bossImg = new Image();
let assetsStarted = false;

export function ensurePreviewAssetsLoaded(): void {
  if (assetsStarted) return;
  assetsStarted = true;
  dannyImg.src = '../assets/sprites/hero-danny.png';
  brianImg.src = '../assets/sprites/hero-brian.png';
  cornerImg.src = '../assets/sprites/enemy-corner.png';
  bikerImg.src = '../assets/sprites/biker-glasgow.png';
  propsImg.src = '../assets/sprites/props.png';
  heldImg.src = '../assets/sprites/held-weapons.png';
  bossImg.src = '../assets/sprites/boss-conehead.png';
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
          ctx.fillRect(Math.round(cx - 10 + Math.cos(ang) * dist), Math.round(groundY - 34 + Math.sin(ang) * dist), 4, 4);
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

  if (flagKey === 'wallBounceImpact') {
    const wallX = w - 26;
    ctx.fillStyle = '#05060e';
    ctx.fillRect(wallX, 0, 26, h);
    ctx.fillStyle = '#334155';
    ctx.fillRect(wallX - 1, 0, 2, h);
    const bounce = u > 0.42;
    const ex = bounce ? wallX - 24 - (u - 0.42) * 145 : cx - 40 + (u / 0.42) * (wallX - cx + 16);
    const ez = bounce ? Math.max(0, Math.sin(Math.min(1, (u - 0.42) / 0.58) * Math.PI) * 34) : 18;
    if (variant === 'rebound_echo' && bounce) {
      drawCell(ctx, cornerImg, CORNER_COLS, 23, ex + 18, groundY, ez + 4, -1, 0, 0.35);
      drawCell(ctx, cornerImg, CORNER_COLS, 23, ex + 34, groundY, ez + 8, -1, 0, 0.2);
    }
    drawShadow(ctx, ex, groundY, ez);
    drawCell(ctx, cornerImg, CORNER_COLS, bounce ? 23 : 28, ex, groundY, ez, -1);
    if (bounce && u < 0.62) {
      if (variant === 'edge_crackle') {
        ctx.fillStyle = '#05060e';
        ctx.fillRect(wallX - 6, groundY - 62, 8, 46);
        ctx.fillStyle = '#ffcf44';
        ctx.fillRect(wallX - 4, groundY - 58, 4, 38);
      }
      drawCross(ctx, wallX - 6, groundY - 38, '#ffcf44', variant === 'edge_crackle' ? 14 : 8);
    }
    return;
  }

  if (flagKey === 'propBreakSpectacle') {
    const broke = u > 0.38;
    const propX = cx + 22;
    drawShadow(ctx, cx - 34, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, u < 0.42 ? 17 : 8, cx - 34, groundY, 0, 1);
    if (propsImg.complete && propsImg.naturalWidth > 0) {
      const f = broke ? 6 : 5;
      const sc = variant === 'comic_pop' && u > 0.32 && u < 0.44 ? 1.12 : 1;
      ctx.save();
      ctx.translate(propX, groundY);
      ctx.rotate(variant !== 'off' && !broke && u > 0.26 ? 0.14 : 0);
      ctx.scale(sc, 2 - sc);
      ctx.drawImage(propsImg, f * 72, 0, 72, 96, -36, -88, 72, 96);
      ctx.restore();
    }
    if (broke && variant !== 'off' && u < 0.85) {
      const p = (u - 0.38) / 0.47;
      const cnt = variant === 'comic_pop' ? 10 : 7;
      for (let i = 0; i < cnt; i++) {
        const dx = (i - cnt / 2) * 14 * (0.4 + p);
        const lift = variant === 'comic_pop' ? 56 : 36;
        const dy = -28 - Math.sin(p * Math.PI) * lift;
        ctx.fillStyle = i % 2 === 0 ? '#d97706' : '#ffffff';
        ctx.fillRect(Math.round(propX + dx), Math.round(groundY + dy), 6, 3);
      }
      if (variant === 'comic_pop' && p < 0.5) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(propX, groundY - 30, 14 + p * 44, 14 + p * 44, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    return;
  }

  if (flagKey === 'rangedProjectileTrails') {
    const px = 64 + u * (w - 86);
    const py = groundY - 38;
    drawShadow(ctx, 48, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 58, 48, groundY, 0, 1);
    if (variant === 'luminous_streak') {
      for (let i = 1; i <= 5; i++) {
        ctx.fillStyle = `rgba(72, 224, 240, ${0.7 - i * 0.12})`;
        ctx.fillRect(Math.round(px - i * 16), py - 2, 14, 4);
      }
    } else if (variant === 'ember_ribbon') {
      for (let i = 1; i <= 8; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#48e0f0';
        ctx.fillRect(Math.round(px - i * 10), py + Math.round(Math.sin(tSec * 20 + i) * 4), 3, 3);
      }
    }
    ctx.fillStyle = '#48e0f0';
    ctx.fillRect(Math.round(px - 8), py - 3, 18, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.round(px - 2), py - 1, 10, 2);
    return;
  }

  if (flagKey === 'stageIntroReveal') {
    const p = Math.min(1, u / 0.55);
    ctx.save();
    if (variant === 'curtain_zoom') {
      const z = 1 + (1 - p) * 0.08;
      ctx.translate(cx, h / 2);
      ctx.scale(z, z);
      ctx.translate(-cx, -h / 2);
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, Math.floor(tSec * 10) % 8, cx - 24 + p * 24, groundY, 0, 1);
    ctx.restore();
    if (variant === 'arcade_walk_in') {
      const barH = Math.round((1 - p) * 20);
      if (barH > 0) {
        ctx.fillStyle = '#05060e';
        ctx.fillRect(0, 0, w, barH);
        ctx.fillRect(0, h - barH, w, barH);
        ctx.fillStyle = '#ffcf44';
        ctx.fillRect(0, barH, w, 1);
        ctx.fillRect(0, h - barH - 1, w, 1);
      }
    } else if (variant === 'curtain_zoom' && p < 0.9) {
      ctx.fillStyle = '#48e0f0';
      ctx.fillRect(Math.round(p * w - 40), 30, 80, 2);
    }
    return;
  }

  if (flagKey === 'bossKoDrama') {
    if (variant === 'strobe_silhouette' && u > 0.2 && u < 0.42) {
      ctx.fillStyle = Math.floor(tSec * 16) % 2 === 0 ? '#05060e' : '#e2e8f0';
      ctx.fillRect(0, 0, w, h);
    }
    drawShadow(ctx, cx - 44, groundY);
    drawShadow(ctx, cx + 38, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 20, cx - 44, groundY, 0, 1);
    drawCell(ctx, bossImg, 4, 7, cx + 38, groundY, 0, -1, 0, 1, 160, 160, 152);
    if (u > 0.25 && u < 0.7) {
      drawCross(ctx, cx + 22, groundY - 46, '#ffcf44', 16);
    }
    if (variant === 'arcade_slowmo') {
      ctx.fillStyle = '#05060e';
      ctx.fillRect(0, 0, w, 20);
      ctx.fillRect(0, h - 20, w, 20);
    }
    return;
  }

  if (flagKey === 'atmosphericLightingPools') {
    if (variant !== 'off') {
      for (let i = 0; i < 3; i++) {
        const px = ((i * 130 + 60 - tSec * 28) % (w + 120) + (w + 120)) % (w + 120) - 60;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 163, 0.22)' : 'rgba(72, 224, 240, 0.18)';
        ctx.beginPath();
        ctx.ellipse(px, groundY - 2, 58, 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (variant === 'hero_rim_pass') {
        ctx.fillStyle = 'rgba(255, 232, 163, 0.32)';
        ctx.beginPath();
        ctx.ellipse(cx, groundY + 2, 26, 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, Math.floor(tSec * 10) % 8, cx, groundY, 0, 1);
    return;
  }

  if (flagKey === 'weaponDurabilityCue') {
    const shatter = u > 0.58;
    drawShadow(ctx, cx - 18, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, shatter ? 23 : 56, cx - 18, groundY, 0, 1);
    if (!shatter && heldImg.complete && heldImg.naturalWidth > 0) {
      ctx.drawImage(heldImg, 5 * 60, 0, 60, 60, cx - 2, groundY - 82, 60, 60);
      if (variant !== 'off' && Math.floor(tSec * 4) % 2 === 0) {
        drawCross(ctx, cx + 38, groundY - 62, '#ffcf44', 10);
      }
    }
    if (shatter && variant !== 'off') {
      if (variant === 'crit_final_swing' && u < 0.78) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx + 30, groundY - 40, 16 + (u - 0.58) * 140, 16 + (u - 0.58) * 140, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawCross(ctx, cx + 30, groundY - 40, '#ffcf44', 14);
    }
    return;
  }

  if (flagKey === 'comboMomentumGlow') {
    drawShadow(ctx, cx, groundY);
    if (variant === 'overdrive_aura') {
      const pulse = 1 + 0.1 * Math.sin(tSec * 8);
      ctx.strokeStyle = u > 0.5 ? '#ffcf44' : '#f472b6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 2, 30 * pulse, 9 * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawCell(ctx, dannyImg, DANNY_COLS, [17, 18, 20, 8][Math.floor(u * 4) % 4], cx, groundY, 0, 1);
    if (variant === 'foot_sparks') {
      for (let i = 0; i < 6; i++) {
        const sy = groundY - ((tSec * 45 + i * 16) % 46);
        const sx = cx + Math.sin(i * 2.1 + tSec * 6) * 16;
        ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#48e0f0';
        ctx.fillRect(Math.round(sx), Math.round(sy), 3, 3);
      }
    }
    return;
  }

  if (flagKey === 'bikerEntranceJuice') {
    const bx = 36 + u * (w - 60);
    if (variant !== 'off') {
      ctx.fillStyle = 'rgba(219, 234, 254, 0.28)';
      ctx.beginPath();
      ctx.moveTo(bx + 32, groundY - 30);
      ctx.lineTo(bx + 110, groundY - 48);
      ctx.lineTo(bx + 110, groundY - 12);
      ctx.closePath();
      ctx.fill();
      for (let s = 0; s < 4; s++) {
        ctx.fillStyle = '#ffcf44';
        ctx.fillRect(Math.round(bx - 36 - s * 10), groundY - 4 - (s % 2) * 3, 4, 2);
      }
    }
    if (variant === 'tire_skid_fade') {
      for (let k = 0; k < 5; k++) {
        ctx.fillStyle = `rgba(5, 6, 14, ${0.65 - k * 0.1})`;
        ctx.fillRect(Math.round(bx - 42 - k * 14), groundY, 10, 3);
      }
    }
    drawShadow(ctx, bx, groundY);
    drawCell(ctx, bikerImg, 6, Math.floor(tSec * 12) % 4, bx, groundY, 0, 1, 0, 1, 144, 120, 114);
    return;
  }

  if (flagKey === 'foregroundDepthBlur') {
    drawShadow(ctx, cx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx, groundY, 0, 1);
    const fgAlpha = variant === 'cinema_fade' ? 0.24 : 0.72;
    ctx.save();
    ctx.globalAlpha = fgAlpha;
    ctx.fillStyle = variant === 'silhouette_tint' ? '#181c30' : '#334155';
    ctx.fillRect(cx - 108, 0, 18, h);
    ctx.fillRect(cx + 88, 0, 22, h);
    ctx.fillRect(0, h - 18, w, 18);
    ctx.restore();
    return;
  }

  // victoryStageFlourish
  if (variant !== 'off') {
    ctx.fillStyle = 'rgba(5, 6, 14, 0.36)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY - 38, 72, 62, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 10; i++) {
      const sy = groundY - 12 - ((tSec * 52 + i * 24) % 96);
      const sx = cx - 58 + i * 13;
      ctx.fillStyle = i % 2 === 0 ? '#ffcf44' : '#48e0f0';
      ctx.fillRect(Math.round(sx), Math.round(sy), 3, 3);
    }
  }
  if (variant === 'team_salute') {
    const hop = Math.max(0, Math.sin(u * Math.PI * 2) * 14);
    drawShadow(ctx, cx - 42, groundY, hop);
    drawCell(ctx, brianImg, 8, 28, cx - 42, groundY, hop, 1);
  }
  drawShadow(ctx, cx, groundY);
  drawCell(ctx, dannyImg, DANNY_COLS, 28, cx, groundY, 0, 1);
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
