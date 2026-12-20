import Phaser from 'phaser';
import { featureFlags } from './FeatureFlags';
import { settingsStore } from './SettingsStore';

export interface RetroFilterOptions {
  /** Overlay scenes (HudScene, PauseScene) skip Barrel & ColorMatrix to avoid redundant WebGL FBO passes. */
  overlay?: boolean;
}

interface FilterHandles {
  quantize?: Phaser.Filters.Quantize;
  contrast?: Phaser.Filters.ColorMatrix;
  barrel?: Phaser.Filters.Barrel;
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
  const piPerf = featureFlags.isEnabled('piPerformanceMode');
  const isOverlay = Boolean(opts?.overlay);
  const wantQuantize = !piPerf && !isOverlay && (s.vdpQuantize || !featureFlags.isEnabled('modernColorDepth'));
  const wantClassicContrast = !piPerf && !isOverlay && !featureFlags.isEnabled('softTintedOutlines');
  const wantBarrel = !piPerf && !isOverlay && s.crt;

  if (piPerf && handles.wipe) {
    ext.remove(handles.wipe, true);
    handles.wipe = undefined;
  }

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

  // 2. Classic Dark-Ink Contrast Pass (only when softTintedOutlines is toggled OFF on primary scenes)
  if (wantClassicContrast) {
    if (!handles.contrast && typeof ext.addColorMatrix === 'function') {
      handles.contrast = ext.addColorMatrix();
      handles.contrast.colorMatrix.contrast(0.22, false);
    }
    if (handles.contrast) handles.contrast.active = true;
  } else if (handles.contrast) {
    ext.remove(handles.contrast, true);
    handles.contrast = undefined;
  }

  // 3. Subtle CRT Barrel Curvature (WebGL primary scenes only, removed cleanly when CRT or Pi Perf is toggled)
  if (wantBarrel) {
    if (!handles.barrel && typeof ext.addBarrel === 'function') {
      handles.barrel = ext.addBarrel(1.008);
    }
    if (handles.barrel) handles.barrel.active = true;
  } else if (handles.barrel) {
    ext.remove(handles.barrel, true);
    handles.barrel = undefined;
  }
}

/**
 * Plays a Phaser 4 camera wipe reveal transition on WebGL (skipped in Pi Perf mode), or quick fade on Canvas.
 * Safely removes the Wipe filter on completion, tween stop (`tweens.killAll()`), or scene shutdown so a
 * partial wipe can never freeze stuck on `camera.filters.external`.
 */
export function playStageWipeIn(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera, durationMs = 360): void {
  if (scene.renderer.type === Phaser.WEBGL && !featureFlags.isEnabled('piPerformanceMode')) {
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
