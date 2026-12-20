/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches (Batch 02).
 *
 * Uses real Streets of Grump spritesheets and stage roads loaded once into a
 * lightweight shared cache (with clean procedural fallback while loading).
 * Supports crisp Before/After Split-Screen Wipe rendering at identical timestamps.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

const PREVIEW_ASSETS = {
  danny: '../assets/sprites/hero-danny.png',
  brian: '../assets/sprites/hero-brian.png',
  arin: '../assets/sprites/hero-arin.png',
  punk: '../assets/sprites/enemy-corner.png',
  baki: '../assets/sprites/boss-baki.png',
  weapons: '../assets/sprites/held-weapons.png',
  items: '../assets/sprites/items.png',
  roadGlasgow: '../assets/art/road-glasgow.png',
  roadBerlin: '../assets/art/road-berlin.png',
  skyBerlin: '../assets/art/sky-berlin-night.png',
  midBerlin: '../assets/art/mid-berlin-street.png',
  skyGlasgow: '../assets/art/sky-glasgow-night.png',
  midGlasgow: '../assets/art/mid-glasgow-street.png',
  props: '../assets/sprites/props.png',
  corvid: '../assets/sprites/corvid.png'
} as const;

type AssetKey = keyof typeof PREVIEW_ASSETS;
const imageCache: Partial<Record<AssetKey, HTMLImageElement>> = {};
let assetsInitialized = false;

export function ensurePreviewAssetsLoaded(): void {
  if (assetsInitialized) return;
  assetsInitialized = true;
  (Object.keys(PREVIEW_ASSETS) as AssetKey[]).forEach((key) => {
    const img = new Image();
    img.src = PREVIEW_ASSETS[key];
    imageCache[key] = img;
  });
}

function imgReady(key: AssetKey): HTMLImageElement | null {
  const img = imageCache[key];
  return img && img.complete && img.naturalWidth > 0 ? img : null;
}

function drawTiled(
  ctx: CanvasRenderingContext2D,
  key: AssetKey,
  x: number,
  y: number,
  w: number,
  h: number,
  scrollX: number,
  fallbackColor: string
): void {
  const img = imgReady(key);
  if (!img) {
    ctx.fillStyle = fallbackColor;
    ctx.fillRect(x, y, w, h);
    return;
  }
  const tileW = Math.max(1, img.naturalWidth);
  const offset = ((scrollX % tileW) + tileW) % tileW;
  let drawX = x - offset;
  while (drawX < x + w) {
    ctx.drawImage(img, drawX, y, tileW, h);
    drawX += tileW;
  }
}

function drawSpriteCell(
  ctx: CanvasRenderingContext2D,
  key: AssetKey,
  cols: number,
  rows: number,
  frameIdx: number,
  cx: number,
  footY: number,
  scaleX: number,
  scaleY = scaleX,
  flipX = false,
  angleDeg = 0,
  alpha = 1
): boolean {
  const img = imgReady(key);
  if (!img) return false;
  const fw = img.naturalWidth / cols;
  const fh = img.naturalHeight / rows;
  const sx = (frameIdx % cols) * fw;
  const sy = Math.floor(frameIdx / cols) * fh;
  const dw = fw * Math.abs(scaleX);
  const dh = fh * Math.abs(scaleY);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(footY));
  if (angleDeg !== 0) ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.scale(flipX ? -1 : 1, scaleY < 0 ? -1 : 1);
  ctx.drawImage(img, sx, sy, fw, fh, -dw * 0.5, -dh * 0.92, dw, dh);
  ctx.restore();
  return true;
}

function drawStreetBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  realm: 'glasgow' | 'berlin',
  scrollX: number,
  yShift = 0
): void {
  const skyKey: AssetKey = realm === 'berlin' ? 'skyBerlin' : 'skyGlasgow';
  const midKey: AssetKey = realm === 'berlin' ? 'midBerlin' : 'midGlasgow';
  const roadKey: AssetKey = realm === 'berlin' ? 'roadBerlin' : 'roadGlasgow';
  drawTiled(ctx, skyKey, 0, Math.round(yShift * 0.3), w, 82, scrollX * 0.14, realm === 'berlin' ? '#120a24' : '#0b1224');
  drawTiled(ctx, midKey, 0, Math.round(10 + yShift * 0.65), w, 78, scrollX * 0.52, '#1a2035');
  drawTiled(ctx, roadKey, 0, 84, w, h - 84, scrollX, realm === 'berlin' ? '#1b1d26' : '#222634');
  ctx.fillStyle = 'rgba(5, 6, 14, 0.38)';
  ctx.fillRect(0, 83, w, 4);
}

function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.52): void {
  ctx.save();
  ctx.fillStyle = `rgba(5, 6, 14, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFallbackBody(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x - 10, y - 50, 20, 44);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(x - 5, y - 60, 10, 10);
}

function renderLivingIdleBreathing(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', 20);
  const ampY = variant === 'combat_bounce' ? 0.045 : variant === 'subtle_breath' ? 0.025 : 0;
  const ampX = variant === 'combat_bounce' ? 0.026 : variant === 'subtle_breath' ? 0.014 : 0;
  const rate = variant === 'combat_bounce' ? 5.6 : 3.6;
  const wave = Math.sin(t * rate);
  const sx = 0.78 * (1 - wave * ampX);
  const sy = 0.78 * (1 + wave * ampY);
  const swayY = variant === 'off' ? 0 : Math.round(wave * (variant === 'combat_bounce' ? 2.5 : 1.5));

  drawShadow(ctx, 114, 140, 18, 5);
  drawShadow(ctx, 214, 140, 18, 5);
  if (!drawSpriteCell(ctx, 'danny', 8, 8, 56, 114, 140, sx, sy)) {
    drawFallbackBody(ctx, 114, 140, '#3fa9f5');
  }
  const wImg = imgReady('weapons');
  if (wImg) {
    const cw = wImg.naturalWidth / 12;
    ctx.drawImage(wImg, 5 * cw, 0, cw, wImg.naturalHeight, 108, 72 + swayY, 44, 44);
  }
  if (!drawSpriteCell(ctx, 'punk', 4, 4, 0, 214, 140, 0.74 * (1 + wave * ampX), 0.74 * (1 - wave * ampY), true)) {
    drawFallbackBody(ctx, 214, 140, '#f97316');
  }
  if (variant !== 'off' && Math.sin(t * 2.2) > 0.75) {
    ctx.fillStyle = 'rgba(219, 228, 245, 0.6)';
    ctx.fillRect(92, 134, 6, 3);
    ctx.fillRect(85, 132, 4, 3);
  }
}

function renderKnockdownTumbleArc(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 14);
  const cyc = (t % 2.0) / 2.0;
  const ex = 90 + cyc * 140;
  const arc = cyc < 0.58 ? Math.sin((cyc / 0.58) * Math.PI) * 58 : cyc < 0.76 ? Math.sin(((cyc - 0.58) / 0.18) * Math.PI) * 14 : 0;
  const vz = Math.cos((cyc / 0.58) * Math.PI);
  const angle =
    variant === 'off' || arc <= 2
      ? 0
      : variant === 'acrobatic_tumble'
        ? cyc * 720
        : Math.max(-28, Math.min(24, -vz * 28));
  const riseScale = variant !== 'off' && cyc > 0.78 ? 1 - (1 - (cyc - 0.78) / 0.22) * 0.22 : 1;

  drawShadow(ctx, ex, 142, Math.max(8, 17 - arc * 0.1), 5);
  if (!drawSpriteCell(ctx, 'punk', 4, 4, 6, ex, 142 - arc, 0.7 * (2 - riseScale), 0.7 * riseScale, true, angle)) {
    drawFallbackBody(ctx, ex, 142 - arc, '#f97316');
  }
  if (variant !== 'off' && cyc >= 0.55 && cyc <= 0.8) {
    ctx.fillStyle = 'rgba(219, 228, 245, 0.72)';
    const dx = (cyc - 0.55) * 48;
    ctx.fillRect(ex - 12 - dx, 137, 7, 3);
    ctx.fillRect(ex - 20 - dx * 0.7, 135, 5, 3);
  }
}

function renderComboMomentumGhosts(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'berlin', t * 40);
  const cyc = (t % 1.4) / 1.4;
  const hx = 68 + cyc * 170;
  drawShadow(ctx, hx, 140, 17, 5);
  if (variant !== 'off') {
    const count = variant === 'hyper_trail' ? 4 : 3;
    for (let i = count; i >= 1; i--) {
      ctx.save();
      drawSpriteCell(ctx, 'brian', 8, 8, 21, hx - i * 18, 140, 0.74, 0.74, false, 0, 0.42 / i);
      ctx.restore();
    }
    if (variant === 'hyper_trail') {
      ctx.fillStyle = 'rgba(72, 224, 240, 0.8)';
      ctx.fillRect(hx - 48, 102, 16, 2);
      ctx.fillRect(hx - 62, 118, 18, 2);
    }
  }
  if (!drawSpriteCell(ctx, 'brian', 8, 8, 21, hx, 140, 0.74)) {
    drawFallbackBody(ctx, hx, 140, '#a855f7');
  }
}

function renderBossPhaseAura(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'berlin', 0);
  const bx = 160;
  const by = 142;
  drawShadow(ctx, bx, by, 26, 7);
  if (variant !== 'off') {
    const pulse = 0.5 + 0.5 * Math.sin(t * (variant === 'wrath_overdrive' ? 8 : 5));
    ctx.strokeStyle = `rgba(249, 115, 22, ${0.42 + pulse * 0.45})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(bx, by + 1, 34 + pulse * 8, 10 + pulse * 3, 0, 0, Math.PI * 2);
    ctx.stroke();

    const emberCount = variant === 'wrath_overdrive' ? 12 : 7;
    for (let i = 0; i < emberCount; i++) {
      const p = (t * 0.9 + i / emberCount) % 1;
      const ex = bx + Math.sin(i * 2.1 + t * 3) * 28;
      const ey = by - 8 - p * 84;
      ctx.fillStyle = i % 3 === 0 ? `rgba(255,255,255,${1 - p})` : `rgba(249,115,22,${1 - p})`;
      ctx.fillRect(Math.round(ex), Math.round(ey), variant === 'wrath_overdrive' && i % 2 === 0 ? 3 : 2, 3);
    }
    if (variant === 'wrath_overdrive' && pulse > 0.72) {
      drawSpriteCell(ctx, 'baki', 4, 4, 15, bx, by, 0.72, 0.72, true, 0, 0.25);
    }
  }
  if (!drawSpriteCell(ctx, 'baki', 4, 4, 0, bx, by, 0.68, 0.68, true)) {
    drawFallbackBody(ctx, bx, by, '#ef4444');
  }
}

function renderStageJourneyShift(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  const prog = (t % 4.0) / 4.0;
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 62);
  if (variant !== 'off') {
    const a = variant === 'vivid_districts' ? 0.34 : 0.2;
    const col = prog < 0.5
      ? `rgba(56, 189, 248, ${a * (1 - prog * 2)})`
      : `rgba(249, 115, 22, ${a * ((prog - 0.5) * 2)})`;
    ctx.fillStyle = col;
    ctx.fillRect(0, 0, w, 84);
    ctx.fillStyle = `rgba(192, 132, 252, ${a * Math.sin(prog * Math.PI) * 0.85})`;
    ctx.fillRect(0, 0, w, 84);
  }
  drawShadow(ctx, 130, 142, 16, 5);
  drawSpriteCell(ctx, 'danny', 8, 8, Math.floor(t * 10) % 8, 130, 142, 0.72);
}

function renderCompactStagePacing(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  ctx.fillStyle = '#0d1020';
  ctx.fillRect(0, 0, w, h);
  drawTiled(ctx, 'skyGlasgow', 0, 0, w, 46, t * 20, '#0b1224');
  ctx.fillStyle = '#181e34';
  ctx.fillRect(18, 66, w - 36, 44);
  ctx.strokeStyle = '#3b4466';
  ctx.strokeRect(18, 66, w - 36, 44);

  const scale = variant === 'arcade_brisk' ? 0.64 : variant === 'tight_street' ? 0.76 : 1.0;
  const trackW = (w - 60) * scale;
  const sx = 30;
  ctx.fillStyle = '#242b47';
  ctx.fillRect(sx, 86, trackW, 6);

  const nodes = [0, 0.31, 0.62, 0.94];
  for (let i = 0; i < nodes.length; i++) {
    const nx = sx + nodes[i] * trackW;
    ctx.fillStyle = i === 3 ? '#e63946' : '#48e0f0';
    ctx.fillRect(Math.round(nx - 6), 80, 12, 18);
  }
  const px = sx + ((t * (variant === 'arcade_brisk' ? 0.42 : variant === 'tight_street' ? 0.34 : 0.25)) % 1) * trackW;
  ctx.fillStyle = '#ffcf44';
  ctx.fillRect(Math.round(px - 4), 70, 8, 8);
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#e8eefc';
  const lbl = variant === 'arcade_brisk' ? '2420px (-36%)' : variant === 'tight_street' ? '2900px (-24%)' : '3820px (ORIGINAL)';
  ctx.fillText(lbl, 22, 134);
}

function renderDepthCameraParallax(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  const lane = Math.sin(t * 2.2);
  const shiftScale = variant === 'cinematic_pan' ? 1.6 : variant === 'subtle_25d' ? 1.0 : 0;
  const lookX = shiftScale > 0 ? Math.sin(t * 1.4) * 18 * shiftScale : 0;
  drawStreetBackdrop(ctx, w, h, 'glasgow', 40 + lookX, lane * 8 * shiftScale);
  const hy = Math.round(126 + lane * 20);
  drawShadow(ctx, 146 - lookX * 0.4, hy, 16, 5);
  drawSpriteCell(ctx, 'danny', 8, 8, 8, 146 - lookX * 0.4, hy, 0.72);
}

function renderAmbientStageLife(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 24);
  if (variant !== 'off') {
    const birdCount = variant === 'bustling_world' ? 4 : 2;
    for (let i = 0; i < birdCount; i++) {
      const bx = ((t * (38 + i * 10) + i * 95) % (w + 60)) - 30;
      const by = 24 + (i % 3) * 14 + Math.sin(t * 3 + i) * 4;
      const cImg = imgReady('corvid');
      if (cImg) {
        const fw = cImg.naturalWidth / 4;
        ctx.save();
        ctx.globalAlpha = 0.72;
        ctx.drawImage(cImg, (2 + (Math.floor(t * 8 + i) % 2)) * fw, 0, fw, cImg.naturalHeight, bx, by, 22, 16);
        ctx.restore();
      } else {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(bx, by, 8, 3);
      }
    }
    const wispCount = variant === 'bustling_world' ? 6 : 3;
    for (let i = 0; i < wispCount; i++) {
      const p = (t * 0.65 + i / wispCount) % 1;
      const wx = 44 + i * 48 + Math.sin(t * 2 + i) * 4;
      const wy = 84 - p * 32;
      ctx.fillStyle = `rgba(216, 236, 255, ${0.24 * Math.sin(p * Math.PI)})`;
      ctx.fillRect(Math.round(wx), Math.round(wy), 12, 6);
    }
  }
  drawShadow(ctx, 160, 140, 16, 5);
  drawSpriteCell(ctx, 'danny', 8, 8, 8, 160, 140, 0.72);
}

function renderWetStreetReflections(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'berlin', t * 18);
  const hx = 118;
  const ex = 212;
  const hy = 122;
  const jump = Math.max(0, Math.sin(t * 2.4)) * 18;
  const ripple = variant === 'shimmer_puddle' ? Math.sin(t * 9) * 2 : 0;

  if (variant !== 'off') {
    const a = variant === 'shimmer_puddle' ? 0.28 : 0.18;
    drawSpriteCell(ctx, 'brian', 8, 8, 8, hx + ripple, hy + jump * 0.6 + 2, 0.72, -0.52, false, 0, a * (1 - jump / 70));
    if (variant === 'shimmer_puddle') {
      drawSpriteCell(ctx, 'punk', 4, 4, 0, ex - ripple, hy + 2, 0.66, -0.48, true, 0, a * 0.9);
    }
  }
  drawShadow(ctx, hx, hy, Math.max(10, 16 - jump * 0.2), 5);
  drawShadow(ctx, ex, hy, 16, 5);
  drawSpriteCell(ctx, 'brian', 8, 8, 8, hx, hy - jump, 0.72);
  drawSpriteCell(ctx, 'punk', 4, 4, 0, ex, hy, 0.66, 0.66, true);
}

function renderStreetDebrisAndSplashes(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', 0);
  const cyc = (t % 1.8) / 1.8;
  if (variant !== 'off') {
    // Scorch mark
    ctx.fillStyle = 'rgba(5, 6, 14, 0.42)';
    ctx.beginPath();
    ctx.ellipse(216, 134, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // Footstep puddle ripple
    const rp = (t * 1.4) % 1;
    ctx.strokeStyle = `rgba(155, 226, 255, ${0.85 * (1 - rp)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(104, 138, 6 + rp * 18, 2 + rp * 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    // Bouncing rubble chunks
    const count = variant === 'persistent_chaos' ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const p = Math.min(1, cyc * 1.5);
      const bounce = p < 1 ? Math.abs(Math.sin(p * Math.PI * 2)) * (1 - p) * 24 : 0;
      const cx = 196 + (i - count / 2) * 14 + p * (i % 2 === 0 ? 12 : -10);
      ctx.fillStyle = i % 2 === 0 ? '#d97706' : '#92400e';
      ctx.fillRect(Math.round(cx), Math.round(134 - bounce), 5, 4);
    }
  }
  const pImg = imgReady('props');
  if (pImg) {
    const fw = pImg.naturalWidth / 17;
    ctx.drawImage(pImg, (variant === 'off' ? 0 : 2) * fw, 0, fw, pImg.naturalHeight, 186, 78, 52, 68);
  }
  drawShadow(ctx, 104, 138, 16, 5);
  drawSpriteCell(ctx, 'danny', 8, 8, Math.floor(t * 10) % 8, 104, 138, 0.72);
}

function renderFinisherSpotlight(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'berlin', 0);
  const cyc = (t % 1.8) / 1.8;
  const active = cyc > 0.18 && cyc < 0.78;
  if (variant !== 'off' && active) {
    const fade = 1 - (cyc - 0.18) / 0.6;
    ctx.fillStyle = `rgba(5, 6, 14, ${0.56 * fade})`;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = `rgba(255, 207, 68, ${0.9 * fade})`;
    ctx.lineWidth = 2;
    const r = 18 + (1 - fade) * 44;
    ctx.beginPath();
    ctx.ellipse(160, 114, r, r * 0.75, 0, 0, Math.PI * 2);
    ctx.stroke();
    if (variant === 'hero_flash_cut') {
      ctx.fillStyle = `rgba(255, 207, 68, ${0.9 * fade})`;
      ctx.fillRect(0, 96, w, 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${0.9 * fade})`;
      ctx.fillRect(0, 124, w, 2);
    }
  }
  drawShadow(ctx, 160, 140, 18, 5);
  drawSpriteCell(ctx, 'danny', 8, 8, active ? 25 : 8, 160, 140, 0.74);
}

function renderTagAssistChoreo(ctx: CanvasRenderingContext2D, variant: string, t: number, w: number, h: number): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', 0);
  const cyc = (t % 1.8) / 1.8;
  drawShadow(ctx, 160, 140, 17, 5);
  if (variant !== 'off' && cyc < 0.45) {
    const p = cyc / 0.45;
    drawSpriteCell(ctx, 'danny', 8, 8, 8, 160 - p * 44, 140 - p * 54, 0.68, 0.68, false, -p * 20, 0.75 * (1 - p));
    if (variant === 'duo_handshake') {
      ctx.strokeStyle = `rgba(255, 207, 68, ${0.9 * (1 - p)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(152, 110, 22 + p * 8, -Math.PI * 0.8, Math.PI * 0.1);
      ctx.stroke();
      ctx.strokeStyle = `rgba(72, 224, 240, ${0.9 * (1 - p)})`;
      ctx.beginPath();
      ctx.arc(168, 110, 22 + p * 8, -Math.PI * 0.1, Math.PI * 0.8);
      ctx.stroke();
    }
    const dropY = (1 - Math.min(1, p * 1.4)) * -44;
    drawSpriteCell(ctx, 'brian', 8, 8, 24, 160, 140 + dropY, 0.72);
  } else {
    drawSpriteCell(ctx, cyc < 0.45 ? 'danny' : 'brian', 8, 8, 8, 160, 140, 0.72);
  }
}

export function renderPitchPreviewFrame(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  tSec: number,
  w: number,
  h: number
): void {
  ctx.clearRect(0, 0, w, h);
  switch (flagKey) {
    case 'livingIdleBreathing':
      renderLivingIdleBreathing(ctx, variant, tSec, w, h);
      break;
    case 'knockdownTumbleArc':
      renderKnockdownTumbleArc(ctx, variant, tSec, w, h);
      break;
    case 'comboMomentumGhosts':
      renderComboMomentumGhosts(ctx, variant, tSec, w, h);
      break;
    case 'bossPhaseAura':
      renderBossPhaseAura(ctx, variant, tSec, w, h);
      break;
    case 'stageJourneyShift':
      renderStageJourneyShift(ctx, variant, tSec, w, h);
      break;
    case 'compactStagePacing':
      renderCompactStagePacing(ctx, variant, tSec, w, h);
      break;
    case 'depthCameraParallax':
      renderDepthCameraParallax(ctx, variant, tSec, w, h);
      break;
    case 'ambientStageLife':
      renderAmbientStageLife(ctx, variant, tSec, w, h);
      break;
    case 'wetStreetReflections':
      renderWetStreetReflections(ctx, variant, tSec, w, h);
      break;
    case 'streetDebrisAndSplashes':
      renderStreetDebrisAndSplashes(ctx, variant, tSec, w, h);
      break;
    case 'finisherSpotlight':
      renderFinisherSpotlight(ctx, variant, tSec, w, h);
      break;
    case 'tagAssistChoreo':
      renderTagAssistChoreo(ctx, variant, tSec, w, h);
      break;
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

  // Left side: BEFORE (off)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, h);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, 'off', tSec, w, h);
  ctx.restore();

  // Right side: AFTER (selected variant)
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, w - splitX, h);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, variant, tSec, w, h);
  ctx.restore();

  // Divider handle
  ctx.fillStyle = '#05060e';
  ctx.fillRect(splitX - 1, 0, 3, h);
  ctx.fillStyle = '#ffcf44';
  ctx.fillRect(splitX, 0, 1, h);

  // Compact labels
  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = 'rgba(5, 6, 14, 0.78)';
  ctx.fillRect(4, 4, 46, 13);
  ctx.fillRect(w - 84, 4, 80, 13);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('BEFORE', 8, 13);
  ctx.fillStyle = '#48e0f0';
  ctx.fillText(variantLabel.slice(0, 12).toUpperCase(), w - 80, 13);
}
