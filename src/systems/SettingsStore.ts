import { fmSynth } from '../audio/fmSynth';
import type { Difficulty, GameSettings } from '../types/game';
import { DEFAULT_SETTINGS, parseSettings } from './GameSettings';

const STORAGE_KEY = 'streets-of-grump-settings-v1';

/** Nobody has to find the option first if the system already asks for less motion. */
function systemDefaults(): GameSettings {
  const calmFx = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  return { ...DEFAULT_SETTINGS, calmFx };
}

type Listener = (settings: GameSettings) => void;

function applyAudioSettings(settings: GameSettings): void {
  fmSynth.setMuted(settings.muted);
  fmSynth.setVolumes(settings.musicVol, settings.sfxVol);
  fmSynth.setMixMode('modern');
  fmSynth.setLowCpuMode(false);
}

class SettingsStoreClass {
  private settings: GameSettings = systemDefaults();
  private listeners = new Set<Listener>();

  constructor() {
    this.load();
    applyAudioSettings(this.settings);
  }

  private load(): void {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      this.settings = parseSettings({ ...this.settings, ...JSON.parse(raw) });
    } catch {
      this.settings = systemDefaults();
    }
  }

  private save(): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.get()));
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
    this.settings = parseSettings({ ...this.settings, ...patch });
    applyAudioSettings(this.settings);
    this.save();
    this.emit();
  }

  public setDifficulty(difficulty: Difficulty): void {
    this.update({ difficulty });
  }

  public resetDefaults(): void {
    this.update(systemDefaults());
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const settingsStore = new SettingsStoreClass();
