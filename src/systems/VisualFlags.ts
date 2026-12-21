/**
 * Multi-Variant Visual Experiment Feature Flags.
 *
 * Shared between the game runtime and Dev Studio. All runtime code, strings,
 * and comments in this module are strictly printable ASCII (32..126) for
 * QA Gate 4A BMFont safety.
 *
 * Lifecycle:
 *  - Batches 05, 07 and 09 are active. Batches 01-04, 06 and 08 are archived.
 *  - Studio selections persist in localStorage under STORAGE_KEY.
 *  - URL `?vf=key:variant,...` overrides persisted flags for that session.
 *  - URL `?vfMode=preview` isolates a preview iframe: starts all flags at 'off',
 *    applies only `?vf=...` overrides, and never reads or writes localStorage.
 *  - Live sandbox updates arrive via `window.postMessage` with
 *    `type: 'sog:set-visual-flags'` without reloading Phaser.
 */

export const VISUAL_FLAGS_STORAGE_KEY = 'streets-of-grump-visual-flags-v1';
export const VISUAL_FLAGS_MESSAGE_TYPE = 'sog:set-visual-flags';

export const VISUAL_FLAG_VARIANTS = {
  perfectEvadeDrama: ['off', 'time_snap', 'mirror_phantom'],
  cutscenePanelMotion: ['off', 'slow_pan', 'speaker_pulse'],
  stageClearRankSlam: ['off', 'stamp_slam', 'neon_halo'],
  bossSplashDrama: ['off', 'diagonal_cut', 'roar_shake'],
  assistCallFlash: ['off', 'accent_beam', 'twin_echo'],
  guardClashSparks: ['off', 'shield_clash', 'knock_wave'],
  healPickupAura: ['off', 'emerald_rise', 'soft_glow'],
  specialCastRipple: ['off', 'bloom_ripple', 'flash_frame'],
  rainFloorRipples: ['off', 'subtle_puddles', 'mist_shimmer'],
  heavyHitCameraKick: ['off', 'directional_kick', 'punch_zoom'],
  titleBackdropAlive: ['off', 'neon_breathe', 'spotlight_sweep'],
  knockdownDustWave: ['off', 'crisp_ring', 'impact_flash'],
  comboPoses: ['off', 'contact_lock', 'power_hold'],
  superCinema: ['off', 'time_eclipse', 'neon_overdrive'],
  superBlastStyle: ['off', 'prism_cannon', 'nova_storm'],
  superAuraStyle: ['off', 'star_sovereign', 'flame_stride'],
  superChargeCue: ['off', 'converge_ring', 'pillar_build'],
  throwImpactSpec: ['off', 'bowling_shock', 'skid_furrow'],
  heroCapeFlow: ['off', 'velocity_echo', 'hero_rim'],
  bossPhaseSurge: ['off', 'wrath_pillar', 'crimson_shock'],
  weaponImpactBloom: ['off', 'blade_flare', 'steel_sparks'],
  neonHorizonPulse: ['off', 'storefront_glow', 'skyline_strobe'],
  ambientStageLife: ['off', 'city_drift', 'ember_motes'],
  finisherZoomCut: ['off', 'snap_zoom', 'ko_freeze_cut'],
  superAudioDrama: ['off', 'arena_drop', 'synth_surge'],
  enemyPowerDisplay: ['off', 'underfoot_clean', 'top_compact'],
  heroPowerHud: ['off', 'power_gauge', 'compact_crest'],
} as const;

export type VisualFlagKey = keyof typeof VISUAL_FLAG_VARIANTS;
export type VisualFlagVariant<K extends VisualFlagKey> = (typeof VISUAL_FLAG_VARIANTS)[K][number];
export type VisualFlagState = {
  [K in VisualFlagKey]: VisualFlagVariant<K>;
};

export const VISUAL_FLAG_KEYS: readonly VisualFlagKey[] = Object.keys(
  VISUAL_FLAG_VARIANTS
) as VisualFlagKey[];

export const VISUAL_FLAG_BATCHES: Readonly<Record<VisualFlagKey, string>> = {
  perfectEvadeDrama: 'batch-05',
  cutscenePanelMotion: 'batch-05',
  stageClearRankSlam: 'batch-05',
  bossSplashDrama: 'batch-05',
  assistCallFlash: 'batch-05',
  guardClashSparks: 'batch-05',
  healPickupAura: 'batch-05',
  specialCastRipple: 'batch-05',
  rainFloorRipples: 'batch-05',
  heavyHitCameraKick: 'batch-05',
  titleBackdropAlive: 'batch-05',
  knockdownDustWave: 'batch-05',
  comboPoses: 'batch-07',
  superCinema: 'batch-09',
  superBlastStyle: 'batch-09',
  superAuraStyle: 'batch-09',
  superChargeCue: 'batch-09',
  throwImpactSpec: 'batch-09',
  heroCapeFlow: 'batch-09',
  bossPhaseSurge: 'batch-09',
  weaponImpactBloom: 'batch-09',
  neonHorizonPulse: 'batch-09',
  ambientStageLife: 'batch-09',
  finisherZoomCut: 'batch-09',
  superAudioDrama: 'batch-09',
  enemyPowerDisplay: 'batch-09',
  heroPowerHud: 'batch-09',
};

export const DEFAULT_VISUAL_FLAGS: Readonly<VisualFlagState> = {
  perfectEvadeDrama: 'off',
  cutscenePanelMotion: 'off',
  stageClearRankSlam: 'off',
  bossSplashDrama: 'off',
  assistCallFlash: 'off',
  guardClashSparks: 'off',
  healPickupAura: 'off',
  specialCastRipple: 'off',
  rainFloorRipples: 'off',
  heavyHitCameraKick: 'off',
  titleBackdropAlive: 'off',
  knockdownDustWave: 'off',
  comboPoses: 'off',
  superCinema: 'off',
  superBlastStyle: 'off',
  superAuraStyle: 'off',
  superChargeCue: 'off',
  throwImpactSpec: 'off',
  heroCapeFlow: 'off',
  bossPhaseSurge: 'off',
  weaponImpactBloom: 'off',
  neonHorizonPulse: 'off',
  ambientStageLife: 'off',
  finisherZoomCut: 'off',
  superAudioDrama: 'off',
  enemyPowerDisplay: 'off',
  heroPowerHud: 'off',
};

export function isVisualFlagKey(key: string): key is VisualFlagKey {
  return Object.prototype.hasOwnProperty.call(VISUAL_FLAG_VARIANTS, key);
}

export function isValidVisualVariant<K extends VisualFlagKey>(
  key: K,
  value: unknown
): value is VisualFlagVariant<K> {
  if (typeof value !== 'string') return false;
  const allowed = VISUAL_FLAG_VARIANTS[key];
  return Boolean(allowed && (allowed as readonly string[]).includes(value));
}

export function parseVisualFlags(raw: unknown): VisualFlagState {
  const out: VisualFlagState = { ...DEFAULT_VISUAL_FLAGS };
  if (!raw || typeof raw !== 'object') return out;
  const record = raw as Record<string, unknown>;
  for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
    const key = VISUAL_FLAG_KEYS[i];
    const candidate = record[key];
    if (isValidVisualVariant(key, candidate)) {
      (out as Record<VisualFlagKey, string>)[key] = candidate;
    }
  }
  return out;
}

export function parseVisualFlagQuery(raw: string | null | undefined): Partial<VisualFlagState> {
  const out: Partial<VisualFlagState> = {};
  if (!raw || typeof raw !== 'string') return out;
  const pairs = raw.split(',');
  for (let i = 0; i < pairs.length; i++) {
    const item = pairs[i].trim();
    if (!item) continue;
    const sep = item.indexOf(':');
    if (sep <= 0) continue;
    const key = item.slice(0, sep).trim();
    const val = item.slice(sep + 1).trim();
    if (isVisualFlagKey(key) && isValidVisualVariant(key, val)) {
      (out as Record<VisualFlagKey, string>)[key] = val;
    }
  }
  return out;
}

export function serializeVisualFlagQuery(state: Partial<VisualFlagState>): string {
  const parts: string[] = [];
  for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
    const key = VISUAL_FLAG_KEYS[i];
    const val = state[key];
    if (val && val !== 'off' && isValidVisualVariant(key, val)) {
      parts.push(`${key}:${val}`);
    }
  }
  return parts.join(',');
}

type VisualFlagListener = (state: VisualFlagState) => void;

class VisualFlagsStore {
  private state: VisualFlagState = { ...DEFAULT_VISUAL_FLAGS };
  private readonly listeners = new Set<VisualFlagListener>();
  private readonly previewIsolated: boolean;

  constructor() {
    this.previewIsolated = this.detectPreviewIsolated();
    this.loadInitialState();
  }

  private detectPreviewIsolated(): boolean {
    if (typeof window === 'undefined' || !window.location) return false;
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('vfMode') === 'preview';
    } catch {
      return false;
    }
  }

  private loadInitialState(): void {
    const next: VisualFlagState = { ...DEFAULT_VISUAL_FLAGS };
    if (typeof window === 'undefined') {
      this.state = next;
      return;
    }

    if (!this.previewIsolated) {
      try {
        const raw = window.localStorage.getItem(VISUAL_FLAGS_STORAGE_KEY);
        if (raw) {
          const parsed = parseVisualFlags(JSON.parse(raw));
          Object.assign(next, parsed);
        }
      } catch {
        // Ignore corrupt or unavailable localStorage
      }
    }

    try {
      const params = new URLSearchParams(window.location.search);
      const vfRaw = params.get('vf');
      if (vfRaw) {
        const overrides = parseVisualFlagQuery(vfRaw);
        Object.assign(next, overrides);
      }
    } catch {
      // Ignore URL parse errors
    }

    this.state = next;
  }

  private persist(): void {
    if (this.previewIsolated || typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(VISUAL_FLAGS_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
  }

  private emit(): void {
    const snap = this.getAll();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  public get<K extends VisualFlagKey>(key: K): VisualFlagVariant<K> {
    return this.state[key];
  }

  public isActive(key: VisualFlagKey): boolean {
    return this.state[key] !== 'off';
  }

  public getAll(): VisualFlagState {
    return { ...this.state };
  }

  public getActiveCount(): number {
    let count = 0;
    for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
      if (this.state[VISUAL_FLAG_KEYS[i]] !== 'off') count += 1;
    }
    return count;
  }

  public isPreviewIsolated(): boolean {
    return this.previewIsolated;
  }

  public set<K extends VisualFlagKey>(key: K, value: VisualFlagVariant<K>): void {
    if (!isValidVisualVariant(key, value)) return;
    if (this.state[key] === value) return;
    this.state = { ...this.state, [key]: value };
    this.persist();
    this.emit();
  }

  public setMany(
    patch: Partial<VisualFlagState>,
    opts?: { replaceAll?: boolean; persist?: boolean }
  ): void {
    const base: VisualFlagState = opts?.replaceAll ? { ...DEFAULT_VISUAL_FLAGS } : { ...this.state };
    let changed = false;

    for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
      const key = VISUAL_FLAG_KEYS[i];
      if (Object.prototype.hasOwnProperty.call(patch, key)) {
        const candidate = patch[key];
        if (isValidVisualVariant(key, candidate)) {
          (base as Record<VisualFlagKey, string>)[key] = candidate;
        }
      }
      if (base[key] !== this.state[key]) {
        changed = true;
      }
    }

    if (!changed) return;
    this.state = base;
    if (opts?.persist !== false) {
      this.persist();
    }
    this.emit();
  }

  public resetAll(): void {
    this.setMany({ ...DEFAULT_VISUAL_FLAGS }, { replaceAll: true, persist: true });
  }

  public toQueryString(overrideState?: Partial<VisualFlagState>): string {
    return serializeVisualFlagQuery(overrideState ?? this.state);
  }

  public subscribe(listener: VisualFlagListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const visualFlags = new VisualFlagsStore();

/**
 * Listens for live visual flag updates sent from the Dev Studio Playtest Sandbox
 * iframe host (`window.postMessage`). Never persists incoming preview messages.
 */
export function attachVisualFlagsMessageBridge(): () => void {
  if (typeof window === 'undefined') return () => {};

  const onMessage = (event: MessageEvent): void => {
    const allowedOrigin = event.origin === window.location.origin || event.origin === 'null';
    if (!allowedOrigin) return;
    const data = event.data as { type?: unknown; flags?: unknown; replaceAll?: unknown } | null;
    if (!data || typeof data !== 'object' || data.type !== VISUAL_FLAGS_MESSAGE_TYPE) return;

    const rawFlags = data.flags;
    if (!rawFlags || typeof rawFlags !== 'object') return;
    const validPatch: Partial<VisualFlagState> = {};
    const record = rawFlags as Record<string, unknown>;
    for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
      const key = VISUAL_FLAG_KEYS[i];
      if (Object.prototype.hasOwnProperty.call(record, key)) {
        const val = record[key];
        if (isValidVisualVariant(key, val)) {
          (validPatch as Record<VisualFlagKey, string>)[key] = val;
        }
      }
    }
    visualFlags.setMany(validPatch, { replaceAll: Boolean(data.replaceAll), persist: false });
  };

  window.addEventListener('message', onMessage);
  return () => {
    window.removeEventListener('message', onMessage);
  };
}
