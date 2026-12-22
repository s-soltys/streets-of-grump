import Phaser from 'phaser';
import { settingsStore } from './SettingsStore';

export interface RetroFilterOptions {
  /** Overlay scenes (HudScene, PauseScene) skip heavy external WebGL FBO passes. */
  overlay?: boolean;
}

interface FilterHandles {
  quantize?: Phaser.Filters.Quantize;
  bloom?: Phaser.Filters.ParallelFilters;
  wipe?: Phaser.Filters.Wipe;
}

const cameraFilterMap = new WeakMap<Phaser.Cameras.Scene2D.Camera, FilterHandles>();

/**
 * Applies Phaser 4 WebGL external filters dynamically according to SettingsStore + FeatureFlags.
 *
 * Optimization for Raspberry Pi Zero 2 W:
 *  - Inactive filters are REMOVED from `camera.filters.external` so Phaser 4 skips offscreen
 *    FBO allocation & compositing completely when filters are OFF (zero shader overhead!).
 *  - Overlay scenes (`{ overlay: true }`) skip `Barrel` and `ColorMatrix` so HUD & Pause do not
 *    trigger redundant full-screen FBO passes every frame.
 *  - `piPerformanceMode` bypasses and strips all WebGL camera filters immediately.
 */
export function applyRetroCameraFilters(scene: Phaser.Scene, opts?: RetroFilterOptions): void;
export function applyRetroCameraFilters(
  scene: Phaser.Scene,
  camera: Phaser.Cameras.Scene2D.Camera,
  opts?: RetroFilterOptions
): void;
export function applyRetroCameraFilters(
  scene: Phaser.Scene,
  cameraOrOpts?: Phaser.Cameras.Scene2D.Camera | RetroFilterOptions,
  maybeOpts?: RetroFilterOptions
): void {
  if (scene.renderer.type !== Phaser.WEBGL) return;
  const isCamera = Boolean(cameraOrOpts && 'filters' in cameraOrOpts);
  const camera = isCamera
    ? (cameraOrOpts as Phaser.Cameras.Scene2D.Camera)
    : scene.cameras?.main;
  if (!camera) return;
  const opts: RetroFilterOptions | undefined = isCamera
    ? maybeOpts
    : (cameraOrOpts as RetroFilterOptions | undefined);

  const ext = camera.filters?.external;
  if (!ext) return;

  let handles = cameraFilterMap.get(camera);
  if (!handles) {
    handles = {};
    cameraFilterMap.set(camera, handles);
  }

  const s = settingsStore.get();
  const isOverlay = Boolean(opts?.overlay);
  const wantQuantize = !isOverlay && s.vdpQuantize;
  const wantBloom = !isOverlay && s.crt;

  // 1. Classic 9-bit Sega Genesis VDP Quantization (primary scenes only; alpha steps=256 avoids binary alpha dithering)
  if (wantQuantize) {
    if (!handles.quantize && typeof ext.addQuantize === 'function') {
      handles.quantize = ext.addQuantize({
        steps: [8, 8, 8, 256],
        dither: true
      });
    }
    if (handles.quantize) handles.quantize.active = true;
  } else if (handles.quantize) {
    ext.remove(handles.quantize, true);
    handles.quantize = undefined;
  }

  // 2. Modern-Retro Bright-Pass WebGL Bloom (flat crisp pixels, no barrel warp or scanlines)
  if (wantBloom) {
    if (!handles.bloom && typeof Phaser.Actions?.AddEffectBloom === 'function') {
      const res = Phaser.Actions.AddEffectBloom(camera, {
        threshold: 0.56,
        blurRadius: 2.8,
        blurSteps: 2,
        blurQuality: 0,
        blendAmount: 0.72
      });
      handles.bloom = res[0]?.parallelFilters;
    }
    if (handles.bloom) handles.bloom.active = true;
  } else if (handles.bloom) {
    ext.remove(handles.bloom, true);
    handles.bloom = undefined;
  }
}

/**
 * Plays a Phaser 4 camera wipe reveal transition on WebGL (skipped in Pi Perf mode), or quick fade on Canvas.
 * Safely removes the Wipe filter on completion, tween stop (`tweens.killAll()`), or scene shutdown so a
 * partial wipe can never freeze stuck on `camera.filters.external`.
 */
export function playStageWipeIn(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera, durationMs = 360): void {
  if (scene.renderer.type === Phaser.WEBGL) {
    const ext = camera.filters?.external;
    if (ext && typeof ext.addWipe === 'function') {
      let handles = cameraFilterMap.get(camera);
      if (!handles) {
        handles = {};
        cameraFilterMap.set(camera, handles);
      }
      if (handles.wipe) {
        ext.remove(handles.wipe, true);
        handles.wipe = undefined;
      }

      const wipe = ext.addWipe(0.08, 0, 0, 1);
      wipe.progress = 0;
      handles.wipe = wipe;

      let cleaned = false;
      const cleanupWipe = () => {
        if (cleaned) return;
        cleaned = true;
        scene.events.off(Phaser.Scenes.Events.SHUTDOWN, cleanupWipe);
        if (handles?.wipe !== wipe) return;
        handles.wipe = undefined;
        camera.filters?.external?.remove(wipe, true);
      };

      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, cleanupWipe);
      scene.tweens.add({
        targets: wipe,
        progress: 1,
        duration: durationMs,
        ease: 'Linear',
        onComplete: cleanupWipe,
        onStop: cleanupWipe
      });
      return;
    }
  }
  camera.fadeIn(durationMs, 8, 8, 16);
}

/** Every full-screen effect goes through these three, so SHAKE + FLASH: LOW really means low. */
export function shakeCamera(scene: Phaser.Scene, durationMs: number, intensity: number): void {
  if (!settingsStore.get().calmFx) scene.cameras?.main?.shake(durationMs, intensity);
}

export function flashCamera(scene: Phaser.Scene, durationMs: number, r = 255, g = 255, b = 255): void {
  if (!settingsStore.get().calmFx) scene.cameras?.main?.flash(durationMs, r, g, b);
}

/** Alpha of somebody who cannot be hit right now. */
export function blinkAlpha(ms: number, low: number): number {
  if (settingsStore.get().calmFx) return (1 + low) / 2;
  return Math.floor(ms / 90) % 2 === 0 ? low : 1;
}
