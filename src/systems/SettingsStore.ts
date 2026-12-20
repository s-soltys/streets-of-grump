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

function syncAudioLowCpuMode(piPerf: boolean): void {
  const engine = fmSynth as typeof fmSynth & { setLowCpuMode?: (enabled: boolean) => void };
  engine.setLowCpuMode?.(piPerf);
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
    syncAudioLowCpuMode(featureFlags.isEnabled('piPerformanceMode'));

    featureFlags.subscribe((flags, changedKey) => {
      if (this.syncingFlag) return;
      if (!changedKey || changedKey === 'modernAudioMix') {
        syncAudioMixMode(flags.modernAudioMix);
      }
      if (!changedKey || changedKey === 'piPerformanceMode') {
        syncAudioLowCpuMode(flags.piPerformanceMode);
      }
      if (!changedKey || changedKey === 'modernColorDepth') {
        const wantVdp = !flags.modernColorDepth;
        if (this.settings.vdpQuantize !== wantVdp) {
          this.settings.vdpQuantize = wantVdp;
          // Preserve non-destructive ?ff= session URL overrides (never clobber localStorage!)
          if (!featureFlags.hasUrlOverride('modernColorDepth')) {
            this.save();
          }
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

  public resetDefaults(): void {
    this.update({ ...DEFAULT_SETTINGS });
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const settingsStore = new SettingsStoreClass();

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
const transitioningScenes = new WeakSet<Phaser.Scene>();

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
        if (handles?.wipe === wipe) {
          handles.wipe = undefined;
        }
        if (camera.filters?.external) {
          camera.filters.external.remove(wipe, true);
        }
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

/**
 * Returns true while `transitionToScene` is playing its input-locked fade-out on `scene`.
 */
export function isSceneTransitioning(scene: Phaser.Scene): boolean {
  return transitioningScenes.has(scene);
}

const SCENE_DEFAULT_TRACK: Readonly<Record<string, string>> = {
  TitleScene: 'title',
  CharacterSelectScene: 'select',
  WorldMapScene: 'select',
  StageClearScene: 'stage_clear',
  EndingScene: 'victory_ending'
};

/**
 * Smooth input-locked retro fade-out transition (180-200ms) before starting `targetKey`.
 * Fades out active music over 180ms when transitioning between scenes with different tracks,
 * guards against duplicate triggers while fading, and restores input state cleanly on shutdown.
 */
export function transitionToScene(
  scene: Phaser.Scene,
  targetKey: string,
  data?: object,
  durationMs = 190
): void {
  if (transitioningScenes.has(scene)) return;
  const cam = scene.cameras?.main;
  if (!cam || durationMs <= 0) {
    scene.scene.start(targetKey, data);
    return;
  }

  transitioningScenes.add(scene);
  if (scene.input) scene.input.enabled = false;

  const currentTrack = fmSynth.getCurrentTrack();
  const expectedTargetTrack = SCENE_DEFAULT_TRACK[targetKey];
  if (currentTrack && expectedTargetTrack !== currentTrack) {
    (fmSynth as { fadeOutMusic?: (ms: number) => void }).fadeOutMusic?.(Math.min(180, durationMs));
  }

  const release = () => {
    transitioningScenes.delete(scene);
    if (scene.input) scene.input.enabled = true;
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, release);

  cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, release);
    release();
    if (scene.scene.isActive(scene.scene.key)) {
      scene.scene.start(targetKey, data);
    }
  });
  cam.fadeOut(durationMs, 8, 8, 16);
}
