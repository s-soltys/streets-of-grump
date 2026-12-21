/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batch 05 (P31 + P43-P53) & Batch 06 (P54-P65): Scenes, Combat Polish & Brawler Mastery
 * using real game sprites and art for crisp Before/After Split-Wipe comparisons.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

const CELL = 120;
const DANNY_COLS = 10;
const CORNER_COLS = 6;

const dannyImg = new Image();
const brianImg = new Image();
const cornerImg = new Image();
const bossImg = new Image();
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
  brianImg.src = '../assets/sprites/hero-brian.png';
  cornerImg.src = '../assets/sprites/enemy-corner.png';
  bossImg.src = '../assets/sprites/boss-conehead.png';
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

  if (flagKey === 'knockdownDustWave') {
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
    return;
  }

  // ---- Batch 06: Combat Polish & Brawler Mastery (P54-P65) ----
  if (flagKey === 'counterHitPunish') {
    const hit = u > 0.32;
    const popZ = hit && variant === 'launcher_counter' ? Math.max(0, Math.sin(Math.min(1, (u - 0.32) / 0.55) * Math.PI) * 44) : 0;
    const ex = cx + 28 + (hit ? Math.min(28, (u - 0.32) * 58) : 0);
    drawShadow(ctx, cx - 32, groundY);
    drawShadow(ctx, ex, groundY, popZ);
    drawCell(ctx, dannyImg, DANNY_COLS, hit && u < 0.56 ? 20 : 8, cx - 32, groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, hit ? (variant === 'launcher_counter' ? 31 : 23) : 4, ex, groundY, popZ, -1);
    if (!hit) {
      drawCross(ctx, ex - 12, groundY - 52, '#e63946', 7);
    } else if (u < 0.62 && variant !== 'off') {
      drawCross(ctx, cx + 6, groundY - 40, '#48e0f0', 14);
      ctx.fillStyle = '#05060e';
      ctx.fillRect(cx - 16, groundY - 76, 56, 13);
      ctx.fillStyle = '#48e0f0';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('COUNTER!', cx - 12, groundY - 66);
    }
    return;
  }

  if (flagKey === 'comboStepLunge') {
    const step = Math.min(2, Math.floor(u * 3));
    const slideX = variant === 'off' ? 0 : step * 20;
    const laneShift = variant === 'magnetic_track' && step >= 1 ? 8 : 0;
    drawShadow(ctx, cx - 54 + slideX, groundY + laneShift);
    drawShadow(ctx, cx + 38, groundY + (variant === 'magnetic_track' ? 8 : 0));
    drawCell(ctx, dannyImg, DANNY_COLS, [17, 18, 20][step], cx - 54 + slideX, groundY + laneShift, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, step > 0 ? 23 : 0, cx + 38, groundY + 8, 0, -1);
    if (variant !== 'off' && step === 2) {
      ctx.fillStyle = 'rgba(219, 228, 245, 0.7)';
      ctx.fillRect(cx - 66 + slideX, groundY + laneShift - 3, 10, 3);
      ctx.fillRect(cx - 74 + slideX, groundY + laneShift - 2, 6, 2);
    }
    return;
  }

  if (flagKey === 'enemyHitFlashPolish') {
    const stage = u < 0.34 ? 'light' : u < 0.68 ? 'heavy' : 'ko';
    const hitOn = (u % 0.34) > 0.08 && (u % 0.34) < 0.24;
    const tilt = hitOn && variant !== 'off' && stage !== 'light' ? -8 : 0;
    drawShadow(ctx, cx - 32, groundY);
    drawShadow(ctx, cx + 28, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, stage === 'light' ? 17 : 20, cx - 32, groundY, 0, 1);
    ctx.save();
    if (hitOn && variant !== 'off') {
      ctx.filter =
        stage === 'ko' && variant === 'ko_silhouette'
          ? 'brightness(1.2) sepia(1) hue-rotate(-45deg) saturate(4)'
          : stage === 'heavy'
            ? 'brightness(1.3) sepia(0.7) saturate(2)'
            : 'brightness(1.2) hue-rotate(170deg)';
    } else if (hitOn) {
      ctx.filter = 'brightness(2.2)';
    }
    drawCell(ctx, cornerImg, CORNER_COLS, stage === 'ko' ? 24 : 23, cx + 28, groundY, 0, -1, tilt);
    ctx.restore();
    return;
  }

  if (flagKey === 'dodgeCounterStrike') {
    const evade = u < 0.4;
    const hx = evade ? cx - 44 + (u / 0.4) * 58 : cx + 14;
    if (!evade && variant === 'blink_backstab') {
      drawCell(ctx, dannyImg, DANNY_COLS, 21, hx - 26, groundY, 0, 1, 0, 0.38);
      drawCell(ctx, dannyImg, DANNY_COLS, 21, hx - 14, groundY, 0, 1, 0, 0.56);
    }
    drawShadow(ctx, cx + 48, groundY);
    drawCell(ctx, cornerImg, CORNER_COLS, evade ? 4 : 23, cx + 48, groundY, 0, -1);
    drawShadow(ctx, hx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, evade ? 41 : variant === 'off' ? 17 : 20, hx, groundY, 0, 1);
    if (!evade && variant !== 'off' && u < 0.72) {
      drawCross(ctx, cx + 26, groundY - 40, '#48e0f0', 12);
    }
    return;
  }

  if (flagKey === 'airAttackPolish') {
    const airborne = u < 0.65;
    const p = Math.min(1, u / 0.65);
    const z = airborne ? Math.round(Math.sin(p * Math.PI) * 52) : 0;
    const tilt = airborne && variant === 'dive_followthrough' ? 9 : 0;
    if (airborne && variant !== 'off') {
      ctx.fillStyle = '#48e0f0';
      ctx.fillRect(cx - 52, groundY - z - 36, 18, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 46, groundY - z - 28, 14, 2);
    }
    if (!airborne && variant === 'dive_followthrough') {
      const rp = (u - 0.65) / 0.35;
      ctx.strokeStyle = `rgba(255, 207, 68, ${1 - rp})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 1, 14 + rp * 26, 4 + rp * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawShadow(ctx, cx, groundY, z);
    drawCell(ctx, dannyImg, DANNY_COLS, airborne ? 36 : 8, cx, groundY, z, 1, tilt);
    return;
  }

  if (flagKey === 'otgGroundBounce') {
    const popPhase = u > 0.42 && u < 0.85;
    const ez = popPhase
      ? Math.round(Math.sin(((u - 0.42) / 0.43) * Math.PI) * (variant === 'bounce_juggle' ? 48 : 34))
      : variant === 'bounce_juggle' && u < 0.42
        ? Math.round(Math.sin((u / 0.42) * Math.PI) * 26)
        : 0;
    drawShadow(ctx, cx - 34, groundY);
    drawShadow(ctx, cx + 28, groundY, ez);
    drawCell(ctx, dannyImg, DANNY_COLS, u > 0.34 && u < 0.56 ? 20 : 8, cx - 34, groundY, 0, 1);
    drawCell(ctx, cornerImg, CORNER_COLS, ez > 4 ? 31 : 24, cx + 28, groundY, ez, -1);
    if (popPhase && variant !== 'off' && u < 0.6) {
      ctx.strokeStyle = '#ffcf44';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(cx + 28, groundY + 1, 22, 6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffcf44';
      ctx.font = 'bold 9px monospace';
      ctx.fillText('OTG!', cx + 18, groundY - 58);
    }
    return;
  }

  if (flagKey === 'unarmedStrikeArcs') {
    const step = Math.floor(u * 3) % 3;
    drawShadow(ctx, cx - 18, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, [17, 18, 20][step], cx - 18, groundY, 0, 1);
    if (variant !== 'off' && (step === 2 || variant === 'full_combo_arcs')) {
      ctx.strokeStyle = step === 2 ? '#ffcf44' : '#ffffff';
      ctx.lineWidth = step === 2 ? 5 : 3;
      ctx.beginPath();
      ctx.ellipse(cx + 8, groundY - 40, step === 2 ? 32 : 20, step === 2 ? 22 : 12, 0, -1.1, 0.9);
      ctx.stroke();
      if (step === 2) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(cx + 10, groundY - 40, 32, 22, 0, -0.9, 0.7);
        ctx.stroke();
      }
    }
    return;
  }

  if (flagKey === 'enemyTelegraphPolish') {
    const winding = u < 0.62;
    const tilt = winding && variant !== 'off' ? 6 : 0;
    drawShadow(ctx, cx, groundY);
    ctx.save();
    if (winding && variant === 'coil_and_rim' && Math.floor(tSec * 12) % 2 === 0) {
      ctx.filter = 'brightness(1.25) sepia(0.8) saturate(2)';
    }
    drawCell(ctx, cornerImg, CORNER_COLS, winding ? 4 : 5, cx, groundY, 0, -1, tilt);
    ctx.restore();
    if (winding && variant === 'crisp_eye_spark' && u > 0.14 && u < 0.42) {
      ctx.fillStyle = '#e63946';
      ctx.fillRect(cx - 24, groundY - 56, 22, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 16, groundY - 59, 6, 8);
    }
    return;
  }

  if (flagKey === 'crowdSeparationPolish') {
    const gap = variant === 'off' ? 8 : variant === 'crisp_spacing' ? 36 : 48;
    const spreadY = variant === 'cinematic_ring' ? 14 : 6;
    drawShadow(ctx, cx - 54, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, 8, cx - 54, groundY, 0, 1);
    drawShadow(ctx, cx + 12, groundY - spreadY);
    drawCell(ctx, cornerImg, CORNER_COLS, 0, cx + 12, groundY - spreadY, 0, -1);
    drawShadow(ctx, cx + 12 + gap, groundY + spreadY);
    drawCell(ctx, cornerImg, CORNER_COLS, 0, cx + 12 + gap, groundY + spreadY, 0, -1);
    return;
  }

  if (flagKey === 'blitzMomentumFeel') {
    const dashP = Math.min(1, u / 0.55);
    const hx = cx - 54 + dashP * 76;
    const jumpOff = variant === 'chain_cancel' && u > 0.58 ? Math.sin(((u - 0.58) / 0.42) * Math.PI) * 38 : 0;
    if (variant !== 'off' && dashP < 0.45) {
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(Math.round(hx - 40), groundY - 14, 24, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(hx - 34), groundY - 22, 18, 2);
    }
    if (variant !== 'off' && dashP >= 0.72 && u < 0.7) {
      ctx.fillStyle = 'rgba(219, 228, 245, 0.8)';
      ctx.fillRect(Math.round(hx + 6), groundY - 4, 12, 4);
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(Math.round(hx + 16), groundY - 3, 3, 3);
    }
    drawShadow(ctx, hx, groundY, jumpOff);
    drawCell(ctx, dannyImg, DANNY_COLS, jumpOff > 4 ? 33 : 21, hx, groundY, jumpOff, 1);
    return;
  }

  if (flagKey === 'hurtRecoveryFeel') {
    const down = u < 0.42;
    const rolling = !down && variant !== 'off' && u < 0.76;
    const hx = rolling ? cx - ((u - 0.42) / 0.34) * 52 : cx;
    if (!down && variant !== 'off') {
      const rp = (u - 0.42) / 0.58;
      ctx.strokeStyle = `rgba(72, 224, 240, ${1 - rp})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(hx, groundY + 2, 18 + rp * 26, 6 + rp * 7, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawShadow(ctx, hx, groundY);
    drawCell(ctx, dannyImg, DANNY_COLS, down ? 24 : rolling ? 41 : 8, hx, groundY, 0, 1);
    return;
  }

  // hitstopRhythmPolish
  const isHeavy = u > 0.45 && u < 0.72;
  const jitter = isHeavy && variant !== 'off' ? Math.round(Math.sin(tSec * 90) * (variant === 'heavy_arcade_freeze' ? 4 : 3)) : 0;
  drawShadow(ctx, cx - 34, groundY);
  drawShadow(ctx, cx + 24 + jitter, groundY - 6);
  drawShadow(ctx, cx + 44 + jitter, groundY + 8);
  drawCell(ctx, dannyImg, DANNY_COLS, isHeavy ? 20 : 17, cx - 34, groundY, 0, 1);
  drawCell(ctx, cornerImg, CORNER_COLS, isHeavy ? 23 : 0, cx + 24 + jitter, groundY - 6, 0, -1);
  drawCell(ctx, cornerImg, CORNER_COLS, isHeavy ? 23 : 0, cx + 44 + jitter, groundY + 8, 0, -1);
  if (isHeavy) {
    drawCross(ctx, cx + 16, groundY - 38, variant === 'heavy_arcade_freeze' ? '#ffcf44' : '#48e0f0', variant === 'heavy_arcade_freeze' ? 16 : 11);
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
