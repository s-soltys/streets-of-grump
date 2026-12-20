import { fmSynth } from '../audio/fmSynth';
import type { Difficulty, GameSettings } from '../types/game';
import { featureFlags } from './FeatureFlags';
import { DEFAULT_SETTINGS, parseSettings } from './GameSettings';

const STORAGE_KEY = 'streets-of-grump-settings-v1';

type Listener = (settings: GameSettings) => void;

function applyAudioSettings(settings: GameSettings): void {
  fmSynth.setMuted(settings.muted);
  fmSynth.setVolumes(settings.musicVol, settings.sfxVol);
  fmSynth.setMixMode(featureFlags.isEnabled('modernAudioMix') ? 'modern' : 'classic');
  fmSynth.setLowCpuMode(featureFlags.isEnabled('piPerformanceMode'));
}

class SettingsStoreClass {
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private listeners = new Set<Listener>();
  private syncingFlag = false;

  constructor() {
    this.load();
    // Keep SettingsStore.vdpQuantize synced 1:1 with FeatureFlags.modernColorDepth
    this.settings.vdpQuantize = !featureFlags.isEnabled('modernColorDepth');
    applyAudioSettings(this.settings);

    featureFlags.subscribe((flags, changedKey) => {
      if (this.syncingFlag) return;
      if (!changedKey || changedKey === 'modernAudioMix' || changedKey === 'piPerformanceMode') {
        applyAudioSettings(this.settings);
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
      this.settings = parseSettings(JSON.parse(raw));
    } catch {
      this.settings = { ...DEFAULT_SETTINGS };
    }
  }

  private save(): void {
    try {
      const saved = this.get();
      // A CRT or volume edit must not persist a session-only palette override.
      saved.vdpQuantize = !featureFlags.savedValue('modernColorDepth');
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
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

    if (patch.vdpQuantize !== undefined) {
      const wantModern = !patch.vdpQuantize;
      if (featureFlags.isEnabled('modernColorDepth') !== wantModern || featureFlags.hasUrlOverride('modernColorDepth')) {
        this.syncingFlag = true;
        try {
          featureFlags.set('modernColorDepth', wantModern);
        } finally {
          this.syncingFlag = false;
        }
      }
    }

    this.save();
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
