/**
 * Looping canvas previews for the active Dev Studio pitches, drawn with real game sprites.
 *
 * Batch 11: P115 Jimothy.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

interface Sheet {
  img: HTMLImageElement;
  cell: number;
  cols: number;
  foot: number;
}

const sheet = (cell: number, cols: number, foot: number): Sheet => ({ img: new Image(), cell, cols, foot });
const jimothy = sheet(72, 4, 68);
const hero = sheet(120, 10, 114);
const enemy = sheet(120, 4, 114);
const props = sheet(72, 17, 88);
const road = new Image();
const street = new Image();
let started = false;

export function ensurePreviewAssetsLoaded(): void {
  if (started) return;
  started = true;
  jimothy.img.src = '../assets/sprites/jimothy.png';
  hero.img.src = '../assets/sprites/hero-danny.png';
  enemy.img.src = '../assets/sprites/enemy-scooterkid.png';
  props.img.src = '../assets/sprites/props.png';
  road.src = '../assets/art/road-ubahn.png';
  street.src = '../assets/art/mid-berlin-ubahn.png';
}

function draw(ctx: CanvasRenderingContext2D, s: Sheet, frame: number, x: number, y: number, flip = false, angle = 0): void {
  if (!s.img.complete || !s.img.naturalWidth) return;
  const h = s === props ? 96 : s.cell;
  ctx.save();
  ctx.translate(Math.round(x), Math.round(y));
  if (angle) {
    ctx.translate(0, -26);
    ctx.rotate(angle);
    ctx.translate(0, 26);
  }
  ctx.scale(flip ? -1 : 1, 1);
  ctx.drawImage(s.img, (frame % s.cols) * s.cell, Math.floor(frame / s.cols) * h, s.cell, h, -s.cell / 2, -s.foot, s.cell, h);
  ctx.restore();
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = 'rgba(5, 6, 14, 0.5)';
  ctx.beginPath();
  ctx.ellipse(x, y + 1, 22, 5, 0, 0, Math.PI * 2);
  ctx.fill();
}

export function renderPitchPreviewFrame(
  ctx: CanvasRenderingContext2D,
  _flagKey: VisualFlagKey,
  variant: string,
  tSec: number,
  w: number,
  h: number
): void {
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, w, h);
  if (street.complete && street.naturalWidth) ctx.drawImage(street, -40, h - 60 - 166);
  if (road.complete && road.naturalWidth) ctx.drawImage(road, -40, h - 60);
  const y = h - 16;
  const t = tSec % 5;
  const foeX = w - 42;
  const heroX = 60;
  const on = variant !== 'off';
  const companion = variant === 'tagalong';

  // When and where he meets the enemy.
  const start = companion ? 2 : 1.4;
  const binX = 192; // right of the split line
  const jimX = binX + Math.max(0, t - start) * (companion ? 240 : 190);
  const met = on && jimX > foeX - 26;

  shadow(ctx, heroX, y);
  draw(ctx, hero, [8, 9, 8, 10][Math.floor(tSec * 4) % 4], heroX, y);
  if (!companion && t < 0.6) draw(ctx, props, 3, binX, y);
  shadow(ctx, foeX, y);
  draw(ctx, enemy, met ? 7 : Math.floor(tSec * 3) % 2, foeX, y, true);
  if (!on || jimX > w + 50 || (!companion && t < 0.6)) return;

  shadow(ctx, jimX, y);
  if (!companion && t < start) {
    const jump = Math.min(1, (t - 0.6) / 0.42);
    draw(ctx, jimothy, jump < 1 ? 6 : 7, jimX, y - Math.sin(jump * Math.PI) * 44);
  } else if (companion && t < start) {
    draw(ctx, jimothy, 5, jimX, y + (tSec % 0.42 < 0.09 ? 1 : 0));
  } else if (companion) {
    draw(ctx, jimothy, 6, jimX, y, false, t * 9);
  } else {
    draw(ctx, jimothy, Math.floor(t * 9.5) % 4, jimX, y);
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
  for (const [id, x, width] of [['off', 0, splitX], [variant, splitX, w - splitX]] as const) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, 0, width, h);
    ctx.clip();
    renderPitchPreviewFrame(ctx, flagKey, id, tSec, w, h);
    ctx.restore();
  }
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
