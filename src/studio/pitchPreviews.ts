/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batch 03 (P25-P30): Grapple, Beat-in-Place & Throw System using real Danny (100f)
 * and Corner Punk (30f V4) sprite frames for crisp Before/After Split-Wipe reviews.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

const CELL = 120;
const DANNY_COLS = 10;
const CORNER_COLS = 6;

const dannyImg = new Image();
const cornerImg = new Image();
let assetsStarted = false;

export function ensurePreviewAssetsLoaded(): void {
  if (assetsStarted) return;
  assetsStarted = true;
  dannyImg.src = '../assets/sprites/hero-danny.png';
  cornerImg.src = '../assets/sprites/enemy-corner.png';
}

function drawSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cols: number,
  frame: number,
  x: number,
  groundY: number,
  z: number,
  facing: 1 | -1,
  angleDeg = 0,
  alpha = 1
): void {
  if (!img.complete || img.naturalWidth <= 0) return;
  const sx = (frame % cols) * CELL;
  const sy = Math.floor(frame / cols) * CELL;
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
  ctx.drawImage(img, sx, sy, CELL, CELL, -60, -114, CELL, CELL);
  ctx.restore();
}

function drawStreetBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, groundY: number): void {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, w, h);
  // Subtle Glasgow curb & asphalt band
  ctx.fillStyle = '#141c33';
  ctx.fillRect(0, groundY - 36, w, 24);
  ctx.fillStyle = '#1a223b';
  ctx.fillRect(0, groundY - 12, w, h - (groundY - 12));
  ctx.fillStyle = 'rgba(255, 207, 68, 0.25)';
  ctx.fillRect(0, groundY - 12, w, 1);
  ctx.fillStyle = 'rgba(72, 224, 240, 0.14)';
  ctx.fillRect(0, groundY + 1, w, 1);
}

function drawShadow(ctx: CanvasRenderingContext2D, x: number, groundY: number, z: number): void {
  const rx = Math.max(8, 17 - z * 0.14);
  ctx.fillStyle = 'rgba(5, 6, 14, 0.54)';
  ctx.beginPath();
  ctx.ellipse(Math.round(x), groundY + 2, rx, 4, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawCrossGlint(ctx: CanvasRenderingContext2D, x: number, y: number, color = '#ffcf44'): void {
  ctx.fillStyle = '#05060e';
  ctx.fillRect(Math.round(x) - 2, Math.round(y) - 10, 4, 20);
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x) - 10, Math.round(y) - 2, 20, 4);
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
  const u = (tSec % 3.2) / 3.2; // normalized 0..1 loop

  drawStreetBackdrop(ctx, w, h, groundY);

  if (flagKey === 'grappleEntryMode') {
    const startGap = variant === 'manual_grab_only' ? 52 : variant === 'snappy_auto' ? 38 : variant === 'button_plus_walk' ? 48 : 26;
    const p = Math.min(1, u / 0.45);
    const hx = cx - 34 + (variant === 'off' ? p * 18 : p * 10);
    const ex = hx + startGap * (1 - p * 0.45);
    const grabbed = u > 0.48;
    const rangePx = variant === 'manual_grab_only' ? 52 : variant === 'button_plus_walk' ? 48 : variant === 'snappy_auto' ? 34 : 26;
    // Range bracket on floor
    ctx.strokeStyle = variant === 'off' ? 'rgba(148,163,184,0.4)' : '#48e0f0';
    ctx.lineWidth = 1;
    ctx.strokeRect(Math.round(hx), groundY - 4, rangePx, 7);
    drawShadow(ctx, hx, groundY, 0);
    drawShadow(ctx, ex, groundY, 0);
    drawSprite(ctx, cornerImg, CORNER_COLS, grabbed ? 24 : 0, grabbed ? hx + 30 : ex, groundY, 0, -1);
    drawSprite(ctx, dannyImg, DANNY_COLS, grabbed ? 89 : p > 0.65 ? 88 : Math.floor(tSec * 12) % 8, hx, groundY, 0, 1);
    if (variant !== 'off' && grabbed && u < 0.72) {
      ctx.fillStyle = '#05060e';
      ctx.fillRect(cx - 28, 22, 56, 13);
      ctx.fillStyle = '#ffcf44';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(variant === 'snappy_auto' ? 'MAGNET!' : 'GRAB [V]', cx, 32);
      ctx.textAlign = 'left';
    }
    return;
  }

  if (flagKey === 'grappleBeatStyle') {
    const knees = variant === 'rapid_pummel' ? 4 : variant === 'hold_for_throw' ? 3 : 2;
    const beatDur = 0.68 / knees;
    const inKnees = u < 0.68;
    const beatPhase = (u % beatDur) / beatDur;
    const strike = inKnees && beatPhase < 0.52;
    const hx = cx - 18;
    const ex = hx + 31;
    const throwP = Math.max(0, (u - 0.68) / 0.32);
    drawShadow(ctx, hx, groundY, 0);
    if (!inKnees && variant !== 'hold_for_throw') {
      const ez = Math.max(0, 42 * Math.sin(Math.min(1, throwP) * Math.PI));
      const exFly = hx - 8 - throwP * 110;
      drawShadow(ctx, exFly, groundY, ez);
      drawSprite(ctx, cornerImg, CORNER_COLS, 28, exFly, groundY, ez, 1, -throwP * 180);
      drawSprite(ctx, dannyImg, DANNY_COLS, throwP < 0.4 ? 26 : 54, hx, groundY, 0, -1);
    } else {
      drawShadow(ctx, ex, groundY, 0);
      drawSprite(ctx, cornerImg, CORNER_COLS, strike ? 26 : 24, ex + (strike ? 2 : 0), groundY, 0, -1);
      drawSprite(ctx, dannyImg, DANNY_COLS, strike ? 90 : 89, hx, groundY, 0, 1);
      if (strike && beatPhase < 0.25) drawCrossGlint(ctx, hx + 24, groundY - 34);
    }
    // Minimal pips showing knee count
    const shown = inKnees ? Math.min(knees, Math.floor(u / beatDur) + 1) : knees;
    for (let i = 0; i < knees; i++) {
      ctx.fillStyle = i < shown ? '#ffcf44' : '#334155';
      ctx.fillRect(cx - (knees * 8) + i * 16, 22, 10, 4);
    }
    return;
  }

  if (flagKey === 'grappleThrowArc') {
    const hx = variant === 'vault_behind_sor' && u > 0.28 ? cx + 24 : cx - 4;
    if (variant === 'off') {
      // Legacy instant flat throw
      const tp = u;
      const ex = tp < 0.25 ? hx + 30 : hx - (tp - 0.25) * 185;
      const ez = tp < 0.25 ? 0 : Math.max(0, Math.sin(Math.min(1, (tp - 0.25) / 0.75) * Math.PI) * 32);
      drawShadow(ctx, hx, groundY, 0);
      drawShadow(ctx, ex, groundY, ez);
      drawSprite(ctx, cornerImg, CORNER_COLS, tp < 0.25 ? 24 : 7, ex, groundY, ez, tp < 0.25 ? -1 : 1);
      drawSprite(ctx, dannyImg, DANNY_COLS, tp < 0.25 ? 89 : 26, hx, groundY, 0, tp < 0.25 ? 1 : -1);
      return;
    }
    if (variant === 'vault_behind_sor' && u < 0.34) {
      const vp = u / 0.34;
      const vx = cx - 4 + vp * 56;
      const vz = Math.sin(vp * Math.PI) * 34;
      drawShadow(ctx, cx + 22, groundY, 0);
      drawShadow(ctx, vx, groundY, vz);
      drawSprite(ctx, cornerImg, CORNER_COLS, 25, cx + 22, groundY, 0, -1);
      drawSprite(ctx, dannyImg, DANNY_COLS, 33, vx, groundY, vz, 1);
      return;
    }
    if (u < 0.45) {
      const lp = Math.max(0, Math.min(1, (u - (variant === 'vault_behind_sor' ? 0.34 : 0)) / 0.25));
      const ex = hx + 24 - lp * 28;
      const ez = 12 + Math.sin(lp * Math.PI * 0.5) * 38;
      drawShadow(ctx, hx, groundY, 0);
      drawShadow(ctx, ex, groundY, ez);
      drawSprite(ctx, cornerImg, CORNER_COLS, 27, ex, groundY, ez, -1);
      drawSprite(ctx, dannyImg, DANNY_COLS, 91, hx, groundY, 0, variant === 'vault_behind_sor' ? -1 : 1);
      return;
    }
    const tp = (u - 0.45) / 0.55;
    if (variant === 'power_slam_choice') {
      const slamX = hx + 44;
      const slamZ = tp < 0.28 ? 46 * (1 - tp / 0.28) : 0;
      drawShadow(ctx, hx, groundY, 0);
      drawShadow(ctx, slamX, groundY, slamZ);
      drawSprite(ctx, cornerImg, CORNER_COLS, tp < 0.28 ? 28 : 7, slamX, groundY, slamZ, -1);
      drawSprite(ctx, dannyImg, DANNY_COLS, tp < 0.45 ? 26 : 54, hx, groundY, 0, 1);
      if (tp >= 0.28 && tp < 0.72) {
        const rr = 14 + (tp - 0.28) * 78;
        ctx.strokeStyle = '#ffcf44';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(slamX, groundY - 2, rr, rr * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      const dir: 1 | -1 = variant === 'vault_behind_sor' ? 1 : -1;
      const ex = hx + dir * (14 + tp * 130);
      const ez = Math.max(0, 48 + tp * 10 - tp * tp * 92);
      drawShadow(ctx, hx, groundY, 0);
      drawShadow(ctx, ex, groundY, ez);
      drawSprite(ctx, cornerImg, CORNER_COLS, 28, ex, groundY, ez, dir === 1 ? -1 : 1, tp * 210 * dir);
      drawSprite(ctx, dannyImg, DANNY_COLS, tp < 0.35 ? 26 : 54, hx, groundY, 0, dir);
    }
    return;
  }

  if (flagKey === 'grappleVictimAnim') {
    const hx = cx - 18;
    const shake =
      variant === 'tension_shiver' && u > 0.62
        ? Math.floor(tSec * 36) % 2 === 0 ? 2 : -2
        : variant === 'struggle_and_gut'
          ? Math.round(Math.sin(tSec * 12) * 1)
          : 0;
    const hitNow = u > 0.38 && u < 0.52;
    const vf = hitNow ? 26 : Math.floor(tSec * 5.5) % 2 === 0 ? 24 : 25;
    drawShadow(ctx, hx, groundY, 0);
    drawShadow(ctx, hx + 32, groundY, 0);
    drawSprite(ctx, cornerImg, CORNER_COLS, variant === 'off' ? (hitNow ? 26 : 24) : vf, hx + 32 + shake, groundY, 0, -1);
    drawSprite(ctx, dannyImg, DANNY_COLS, hitNow ? 90 : 89, hx, groundY, 0, 1);
    if (variant === 'tension_shiver' && u > 0.62) {
      ctx.fillStyle = '#ffcf44';
      ctx.fillRect(hx + 22, groundY - 70 - Math.round((u * 12) % 6), 4, 2);
      ctx.fillRect(hx + 40, groundY - 68 - Math.round((u * 14) % 6), 4, 2);
    }
    return;
  }

  if (flagKey === 'grappleBowlingJuice') {
    const fx = cx - 110 + u * 215;
    const fz = Math.max(0, Math.sin(u * Math.PI) * 32);
    const pinHit = u > 0.48;
    // Standing pin Corner Punk
    const pinX = pinHit ? cx + 28 + (u - 0.48) * 90 : cx + 28;
    const pinZ = pinHit ? Math.max(0, Math.sin(Math.min(1, (u - 0.48) * 2.2) * Math.PI) * 26) : 0;
    drawShadow(ctx, pinX, groundY, pinZ);
    drawSprite(ctx, cornerImg, CORNER_COLS, pinHit ? 23 : 0, pinX, groundY, pinZ, -1);

    if (variant === 'bowling_chain') {
      for (let g = 3; g >= 1; g--) {
        const gx = fx - g * 14;
        const gz = Math.max(0, Math.sin(Math.max(0, u - g * 0.05) * Math.PI) * 32);
        drawSprite(ctx, cornerImg, CORNER_COLS, 28, gx, groundY, gz, -1, (u - g * 0.05) * 360, 0.28 / g);
      }
    }
    drawShadow(ctx, fx, groundY, fz);
    drawSprite(ctx, cornerImg, CORNER_COLS, 28, fx, groundY, fz, -1, variant === 'bowling_chain' ? u * 360 : 0);
    if (variant === 'heavy_skid_crash' && u > 0.72) {
      for (let s = 0; s < 4; s++) {
        ctx.fillStyle = s % 2 === 0 ? '#ffcf44' : '#dbe4f5';
        ctx.fillRect(Math.round(fx - 8 - s * 8), groundY - 3 - (s % 2) * 3, 6, 3);
      }
    }
    if (pinHit && u < 0.62) drawCrossGlint(ctx, cx + 26, groundY - 32, variant === 'bowling_chain' ? '#48e0f0' : '#ffcf44');
    return;
  }

  // grappleImpactPolish
  const hx = cx - 18;
  const isHoist = u > 0.55 && u < 0.8;
  const isKnee = u > 0.22 && u < 0.42;
  if (variant === 'cinematic_throw' && isHoist) {
    ctx.fillStyle = 'rgba(5, 6, 14, 0.45)';
    ctx.fillRect(0, 0, w, h);
  }
  drawShadow(ctx, hx, groundY, 0);
  if (isHoist) {
    drawShadow(ctx, hx + 4, groundY, 46);
    drawSprite(ctx, cornerImg, CORNER_COLS, 27, hx + 4, groundY, 46, -1);
    drawSprite(ctx, dannyImg, DANNY_COLS, 91, hx, groundY, 0, 1);
  } else if (u >= 0.8) {
    const rp = (u - 0.8) / 0.2;
    const rx = hx - 20 - rp * 86;
    drawSprite(ctx, cornerImg, CORNER_COLS, 28, rx, groundY, 34, 1);
    drawSprite(ctx, dannyImg, DANNY_COLS, 26, hx, groundY, 0, -1);
    if (variant === 'cinematic_throw') {
      ctx.fillStyle = 'rgba(72, 224, 240, 0.85)';
      ctx.fillRect(Math.round(hx - 62), groundY - 46, 48, 4);
    }
  } else {
    drawShadow(ctx, hx + 32, groundY, 0);
    drawSprite(ctx, cornerImg, CORNER_COLS, isKnee ? 26 : 24, hx + 32, groundY, 0, -1);
    drawSprite(ctx, dannyImg, DANNY_COLS, isKnee ? 90 : 89, hx, groundY, 0, 1);
    if (isKnee && variant !== 'off') {
      drawCrossGlint(ctx, hx + 25, groundY - 34);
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
