import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import type { Difficulty, GameSettings } from '../types/game';
import { featureFlags } from './FeatureFlags';

const STORAGE_KEY = 'streets-of-grump-settings-v1';

const DEFAULT_SETTINGS: GameSettings = {
  crt: true,
  vdpQuantize: false,
  muted: false,
  musicVol: 0.36,
  sfxVol: 0.65,
  difficulty: 'normal'
};

type Listener = (settings: GameSettings) => void;

function syncAudioMixMode(modern: boolean): void {
  const engine = fmSynth as typeof fmSynth & { setMixMode?: (mode: 'modern' | 'classic') => void };
  engine.setMixMode?.(modern ? 'modern' : 'classic');
}

class SettingsStoreClass {
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private listeners = new Set<Listener>();
  private syncingFlag = false;

  constructor() {
    this.load();
    // Keep SettingsStore.vdpQuantize synced 1:1 with FeatureFlags.modernColorDepth
    this.settings.vdpQuantize = !featureFlags.isEnabled('modernColorDepth');
    fmSynth.setMuted(this.settings.muted);
    fmSynth.setVolumes(this.settings.musicVol, this.settings.sfxVol);
    syncAudioMixMode(featureFlags.isEnabled('modernAudioMix'));

    featureFlags.subscribe((flags, changedKey) => {
      if (this.syncingFlag) return;
      if (!changedKey || changedKey === 'modernAudioMix') {
        syncAudioMixMode(flags.modernAudioMix);
      }
      if (!changedKey || changedKey === 'modernColorDepth') {
        const wantVdp = !flags.modernColorDepth;
        if (this.settings.vdpQuantize !== wantVdp) {
          this.settings.vdpQuantize = wantVdp;
          this.save();
        }
      }
      if (
        !changedKey ||
        changedKey === 'modernColorDepth' ||
        changedKey === 'softTintedOutlines' ||
        changedKey === 'piPerformanceMode'
      ) {
        this.emit();
      }
    });
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<GameSettings>;
      this.settings = { ...DEFAULT_SETTINGS, ...parsed };
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      // Ignore storage errors
    }
  }

  private emit(): void {
    const snap = this.get();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public get(): GameSettings {
    return { ...this.settings };
  }

  public update(patch: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...patch };
    fmSynth.setMuted(this.settings.muted);
    fmSynth.setVolumes(this.settings.musicVol, this.settings.sfxVol);
    this.save();

    if (patch.vdpQuantize !== undefined) {
      const wantModern = !patch.vdpQuantize;
      if (featureFlags.isEnabled('modernColorDepth') !== wantModern) {
        this.syncingFlag = true;
        try {
          featureFlags.set('modernColorDepth', wantModern);
        } finally {
          this.syncingFlag = false;
        }
      }
    }

    this.emit();
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.update({ difficulty });
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const settingsStore = new SettingsStoreClass();

interface FilterHandles {
  quantize?: Phaser.Filters.Quantize;
  contrast?: Phaser.Filters.ColorMatrix;
  barrel?: Phaser.Filters.Barrel;
}

const cameraFilterMap = new WeakMap<Phaser.Cameras.Scene2D.Camera, FilterHandles>();

/**
 * Applies Phaser 4 WebGL external filters dynamically according to SettingsStore + FeatureFlags.
 *
 * Optimization for Raspberry Pi Zero 2 W:
 *  - Inactive filters are REMOVED from `camera.filters.external` so Phaser 4 skips offscreen
 *    FBO allocation & compositing completely when filters are OFF (zero shader overhead!).
 *  - `piPerformanceMode` bypasses and strips all WebGL camera filters immediately.
 */
export function applyRetroCameraFilters(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera): void {
  if (scene.renderer.type !== Phaser.WEBGL) return;
  const ext = camera.filters?.external;
  if (!ext) return;

  let handles = cameraFilterMap.get(camera);
  if (!handles) {
    handles = {};
    cameraFilterMap.set(camera, handles);
  }

  const s = settingsStore.get();
  const piPerf = featureFlags.isEnabled('piPerformanceMode');
  const wantQuantize = !piPerf && (s.vdpQuantize || !featureFlags.isEnabled('modernColorDepth'));
  const wantClassicContrast = !piPerf && !featureFlags.isEnabled('softTintedOutlines');
  const wantBarrel = !piPerf && s.crt;

  // 1. Classic 9-bit Sega Genesis VDP Quantization (OFF by default in modern-retro mode)
  if (wantQuantize) {
    if (!handles.quantize && typeof ext.addQuantize === 'function') {
      handles.quantize = ext.addQuantize({
        steps: [8, 8, 8, 8],
        dither: true
      });
    }
    if (handles.quantize) handles.quantize.active = true;
  } else if (handles.quantize) {
    ext.remove(handles.quantize, true);
    handles.quantize = undefined;
  }

  // 2. Classic Dark-Ink Contrast Pass (only when softTintedOutlines is toggled OFF)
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

  // 3. Subtle CRT Barrel Curvature (WebGL only, removed cleanly when CRT or Pi Perf is toggled)
  if (wantBarrel) {
    if (!handles.barrel && typeof ext.addBarrel === 'function') {
      handles.barrel = ext.addBarrel(1.018);
    }
    if (handles.barrel) handles.barrel.active = true;
  } else if (handles.barrel) {
    ext.remove(handles.barrel, true);
    handles.barrel = undefined;
  }
}

/**
 * Plays a Phaser 4 camera wipe reveal transition on WebGL (skipped in Pi Perf mode), or quick fade on Canvas.
 */
export function playStageWipeIn(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera, durationMs = 360): void {
  if (scene.renderer.type === Phaser.WEBGL && !featureFlags.isEnabled('piPerformanceMode')) {
    const ext = camera.filters?.external;
    if (ext && typeof ext.addWipe === 'function') {
      const wipe = ext.addWipe(0.08, 0, 0, 1);
      wipe.progress = 0;
      scene.tweens.add({
        targets: wipe,
        progress: 1,
        duration: durationMs,
        ease: 'Linear',
        onComplete: () => {
          ext.remove(wipe, true);
        }
      });
      return;
    }
  }
  camera.fadeIn(durationMs, 8, 8, 16);
}
