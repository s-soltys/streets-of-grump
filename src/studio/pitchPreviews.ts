/**
 * Bespoke Looping 60fps HTML5 Canvas Motion Previews for Dev Studio Visual Pitches.
 *
 * Batch 01 and Batch 02 previews have been archived after resolution.
 * Keep the exported entrypoints intact so future Batch 03 previews drop right in.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

export function ensurePreviewAssetsLoaded(): void {
  // No active pitch previews while between batches.
}

export function renderPitchPreviewFrame(
  ctx: CanvasRenderingContext2D,
  _flagKey: VisualFlagKey,
  _variant: string,
  _tSec: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('ARCHIVED BATCH', Math.round(w / 2), Math.round(h / 2));
  ctx.textAlign = 'left';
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
