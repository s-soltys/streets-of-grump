/**
 * Looping Canvas Preview Stub for Dev Studio Visual Pitches.
 *
 * Batches 01-10 are resolved & archived; zero active visual pitches remain.
 */

import type { VisualFlagKey } from '../systems/VisualFlags';

export function ensurePreviewAssetsLoaded(): void {
  // No active visual pitch previews.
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
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'bold 10px monospace';
  ctx.fillText('ARCHIVED BATCH', 12, Math.round(h * 0.5));
}

export function renderSplitComparison(
  ctx: CanvasRenderingContext2D,
  flagKey: VisualFlagKey,
  variant: string,
  _variantLabel: string,
  _splitRatio: number,
  tSec: number,
  w: number,
  h: number
): void {
  renderPitchPreviewFrame(ctx, flagKey, variant, tSec, w, h);
}
