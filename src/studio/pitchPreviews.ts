/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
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
  raceBikes: '../assets/sprites/race-bikes.png',
  roadGlasgow: '../assets/art/road-glasgow.png',
  roadBerlin: '../assets/art/road-berlin.png',
  skyBerlin: '../assets/art/sky-berlin-night.png',
  midBerlin: '../assets/art/mid-berlin-street.png',
  skyGlasgow: '../assets/art/sky-glasgow-night.png',
  midGlasgow: '../assets/art/mid-glasgow-street.png',
  roadRift: '../assets/art/road-rift-highway.png',
  skyRift: '../assets/art/sky-rift-highway.png'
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
  scale: number,
  flipX = false
): boolean {
  const img = imgReady(key);
  if (!img) return false;
  const fw = img.naturalWidth / cols;
  const fh = img.naturalHeight / rows;
  const sx = (frameIdx % cols) * fw;
  const sy = Math.floor(frameIdx / cols) * fh;
  const dw = fw * scale;
  const dh = fh * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(Math.round(cx), Math.round(footY));
  if (flipX) ctx.scale(-1, 1);
  ctx.drawImage(img, sx, sy, fw, fh, -dw * 0.5, -dh * 0.9, dw, dh);
  ctx.restore();
  return true;
}

function drawStreetBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  realm: 'glasgow' | 'berlin',
  scrollX: number
): void {
  const skyKey: AssetKey = realm === 'berlin' ? 'skyBerlin' : 'skyGlasgow';
  const midKey: AssetKey = realm === 'berlin' ? 'midBerlin' : 'midGlasgow';
  const roadKey: AssetKey = realm === 'berlin' ? 'roadBerlin' : 'roadGlasgow';
  drawTiled(ctx, skyKey, 0, 0, w, 78, scrollX * 0.14, realm === 'berlin' ? '#120a24' : '#0b1224');
  drawTiled(ctx, midKey, 0, 12, w, 76, scrollX * 0.52, '#1a2035');
  drawTiled(ctx, roadKey, 0, 82, w, h - 82, scrollX, realm === 'berlin' ? '#1b1d26' : '#222634');
  ctx.fillStyle = 'rgba(5, 6, 14, 0.35)';
  ctx.fillRect(0, 81, w, 4);
}

function drawShadow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha = 0.52): void {
  ctx.save();
  ctx.fillStyle = `rgba(5, 6, 14, ${alpha})`;
  ctx.beginPath();
  ctx.ellipse(Math.round(x), Math.round(y), rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawHeroFallback(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(x - 10, y - 52, 20, 44);
  ctx.fillStyle = '#fef3c7';
  ctx.fillRect(x - 6, y - 62, 12, 12);
}

function renderPopupBackdrop(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 18);
  const cyc = (t % 1.4) / 1.4;
  const hit = cyc > 0.12;
  const heroX = 112 + (cyc < 0.25 ? Math.sin(cyc * Math.PI * 4) * 14 : 0);
  const enemyX = 192 + (hit ? Math.min(18, (cyc - 0.12) * 32) : 0);

  drawShadow(ctx, heroX, 136, 16, 5);
  drawShadow(ctx, enemyX, 136, 16, 5);
  if (!drawSpriteCell(ctx, 'danny', 8, 8, hit && cyc < 0.35 ? 16 : 8, heroX, 136, 0.72)) {
    drawHeroFallback(ctx, heroX, 136, '#3fa9f5');
  }
  if (!drawSpriteCell(ctx, 'punk', 4, 4, hit && cyc < 0.45 ? 4 : 0, enemyX, 136, 0.68, true)) {
    drawHeroFallback(ctx, enemyX, 136, '#f97316');
  }

  if (hit && cyc < 0.92) {
    const p = (cyc - 0.12) / 0.8;
    const alpha = Math.max(0, 1 - p * p);
    const pop = variant === 'off' ? 1 : p < 0.18 ? 1.38 - p * 2.1 : 1;
    const arcX = variant === 'off' ? 0 : p * 18;
    const arcY = variant === 'off' ? p * 26 : Math.sin(p * Math.PI * 0.85) * 34;

    const items = [
      { label: '24!', x: 184 + arcX, y: 88 - arcY, col: '#ffe066', crit: true },
      { label: 'BACK HIT! +100', x: 158, y: 60 - p * 18, col: '#48e0f0', crit: false }
    ];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const item of items) {
      ctx.save();
      ctx.translate(Math.round(item.x), Math.round(item.y));
      ctx.scale(pop, pop);
      if (variant === 'arcade_pill') {
        const tw = ctx.measureText(item.label).width + 12;
        ctx.fillStyle = 'rgba(7, 9, 20, 0.88)';
        ctx.fillRect(-tw / 2, -9, tw, 18);
        ctx.strokeStyle = item.col;
        ctx.lineWidth = 1;
        ctx.strokeRect(-tw / 2, -9, tw, 18);
        ctx.fillStyle = item.col;
        ctx.fillRect(-tw / 2 + 1, -8, 2, 16);
      }
      if (variant !== 'off') {
        ctx.fillStyle = '#05060e';
        ctx.fillText(item.label, 1.5, 1.5);
      }
      ctx.fillStyle = item.col;
      ctx.fillText(item.label, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }
}

function renderHpTrail(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = '#080b16';
  ctx.fillRect(0, 0, w, h);
  drawStreetBackdrop(ctx, w, h, 'berlin', 10);
  ctx.fillStyle = 'rgba(5,6,14,0.68)';
  ctx.fillRect(0, 0, w, h);

  const cyc = (t % 2.4) / 2.4;
  const hpFrac = cyc < 0.2 ? 0.86 : cyc < 0.55 ? 0.54 : 0.36;
  const regenFrac = Math.min(0.95, hpFrac + 0.24);
  const trailFrac =
    variant === 'off'
      ? hpFrac
      : cyc < 0.2
        ? 0.86
        : cyc < 0.34
          ? 0.86
          : cyc < 0.55
            ? Math.max(0.54, 0.86 - ((cyc - 0.34) / 0.21) * 0.32)
            : cyc < 0.68
              ? 0.54
              : Math.max(0.36, 0.54 - ((cyc - 0.68) / 0.2) * 0.18);

  const barX = 48;
  const barY = 58;
  const barW = w - 96;
  const barH = 18;

  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.fillStyle = '#ffcf44';
  ctx.fillText('DANNY', barX, barY - 12);
  ctx.fillStyle = '#9ca4c0';
  ctx.fillText(variant === 'off' ? 'Instant snap HP' : 'Delayed trail + gray regen', barX + 68, barY - 12);

  ctx.fillStyle = '#5c1118';
  ctx.fillRect(barX, barY, barW, barH);
  ctx.strokeStyle = '#3b4466';
  ctx.lineWidth = 2;
  ctx.strokeRect(barX, barY, barW, barH);

  if (variant !== 'off') {
    ctx.fillStyle = variant === 'pulse_glow' ? '#ffffff' : '#ff5555';
    ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * trailFrac), barH - 2);
    const pulse = 0.5 + 0.5 * Math.sin(t * 9);
    ctx.fillStyle =
      variant === 'pulse_glow'
        ? `rgba(${Math.round(103 - pulse * 29)}, ${Math.round(232 - pulse * 10)}, ${Math.round(249 - pulse * 121)}, ${0.5 + 0.35 * pulse})`
        : 'rgba(203, 213, 225, 0.68)';
    ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * regenFrac), barH - 2);
  }
  ctx.fillStyle = hpFrac <= 0.38 ? '#ff4444' : '#ffd633';
  ctx.fillRect(barX + 1, barY + 1, Math.round((barW - 2) * hpFrac), barH - 2);

  if (variant === 'pulse_glow') {
    ctx.fillStyle = 'rgba(5, 6, 14, 0.72)';
    for (let q = 1; q <= 3; q++) {
      ctx.fillRect(Math.round(barX + (barW * q) / 4), barY + 1, 2, barH - 2);
    }
  }

  // Mini bench bars
  const benchY = 98;
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.fillText('BENCH REGEN:', barX, benchY + 8);
  const bench = [
    { x: barX + 86, col: '#e63946', hp: 0.58, reg: 0.82 },
    { x: barX + 150, col: '#f59e0b', hp: 0.42, reg: 0.68 }
  ];
  for (const b of bench) {
    ctx.fillStyle = '#261218';
    ctx.fillRect(b.x, benchY, 54, 10);
    if (variant !== 'off') {
      ctx.fillStyle = variant === 'pulse_glow' ? 'rgba(74,222,128,0.7)' : 'rgba(203,213,225,0.65)';
      ctx.fillRect(b.x + 1, benchY + 1, Math.round(52 * b.reg), 8);
    }
    ctx.fillStyle = b.col;
    ctx.fillRect(b.x + 1, benchY + 1, Math.round(52 * b.hp), 8);
    ctx.strokeStyle = '#3f4a70';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x, benchY, 54, 10);
  }

  // Enemy chip bar preview
  const ey = 132;
  ctx.fillStyle = '#ffb454';
  ctx.fillText('BAKI', barX, ey - 6);
  ctx.fillStyle = '#261014';
  ctx.fillRect(barX, ey, barW, 12);
  if (variant !== 'off') {
    ctx.fillStyle = variant === 'pulse_glow' ? '#ffffff' : '#fff3b0';
    ctx.fillRect(barX + 1, ey + 1, Math.round((barW - 2) * trailFrac), 10);
  }
  ctx.fillStyle = '#3be07e';
  ctx.fillRect(barX + 1, ey + 1, Math.round((barW - 2) * hpFrac), 10);
}

function renderLaneDepthGuide(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 12);
  const heroY = 122 + Math.sin(t * 2.1) * 20;
  const e1 = { x: 198, y: 108 };
  const e2 = { x: 248, y: 138 };

  if (variant === 'tactical_ticks') {
    ctx.strokeStyle = 'rgba(255, 207, 68, 0.42)';
    ctx.lineWidth = 1.5;
    for (let dx = -70; dx <= 70; dx += 14) {
      if (Math.abs(dx) < 16) continue;
      ctx.beginPath();
      ctx.moveTo(92 + dx - 3, heroY + 2);
      ctx.lineTo(92 + dx + 3, heroY + 2);
      ctx.stroke();
    }
  }

  const enemies = [e1, e2];
  for (const en of enemies) {
    drawShadow(ctx, en.x, en.y + 2, 16, 5);
    const aligned = Math.abs(en.y - heroY) <= 13;
    if (aligned && variant !== 'off') {
      const pulse = 0.72 + 0.28 * Math.sin(t * 10);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 207, 68, ${0.85 * pulse})`;
      ctx.lineWidth = 2;
      if (variant === 'shadow_lock') {
        ctx.beginPath();
        ctx.ellipse(en.x, en.y + 2, 23, 8, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(en.x - 27, en.y - 2);
        ctx.lineTo(en.x - 27, en.y + 6);
        ctx.moveTo(en.x + 27, en.y - 2);
        ctx.lineTo(en.x + 27, en.y + 6);
        ctx.stroke();
      } else {
        const hw = 24;
        const hh = 9;
        ctx.beginPath();
        ctx.moveTo(en.x - hw, en.y + 2 - hh + 4); ctx.lineTo(en.x - hw, en.y + 2 - hh); ctx.lineTo(en.x - hw + 6, en.y + 2 - hh);
        ctx.moveTo(en.x + hw, en.y + 2 - hh + 4); ctx.lineTo(en.x + hw, en.y + 2 - hh); ctx.lineTo(en.x + hw - 6, en.y + 2 - hh);
        ctx.moveTo(en.x - hw, en.y + 2 + hh - 4); ctx.lineTo(en.x - hw, en.y + 2 + hh); ctx.lineTo(en.x - hw + 6, en.y + 2 + hh);
        ctx.moveTo(en.x + hw, en.y + 2 + hh - 4); ctx.lineTo(en.x + hw, en.y + 2 + hh); ctx.lineTo(en.x + hw - 6, en.y + 2 + hh);
        ctx.stroke();
        ctx.fillStyle = '#ffcf44';
        for (let x = 114; x < en.x - 24; x += 12) {
          ctx.fillRect(x, heroY + 1, 3, 2);
        }
      }
      ctx.restore();
    }
    if (!drawSpriteCell(ctx, 'punk', 4, 4, 0, en.x, en.y, 0.62, true)) {
      drawHeroFallback(ctx, en.x, en.y, '#ef4444');
    }
  }

  drawShadow(ctx, 92, heroY + 2, 16, 5);
  if (!drawSpriteCell(ctx, 'danny', 8, 8, 0 + (Math.floor(t * 8) % 8), 92, heroY, 0.66)) {
    drawHeroFallback(ctx, 92, heroY, '#3fa9f5');
  }
}

function renderHitImpactJuice(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', 20);
  const cyc = (t % 1.5) / 1.5;
  const striking = cyc >= 0.14 && cyc < 0.56;
  const fxP = striking ? (cyc - 0.14) / 0.42 : 0;

  if (variant === 'comic_burst' && striking && fxP < 0.55) {
    ctx.fillStyle = `rgba(38, 8, 42, ${0.65 * (1 - fxP / 0.55)})`;
    ctx.fillRect(0, 0, w, h);
  }

  drawShadow(ctx, 118, 138, 17, 5);
  drawShadow(ctx, 198, 138, 17, 5);
  if (!drawSpriteCell(ctx, 'arin', 8, 8, striking ? 23 : 8, 118, 138, 0.72)) {
    drawHeroFallback(ctx, 118, 138, '#f59e0b');
  }
  if (!drawSpriteCell(ctx, 'punk', 4, 4, striking ? 4 : 0, 198 + (striking ? 12 : 0), 138, 0.68, true)) {
    drawHeroFallback(ctx, 198, 138, '#ef4444');
  }

  if (striking) {
    const cx = 176;
    const cy = 104;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - fxP);
    if (variant === 'off') {
      ctx.fillStyle = '#ffe066';
      ctx.fillRect(cx - 8, cy - 2, 16, 4);
      ctx.fillRect(cx - 2, cy - 8, 4, 16);
    } else if (variant === 'comic_burst') {
      ctx.translate(cx, cy);
      ctx.scale(0.65 + fxP * 0.75, 0.65 + fxP * 0.75);
      ctx.fillStyle = '#ffcf44';
      ctx.beginPath();
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const r = i % 2 === 0 ? (Math.cos(ang) > 0 ? 44 : 28) : 10;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 14 + fxP * 32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#48e0f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, 22 + fxP * 44, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const left = i % 2 === 0;
        const ly = 26 + i * 22;
        const lw = 54;
        ctx.fillStyle = i % 3 === 0 ? '#ffcf44' : '#ffffff';
        ctx.fillRect(left ? 0 - fxP * 30 : w - lw + fxP * 30, ly, lw, 2.5);
      }
    }
    ctx.restore();
  }
}

function renderSquashStretch(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', 0);
  const cyc = (t % 1.35) / 1.35;
  let z = 0;
  let sx = 1;
  let sy = 1;
  const amp = variant === 'off' ? 0 : variant === 'expressive_cartoon' ? 1.6 : 1.0;

  if (cyc < 0.14) {
    // crouch anticipation
    sx = 1 + 0.14 * amp;
    sy = 1 - 0.14 * amp;
  } else if (cyc < 0.62) {
    const jp = (cyc - 0.14) / 0.48;
    z = Math.sin(jp * Math.PI) * 46;
    const edge = Math.abs(Math.cos(jp * Math.PI));
    sx = 1 - 0.1 * edge * amp;
    sy = 1 + 0.12 * edge * amp;
  } else if (cyc < 0.78) {
    const lp = 1 - (cyc - 0.62) / 0.16;
    sx = 1 + 0.16 * lp * amp;
    sy = 1 - 0.16 * lp * amp;
  }

  const x = w * 0.5;
  const floorY = 142;
  drawShadow(ctx, x, floorY + 2, Math.max(8, 17 - z * 0.16), 5);
  ctx.save();
  ctx.translate(x, floorY - z);
  ctx.scale(sx, sy);
  if (!drawSpriteCell(ctx, 'danny', 8, 8, z > 8 ? 11 : 8, 0, 0, 0.8)) {
    drawHeroFallback(ctx, 0, 0, '#3fa9f5');
  }
  ctx.restore();

  ctx.fillStyle = '#9ca4c0';
  ctx.font = 'bold 10px ui-monospace, monospace';
  ctx.fillText(`SCALE ${sx.toFixed(2)}x / ${sy.toFixed(2)}x`, 12, 18);
}

function renderTelegraphClarity(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'berlin', 8);
  const cyc = (t % 1.8) / 1.8;
  const bossX = cyc < 0.68 ? 228 : 228 - ((cyc - 0.68) / 0.32) * 140;
  const bossY = 128;
  const windupP = Math.min(1, cyc / 0.68);

  if (cyc < 0.68 && variant === 'chevron_lane') {
    ctx.fillStyle = `rgba(255, 82, 82, ${0.18 + windupP * 0.12})`;
    ctx.fillRect(bossX - 175, bossY - 13, 175, 26);
    ctx.strokeStyle = 'rgba(255, 82, 82, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bossX - 175, bossY - 13, 175, 26);
    const shift = (t * 85) % 34;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const cx = bossX - 24 - i * 38 - shift * 0.6;
      ctx.beginPath();
      ctx.moveTo(cx + 8, bossY - 7);
      ctx.lineTo(cx, bossY);
      ctx.lineTo(cx + 8, bossY + 7);
      ctx.stroke();
    }
  } else if (cyc < 0.68 && variant === 'rim_beacon') {
    ctx.strokeStyle = '#ff5252';
    ctx.lineWidth = 2;
    const bw = 30;
    const bh = 10;
    ctx.beginPath();
    ctx.moveTo(bossX - bw, bossY - bh + 5); ctx.lineTo(bossX - bw, bossY - bh); ctx.lineTo(bossX - bw + 7, bossY - bh);
    ctx.moveTo(bossX + bw, bossY - bh + 5); ctx.lineTo(bossX + bw, bossY - bh); ctx.lineTo(bossX + bw - 7, bossY - bh);
    ctx.moveTo(bossX - bw, bossY + bh - 5); ctx.lineTo(bossX - bw, bossY + bh); ctx.lineTo(bossX - bw + 7, bossY + bh);
    ctx.moveTo(bossX + bw, bossY + bh - 5); ctx.lineTo(bossX + bw, bossY + bh); ctx.lineTo(bossX + bw - 7, bossY + bh);
    ctx.stroke();
  }

  drawShadow(ctx, 76, 128, 16, 5);
  drawShadow(ctx, bossX, bossY, 22, 7);
  if (!drawSpriteCell(ctx, 'brian', 8, 8, 8, 76, 128, 0.66)) drawHeroFallback(ctx, 76, 128, '#e63946');
  if (!drawSpriteCell(ctx, 'baki', 4, 4, cyc >= 0.68 ? 5 : 0, bossX, bossY, 0.66, true)) {
    drawHeroFallback(ctx, bossX, bossY, '#f59e0b');
  }

  if (cyc < 0.68) {
    const gx = bossX - 18;
    const gy = bossY - 62;
    if (variant === 'rim_beacon') {
      ctx.strokeStyle = '#05060e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(gx, gy, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ff5252';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(gx, gy, 12, -Math.PI / 2, -Math.PI / 2 + windupP * Math.PI * 2);
      ctx.stroke();
    } else {
      const r = 10 + Math.sin(t * 16) * 2;
      if (variant === 'chevron_lane') {
        ctx.strokeStyle = '#05060e';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(gx - r - 2, gy); ctx.lineTo(gx + r + 2, gy);
        ctx.moveTo(gx, gy - r - 2); ctx.lineTo(gx, gy + r + 2);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ff5252';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(gx - r, gy); ctx.lineTo(gx + r, gy);
      ctx.moveTo(gx, gy - r); ctx.lineTo(gx, gy + r);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(gx, gy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderWeaponAndPickupGlow(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 10);
  const pulse = 0.72 + 0.28 * Math.sin(t * 6);
  const px = 228;
  const py = 128;

  if (variant === 'pillar_flare') {
    ctx.fillStyle = `rgba(72, 224, 240, ${0.15 * pulse})`;
    ctx.fillRect(px - 10, py - 58, 20, 62);
    ctx.fillStyle = `rgba(72, 224, 240, ${0.26 * pulse})`;
    ctx.fillRect(px - 5, py - 62, 10, 66);
    ctx.fillStyle = `rgba(255, 255, 255, ${0.22 * pulse})`;
    ctx.fillRect(px - 1.5, py - 56, 3, 60);
  }
  drawShadow(ctx, px, py + 2, 14, 4);
  if (variant !== 'off') {
    ctx.strokeStyle = `rgba(72, 224, 240, ${0.85 * pulse})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(px, py + 2, 18 + (variant === 'beacon_ribbon' ? pulse * 5 : 0), 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (variant === 'beacon_ribbon') {
    ctx.fillStyle = '#48e0f0';
    const dy = Math.sin(t * 5) * 3;
    ctx.beginPath();
    ctx.moveTo(px, py - 34 + dy);
    ctx.lineTo(px + 4, py - 28 + dy);
    ctx.lineTo(px - 4, py - 28 + dy);
    ctx.closePath();
    ctx.fill();
  }
  if (!drawSpriteCell(ctx, 'items', 18, 1, 10, px, py + 1 + Math.sin(t * 4) * 2, 0.85)) {
    ctx.fillStyle = '#48e0f0';
    ctx.fillRect(px - 8, py - 18, 16, 16);
  }

  // Hero slash ribbon demo
  const sx = 98;
  const sy = 134;
  drawShadow(ctx, sx, sy + 2, 16, 5);
  if (!drawSpriteCell(ctx, 'danny', 8, 8, 22, sx, sy, 0.72)) drawHeroFallback(ctx, sx, sy, '#3fa9f5');
  const swingP = (t % 1.1) / 1.1;
  if (swingP < 0.65) {
    ctx.save();
    ctx.globalAlpha = 1 - swingP / 0.65;
    if (variant === 'beacon_ribbon') {
      ctx.strokeStyle = 'rgba(72, 224, 240, 0.4)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.arc(sx + 10, sy - 34, 42, -1.1, 0.85);
      ctx.stroke();
    } else if (variant === 'pillar_flare') {
      for (let e = 0; e < 3; e++) {
        ctx.strokeStyle = `rgba(72, 224, 240, ${0.26 - e * 0.07})`;
        ctx.lineWidth = 8 - e * 2;
        ctx.beginPath();
        ctx.arc(sx + 8 - e * 4, sy - 34, 41, -1.2 - e * 0.16, 0.8 - e * 0.14);
        ctx.stroke();
      }
    }
    ctx.strokeStyle = '#48e0f0';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(sx + 10, sy - 34, 40, -1.05, 0.8);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = variant === 'pillar_flare' ? 3.5 : 2;
    ctx.beginPath();
    ctx.arc(sx + 10, sy - 34, 44, -1.0, 0.78);
    ctx.stroke();
    ctx.restore();
  }
}

function renderLowHpDanger(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 14);
  const beat = 0.5 + 0.5 * Math.sin(t * 7.5);

  // Mini HUD strip
  ctx.fillStyle = 'rgba(5, 6, 14, 0.88)';
  ctx.fillRect(0, 0, w, 34);
  ctx.strokeStyle = variant === 'fighter_alert' && beat > 0.45 ? '#ff3b3b' : '#f5b942';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 5, 24, 24);
  ctx.fillStyle = '#3fa9f5';
  ctx.fillRect(10, 7, 20, 20);
  ctx.fillStyle = '#5c1118';
  ctx.fillRect(38, 13, 112, 8);
  ctx.fillStyle = '#ff4444';
  ctx.fillRect(39, 14, 26, 6);
  ctx.font = 'bold 9px ui-monospace, monospace';
  ctx.fillStyle = variant === 'edge_pulse' && beat > 0.55 ? '#ffcf44' : '#9ca4c0';
  ctx.fillText('Q SWAP', 158, 20);

  if (variant === 'edge_pulse') {
    const a = 0.14 + beat * 0.28;
    ctx.fillStyle = `rgba(230, 57, 70, ${a})`;
    ctx.fillRect(0, 34, 16, h - 34);
    ctx.fillRect(w - 16, 34, 16, h - 34);
    ctx.fillRect(0, 34, w, 10);
    ctx.fillRect(0, h - 10, w, 10);
  } else if (variant === 'fighter_alert') {
    const a = 0.16 + beat * 0.3;
    ctx.fillStyle = `rgba(230, 57, 70, ${a})`;
    ctx.fillRect(0, 34, 18, h - 34);
  }

  drawShadow(ctx, 136, 138, 17, 5);
  if (!drawSpriteCell(ctx, 'danny', 8, 8, 8, 136, 138, 0.72)) drawHeroFallback(ctx, 136, 138, '#3fa9f5');

  if (variant === 'fighter_alert') {
    const sp = (t % 0.65) / 0.65;
    ctx.fillStyle = `rgba(103, 232, 249, ${1 - sp})`;
    ctx.fillRect(120 - sp * 12, 86 + sp * 16, 3, 5);
    ctx.fillRect(124 - sp * 8, 92 + sp * 12, 2, 4);
  }
}

function renderWorldAtmosphere(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'berlin', t * 28);
  drawShadow(ctx, 148, 138, 17, 5);
  if (!drawSpriteCell(ctx, 'brian', 8, 8, Math.floor(t * 9) % 8, 148, 138, 0.7)) {
    drawHeroFallback(ctx, 148, 138, '#e63946');
  }
  if (variant === 'off') return;
  const pulse = 0.78 + 0.22 * Math.sin(t * 2.8);
  ctx.fillStyle = `rgba(192, 38, 211, ${variant === 'arcade_noir' ? 0.16 : 0.1})`;
  ctx.fillRect(0, 0, w, 86);
  ctx.fillStyle = `rgba(34, 211, 238, ${variant === 'arcade_noir' ? 0.14 : 0.18})`;
  ctx.fillRect(0, 74, w, 24);
  ctx.fillStyle = `rgba(249, 115, 22, ${(variant === 'arcade_noir' ? 0.22 : 0.12) * pulse})`;
  ctx.fillRect(0, h - 22, w, 22);
  if (variant === 'arcade_noir') {
    ctx.fillStyle = 'rgba(4, 5, 12, 0.42)';
    ctx.fillRect(0, 0, 26, h);
    ctx.fillRect(w - 26, 0, 26, h);
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 12, w, 12);
  }
}

function renderHeroPresence(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawStreetBackdrop(ctx, w, h, 'berlin', t * 14);
  const cyc = (t % 2.4) / 2.4;
  const swapped = cyc >= 0.5;
  const fx = w * 0.5;
  const fy = 136;
  const accent = swapped ? '#3fa9f5' : '#48e0f0';

  drawShadow(ctx, fx, fy + 2, 18, 6, 0.6);
  if (variant === 'off') {
    ctx.strokeStyle = 'rgba(255, 207, 68, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 2, 20, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (variant === 'arcade_halo') {
    ctx.fillStyle = 'rgba(255, 207, 68, 0.16)';
    ctx.beginPath();
    ctx.ellipse(fx, fy + 2, 25, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = '#fff5c0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 2, 19, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#fff5c0';
    ctx.beginPath();
    ctx.moveTo(fx + 33, fy + 2);
    ctx.lineTo(fx + 26, fy - 2);
    ctx.lineTo(fx + 26, fy + 6);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#05060e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 2, 21, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#ffcf44';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(fx, fy + 2, 18, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(fx + 24, fy - 2);
    ctx.lineTo(fx + 29, fy + 2);
    ctx.lineTo(fx + 24, fy + 6);
    ctx.stroke();
  }

  if (!drawSpriteCell(ctx, swapped ? 'danny' : 'brian', 8, 8, Math.floor(t * 9) % 8, fx, fy, 0.72)) {
    drawHeroFallback(ctx, fx, fy, accent);
  }

  // Tag-swap transition moment
  const swapLocal = cyc >= 0.5 && cyc < 0.72 ? (cyc - 0.5) / 0.22 : -1;
  if (swapLocal >= 0 && variant === 'arcade_halo') {
    ctx.save();
    ctx.globalAlpha = 1 - swapLocal;
    const bw = 28 * (1 - swapLocal * 0.75);
    ctx.fillStyle = '#3fa9f5';
    ctx.fillRect(fx - bw / 2, 32, bw, 108);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(fx - bw * 0.2, 32, bw * 0.4, 108);
    ctx.restore();
  } else if (swapLocal >= 0 && variant === 'minimal_rim') {
    ctx.save();
    ctx.globalAlpha = 1 - swapLocal;
    ctx.fillStyle = '#3fa9f5';
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      ctx.fillRect(fx + Math.cos(ang) * (10 + swapLocal * 22), fy - 28 + Math.sin(ang) * (10 + swapLocal * 18), 6, 6);
    }
    ctx.restore();
  }
}

function renderRaceSpeedJuice(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  drawTiled(ctx, 'skyRift', 0, 0, w, 68, t * 40, '#120828');
  drawTiled(ctx, 'roadRift', 0, 68, w, h - 68, t * 220, '#191430');
  const laneYs = [86, 106, 126, 146];
  const targetLane = laneYs[Math.floor((Math.sin(t * 2.2) + 1) * 1.5) % laneYs.length];
  const bikeY = targetLane + Math.sin(t * 8) * 2;
  const bikeX = 112;
  const pulse = 0.5 + 0.5 * Math.sin(t * 10);

  if (variant === 'hyper_drift') {
    ctx.fillStyle = 'rgba(72, 224, 240, 0.16)';
    ctx.fillRect(0, targetLane - 10, w, 20);
    ctx.strokeStyle = 'rgba(72, 224, 240, 0.65)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, targetLane - 10); ctx.lineTo(w, targetLane - 10);
    ctx.moveTo(0, targetLane + 10); ctx.lineTo(w, targetLane + 10);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    for (let i = 0; i < 4; i++) {
      const sx = w - (((t * (300 + i * 70) + i * 110) % (w + 80)) - 20);
      ctx.fillRect(sx, i % 2 === 0 ? 74 : h - 10, 42, 2);
    }

    ctx.save();
    ctx.globalAlpha = 0.35;
    drawSpriteCell(ctx, 'raceBikes', 4, 3, 0, bikeX - 20, bikeY + 18, 0.52);
    ctx.globalAlpha = 0.18;
    drawSpriteCell(ctx, 'raceBikes', 4, 3, 0, bikeX - 38, bikeY + 18, 0.52);
    ctx.restore();
  } else if (variant === 'synthwave_pulse') {
    ctx.fillStyle = `rgba(192, 38, 211, ${0.12 + 0.1 * pulse})`;
    ctx.fillRect(0, targetLane - 11, w, 22);
    ctx.strokeStyle = `rgba(255, 207, 68, ${0.42 + 0.45 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, targetLane - 11); ctx.lineTo(w, targetLane - 11);
    ctx.moveTo(0, targetLane + 11); ctx.lineTo(w, targetLane + 11);
    ctx.stroke();

    ctx.fillStyle = 'rgba(34, 211, 238, 0.58)';
    ctx.beginPath();
    ctx.moveTo(bikeX - 18, bikeY - 6);
    ctx.lineTo(bikeX - 72 - pulse * 14, bikeY - 2);
    ctx.lineTo(bikeX - 18, bikeY + 1);
    ctx.fill();
    ctx.fillStyle = 'rgba(244, 114, 182, 0.58)';
    ctx.beginPath();
    ctx.moveTo(bikeX - 18, bikeY + 1);
    ctx.lineTo(bikeX - 72 - pulse * 14, bikeY + 5);
    ctx.lineTo(bikeX - 18, bikeY + 9);
    ctx.fill();
  }

  drawShadow(ctx, bikeX, bikeY + 16, 18, 5);
  if (!drawSpriteCell(ctx, 'raceBikes', 4, 3, 0, bikeX, bikeY + 18, 0.52)) {
    ctx.fillStyle = '#3fa9f5';
    ctx.fillRect(bikeX - 16, bikeY - 6, 32, 14);
  }
}

function renderCrtDisplayFinish(
  ctx: CanvasRenderingContext2D,
  variant: string,
  t: number,
  w: number,
  h: number
): void {
  ctx.save();
  if (variant === 'clean_bloom') {
    ctx.filter = 'contrast(1.06) saturate(1.12)';
  } else if (variant === 'arcade_cabinet_90s') {
    ctx.filter = 'contrast(1.08) brightness(1.04)';
  }
  drawStreetBackdrop(ctx, w, h, 'glasgow', t * 24);
  drawShadow(ctx, 114, 136, 16, 5);
  drawShadow(ctx, 210, 136, 16, 5);
  if (!drawSpriteCell(ctx, 'danny', 8, 8, Math.floor(t * 8) % 8, 114, 136, 0.7)) {
    drawHeroFallback(ctx, 114, 136, '#3fa9f5');
  }
  if (!drawSpriteCell(ctx, 'punk', 4, 4, 0, 210, 136, 0.66, true)) {
    drawHeroFallback(ctx, 210, 136, '#ef4444');
  }
  ctx.restore();

  if (variant === 'off') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 2; y < h; y += 4) ctx.fillRect(0, y, w, 2);
  } else if (variant === 'pvm_aperture') {
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    for (let y = 1; y < h; y += 2) ctx.fillRect(0, y, w, 1);
    ctx.fillStyle = 'rgba(255,40,40,0.05)';
    for (let x = 0; x < w; x += 3) ctx.fillRect(x, 0, 1, h);
    ctx.fillStyle = 'rgba(60,140,255,0.05)';
    for (let x = 2; x < w; x += 3) ctx.fillRect(x, 0, 1, h);
  } else if (variant === 'clean_bloom') {
    const grad = ctx.createRadialGradient(w / 2, h / 2, 24, w / 2, h / 2, w * 0.62);
    grad.addColorStop(0, 'rgba(255, 248, 224, 0.08)');
    grad.addColorStop(1, 'rgba(4, 6, 14, 0.32)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    for (let y = 1; y < h; y += 3) ctx.fillRect(0, y, w, 1.5);
    const grad = ctx.createRadialGradient(w / 2, h / 2, 32, w / 2, h / 2, w * 0.56);
    grad.addColorStop(0, 'rgba(255, 210, 140, 0.07)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0.58)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }
}

export function renderPitchPreviewFrame(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  tSec: number,
  width: number,
  height: number
): void {
  ensurePreviewAssetsLoaded();
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = false;

  switch (flagKey) {
    case 'popupBackdrop':
      renderPopupBackdrop(ctx, variant, tSec, width, height);
      break;
    case 'hpTrailAndGray':
      renderHpTrail(ctx, variant, tSec, width, height);
      break;
    case 'laneDepthGuide':
      renderLaneDepthGuide(ctx, variant, tSec, width, height);
      break;
    case 'hitImpactJuice':
      renderHitImpactJuice(ctx, variant, tSec, width, height);
      break;
    case 'squashStretch':
      renderSquashStretch(ctx, variant, tSec, width, height);
      break;
    case 'telegraphClarity':
      renderTelegraphClarity(ctx, variant, tSec, width, height);
      break;
    case 'weaponAndPickupGlow':
      renderWeaponAndPickupGlow(ctx, variant, tSec, width, height);
      break;
    case 'lowHpDangerHud':
      renderLowHpDanger(ctx, variant, tSec, width, height);
      break;
    case 'worldAtmosphereGrade':
      renderWorldAtmosphere(ctx, variant, tSec, width, height);
      break;
    case 'heroPresenceAndShadows':
      renderHeroPresence(ctx, variant, tSec, width, height);
      break;
    case 'raceSpeedJuice':
      renderRaceSpeedJuice(ctx, variant, tSec, width, height);
      break;
    case 'crtDisplayFinish':
      renderCrtDisplayFinish(ctx, variant, tSec, width, height);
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
  width: number,
  height: number
): void {
  ensurePreviewAssetsLoaded();
  if (variant === 'off') {
    renderPitchPreviewFrame(ctx, flagKey, 'off', tSec, width, height);
    drawPreviewBadge(ctx, 8, 8, 'CURRENT (OFF)', '#94a3b8');
    return;
  }

  const splitX = Math.max(16, Math.min(width - 16, Math.round(width * splitRatio)));

  // Left: BEFORE (OFF)
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, splitX, height);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, 'off', tSec, width, height);
  ctx.restore();

  // Right: AFTER (VARIANT)
  ctx.save();
  ctx.beginPath();
  ctx.rect(splitX, 0, width - splitX, height);
  ctx.clip();
  renderPitchPreviewFrame(ctx, flagKey, variant, tSec, width, height);
  ctx.restore();

  // Crisp split divider + handle
  ctx.fillStyle = '#05060e';
  ctx.fillRect(splitX - 2, 0, 4, height);
  ctx.fillStyle = '#48e0f0';
  ctx.fillRect(splitX - 1, 0, 2, height);
  ctx.beginPath();
  ctx.arc(splitX, height * 0.5, 9, 0, Math.PI * 2);
  ctx.fillStyle = '#0b1020';
  ctx.fill();
  ctx.strokeStyle = '#48e0f0';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 8px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('<>', splitX, height * 0.5 + 0.5);

  drawPreviewBadge(ctx, 6, 6, 'BEFORE', '#cbd5e1');
  drawPreviewBadge(ctx, width - 6, 6, variantLabel.toUpperCase(), '#ffcf44', true);
}

function drawPreviewBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  color: string,
  alignRight = false
): void {
  ctx.save();
  ctx.font = 'bold 9px ui-monospace, monospace';
  const tw = ctx.measureText(text).width + 10;
  const rx = alignRight ? x - tw : x;
  ctx.fillStyle = 'rgba(5, 6, 14, 0.82)';
  ctx.fillRect(rx, y, tw, 15);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, y + 0.5, tw - 1, 14);
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, rx + 5, y + 8);
  ctx.restore();
}
