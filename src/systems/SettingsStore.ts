import Phaser from 'phaser';
import type { Difficulty, GameSettings } from '../types/game';
import { fmSynth } from '../audio/fmSynth';

const STORAGE_KEY = 'streets-of-grump-settings-v1';

const DEFAULT_SETTINGS: GameSettings = {
  crt: true,
  vdpQuantize: true,
  muted: false,
  musicVol: 0.36,
  sfxVol: 0.65,
  difficulty: 'normal'
};

type Listener = (settings: GameSettings) => void;

class SettingsStoreClass {
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private listeners = new Set<Listener>();

  constructor() {
    this.load();
    fmSynth.setMuted(this.settings.muted);
    fmSynth.setVolumes(this.settings.musicVol, this.settings.sfxVol);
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

  public get(): GameSettings {
    return { ...this.settings };
  }

  public update(patch: Partial<GameSettings>): void {
    this.settings = { ...this.settings, ...patch };
    fmSynth.setMuted(this.settings.muted);
    fmSynth.setVolumes(this.settings.musicVol, this.settings.sfxVol);
    this.save();
    for (const listener of this.listeners) {
      listener(this.get());
    }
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
  barrel?: Phaser.Filters.Barrel;
}

const cameraFilterMap = new WeakMap<Phaser.Cameras.Scene2D.Camera, FilterHandles>();

/**
 * Applies Phaser 4 WebGL external filters to deliver an authentic 9-bit Sega Genesis VDP palette
 * and optional subtle CRT curvature without breaking Canvas fallback.
 */
export function applyRetroCameraFilters(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera): void {
  if (scene.renderer.type !== Phaser.WEBGL) return;
  const ext = camera.filters?.external;
  if (!ext) return;

  let handles = cameraFilterMap.get(camera);
  if (!handles) {
    handles = {};
    // 9-bit Sega Genesis RGB (3 bits per channel = 8 steps = 512 colors) with ordered dithering
    if (typeof ext.addQuantize === 'function') {
      handles.quantize = ext.addQuantize({
        steps: [8, 8, 8, 8],
        dither: true
      });
    }
    if (typeof ext.addBarrel === 'function') {
      handles.barrel = ext.addBarrel(1.022);
    }
    cameraFilterMap.set(camera, handles);
  }

  const s = settingsStore.get();
  if (handles.quantize) handles.quantize.active = s.vdpQuantize;
  if (handles.barrel) handles.barrel.active = s.crt;
}

/**
 * Plays a Phaser 4 camera wipe reveal transition on WebGL, or quick fade on Canvas.
 */
export function playStageWipeIn(scene: Phaser.Scene, camera: Phaser.Cameras.Scene2D.Camera, durationMs = 360): void {
  if (scene.renderer.type === Phaser.WEBGL) {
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
