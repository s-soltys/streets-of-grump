/**
 * Runtime Feature Flag System (v3.0).
 *
 * - Persists user preferences in localStorage (`streets-of-grump-flags-v2`).
 * - Supports non-destructive session URL overrides (`?ff=modernAudioMix:0,dynamicHitZoom:1`,
 *   `?ff=+dynamicHitZoom,-foregroundParallax`, or `?ff=reset`).
 * - Provides O(1) zero-allocation reads (`featureFlags.isEnabled(key)`) safe inside 60fps loops,
 *   plus reactive subscriptions for live toggling in Title Options, Pause Menu, and /studio/.
 */

export type FeatureFlagCategory = 'visual' | 'stage' | 'combat' | 'audio' | 'engine';

export type FeatureFlagKey =
  | 'modernColorDepth'
  | 'softTintedOutlines'
  | 'animatedPortraits'
  | 'bossIntroCards'
  | 'foregroundParallax'
  | 'enhancedAtmosphere'
  | 'bonusRaceStage'
  | 'bonusVerticalStage'
  | 'inStageBanter'
  | 'hitSparksAndTrails'
  | 'weaponThrowAssist'
  | 'combatReadabilityHints'
  | 'teamAssist'
  | 'superMeterMode'
  | 'dynamicHitZoom'
  | 'damageNumbers'
  | 'modernAudioMix'
  | 'piPerformanceMode'
  | 'coopFriendlyFire';

export interface FeatureFlagMeta {
  key: FeatureFlagKey;
  /** Pure printable ASCII (max 20 chars) for in-game BMFont menus */
  label: string;
  description: string;
  category: FeatureFlagCategory;
  defaultValue: boolean;
  experimental?: boolean;
}

export type FeatureFlagMap = Record<FeatureFlagKey, boolean>;

export const FEATURE_FLAG_CATALOG: readonly FeatureFlagMeta[] = [
  {
    key: 'modernColorDepth',
    label: 'MODERN COLOR',
    description: 'Full modern-retro color richness (OFF enables classic 9-bit Sega Genesis VDP quantization).',
    category: 'visual',
    defaultValue: true
  },
  {
    key: 'softTintedOutlines',
    label: 'SOFT CONTOURS',
    description: 'Hue-tinted modern-retro sprite contours (OFF applies classic high-contrast dark-ink punch).',
    category: 'visual',
    defaultValue: true
  },
  {
    key: 'animatedPortraits',
    label: 'ANIM PORTRAITS',
    description: 'Expressive hero and boss portraits (blink, talk, battle shout) on HUD, Char Select, and Cutscenes.',
    category: 'visual',
    defaultValue: true
  },
  {
    key: 'bossIntroCards',
    label: 'BOSS SPLASH CARDS',
    description: 'Stylized 0.9s arcade title-card splash when major bosses enter (auto-skipped in Pi Perf Mode).',
    category: 'visual',
    defaultValue: true
  },
  {
    key: 'foregroundParallax',
    label: 'FG PARALLAX',
    description: 'Layer 4 foreground depth silhouettes (1.22x scroll) that auto-dim during locked combat arenas.',
    category: 'stage',
    defaultValue: true
  },
  {
    key: 'enhancedAtmosphere',
    label: 'STAGE ATMOSPHERE',
    description: 'Animated stage details: passing U8 trains, dome floodlights, neon flicker, rain, embers, and fireflies.',
    category: 'stage',
    defaultValue: true
  },
  {
    key: 'bonusRaceStage',
    label: 'RIFT HIGHWAY STAGE',
    description: 'Include W2-R: Rift Highway high-speed chase between Berlin (W2-3) and Fantasy (W3-1) in campaign flow.',
    category: 'stage',
    defaultValue: true
  },
  {
    key: 'bonusVerticalStage',
    label: 'SPIRE ASCENT STAGE',
    description: 'Include W3-R: Retcon Spire Ascent vertical skyway shooter between Airship (W3-2) and Throne (W3-3).',
    category: 'stage',
    defaultValue: true
  },
  {
    key: 'inStageBanter',
    label: 'IN-STAGE BANTER',
    description: 'Non-blocking mid-stage mini-portrait quips from Danny, Brian, and Arin during waves, swaps, and bosses.',
    category: 'stage',
    defaultValue: true
  },
  {
    key: 'hitSparksAndTrails',
    label: 'SLASH TRAILS/FX',
    description: 'Tapered crescent weapon slash arcs, echoes, directional impact sparks, and material shatter debris.',
    category: 'combat',
    defaultValue: true
  },
  {
    key: 'weaponThrowAssist',
    label: 'THROW AIM ASSIST',
    description: 'Subtle Z-lane tracking assist (+/-22px) on thrown weapons vs strict classic horizontal aim.',
    category: 'combat',
    defaultValue: true
  },
  {
    key: 'combatReadabilityHints',
    label: 'COMBAT CALLOUTS',
    description: 'Contextual PICK/SWAP prompts, boss slam danger rings, and ARMOR BREAK callouts.',
    category: 'combat',
    defaultValue: true
  },
  {
    key: 'teamAssist',
    label: 'TAG ASSIST STRIKE',
    description: 'Press E / LT (or LB+Hit) to summon a benched partner for a drive-by assist attack (8s cooldown).',
    category: 'combat',
    defaultValue: true
  },
  {
    key: 'superMeterMode',
    label: 'STAR SUPER METER',
    description: 'Modern SoR4/TMNT Star Meter: specials spend combo-charged meter instead of HP (OFF = classic HP cost).',
    category: 'combat',
    defaultValue: true
  },
  {
    key: 'dynamicHitZoom',
    label: 'DYNAMIC HIT ZOOM',
    description: 'Subtle micro-camera zoom punch (1.035x) on heavy cleaves, armor breaks, dismounts, and boss KOs.',
    category: 'combat',
    defaultValue: true
  },
  {
    key: 'damageNumbers',
    label: 'DAMAGE NUMBERS',
    description: 'Floating arcade damage numbers on enemy hits and critical weapon cleaves.',
    category: 'combat',
    defaultValue: true
  },
  {
    key: 'coopFriendlyFire',
    label: '2P FRIENDLY FIRE',
    description: 'Classic arcade 2P Co-Op friendly fire (players can accidentally strike or knock down each other).',
    category: 'combat',
    defaultValue: false
  },
  {
    key: 'modernAudioMix',
    label: 'MODERN AUDIO MIX',
    description: 'Modern-retro stereo hybrid live-band Web Audio engine (OFF switches live to classic dry 16-bit FM).',
    category: 'audio',
    defaultValue: true
  },
  {
    key: 'piPerformanceMode',
    label: 'PI PERF MODE',
    description: 'Raspberry Pi Zero 2 W mode: removes all WebGL camera filters and trims particles/afterimages/audio.',
    category: 'engine',
    defaultValue: false
  }
] as const;

const STORAGE_KEY = 'streets-of-grump-flags-v2';
const LEGACY_V1_STORAGE_KEY = 'streets-of-grump-flags-v1';
const SETTINGS_STORAGE_KEY = 'streets-of-grump-settings-v1';

const VALID_KEYS = new Set<string>(FEATURE_FLAG_CATALOG.map((m) => m.key));

const DEFAULT_FLAGS: FeatureFlagMap = FEATURE_FLAG_CATALOG.reduce((acc, item) => {
  acc[item.key] = item.defaultValue;
  return acc;
}, {} as FeatureFlagMap);

type AnyListener = (flags: FeatureFlagMap, changedKey?: FeatureFlagKey) => void;
type KeyListener = (enabled: boolean) => void;

class FeatureFlagsStore {
  private saved: FeatureFlagMap = { ...DEFAULT_FLAGS };
  private sessionOverrides: Partial<FeatureFlagMap> = {};
  private effective: FeatureFlagMap = { ...DEFAULT_FLAGS };
  private listeners = new Set<AnyListener>();
  private keyListeners = new Map<FeatureFlagKey, Set<KeyListener>>();

  constructor() {
    this.load();
    this.recompute();
  }

  private load(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const rawV2 = window.localStorage.getItem(STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2) as Record<string, unknown>;
        for (const meta of FEATURE_FLAG_CATALOG) {
          if (typeof parsed[meta.key] === 'boolean') {
            this.saved[meta.key] = parsed[meta.key] as boolean;
          }
        }
        return;
      }

      // First boot on v2: start cleanly from v2 defaults (17 ON; coopFriendlyFire & piPerformanceMode OFF)
      // so returning players who previously enabled all v1 flags are not stuck in Pi Perf or Friendly Fire.
      this.saved = { ...DEFAULT_FLAGS };

      // Preserve saved 9-bit VDP quantization preference from SettingsStore if present.
      try {
        const rawSettings = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (rawSettings) {
          const parsedSettings = JSON.parse(rawSettings) as Record<string, unknown>;
          if (typeof parsedSettings.vdpQuantize === 'boolean') {
            this.saved.modernColorDepth = !parsedSettings.vdpQuantize;
          }
        }
      } catch {
        // Ignore malformed legacy settings
      }

      // Carry over only modernAudioMix preference from v1 storage if present.
      try {
        const rawV1 = window.localStorage.getItem(LEGACY_V1_STORAGE_KEY);
        if (rawV1) {
          const parsedV1 = JSON.parse(rawV1) as Record<string, unknown>;
          if (typeof parsedV1.modernAudioMix === 'boolean') {
            this.saved.modernAudioMix = parsedV1.modernAudioMix;
          }
        }
      } catch {
        // Ignore malformed legacy v1 flags
      }

      this.save();
    } catch {
      this.saved = { ...DEFAULT_FLAGS };
    }
  }

  private save(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.saved));
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  private recompute(): void {
    for (const meta of FEATURE_FLAG_CATALOG) {
      const ov = this.sessionOverrides[meta.key];
      this.effective[meta.key] = ov !== undefined ? ov : this.saved[meta.key];
    }
  }

  private notify(changedKey?: FeatureFlagKey): void {
    const snapshot = this.getAll();
    if (changedKey) {
      const set = this.keyListeners.get(changedKey);
      if (set) {
        const val = this.effective[changedKey];
        for (const fn of set) fn(val);
      }
    } else {
      for (const [k, set] of this.keyListeners.entries()) {
        const val = this.effective[k];
        for (const fn of set) fn(val);
      }
    }
    for (const fn of this.listeners) fn(snapshot, changedKey);
  }

  /** Fast O(1), zero-allocation read safe inside 60fps update loops. */
  public isEnabled(key: FeatureFlagKey): boolean {
    return this.effective[key];
  }

  public getAll(): FeatureFlagMap {
    return { ...this.effective };
  }

  public getDefaults(): FeatureFlagMap {
    return { ...DEFAULT_FLAGS };
  }

  public savedValue(key: FeatureFlagKey): boolean {
    return this.saved[key];
  }

  public hasUrlOverride(key: FeatureFlagKey): boolean {
    return this.sessionOverrides[key] !== undefined;
  }

  public set(key: FeatureFlagKey, value: boolean): void {
    const prev = this.effective[key];
    this.saved[key] = value;
    delete this.sessionOverrides[key];
    this.effective[key] = value;
    this.save();
    if (prev !== value) {
      this.notify(key);
    }
  }

  public toggle(key: FeatureFlagKey): boolean {
    const next = !this.effective[key];
    this.set(key, next);
    return next;
  }

  public resetAll(): void {
    this.saved = { ...DEFAULT_FLAGS };
    this.sessionOverrides = {};
    this.recompute();
    this.save();
    this.notify();
  }

  /**
   * Parses `?ff=...` URL query overrides into a session-only layer (does NOT clobber localStorage).
   * Supported tokens (comma-separated):
   *  - `key:1` / `key:0` / `key:true` / `key:false` / `key:on` / `key:off`
   *  - `+key` (enable) / `-key` (disable)
   *  - `reset` (clears persisted prefs back to defaults)
   */
  public applyUrlOverrides(search?: string): FeatureFlagKey[] {
    const query = search ?? (typeof window !== 'undefined' ? window.location.search : '');
    const params = new URLSearchParams(query);
    const raw = params.get('ff');
    if (!raw) return [];

    const applied: FeatureFlagKey[] = [];
    for (const part of raw.split(',')) {
      const token = part.trim();
      if (!token) continue;
      if (token.toLowerCase() === 'reset') {
        this.resetAll();
        continue;
      }
      let key = '';
      let val: boolean | null = null;
      if (token.startsWith('+')) {
        key = token.slice(1).trim();
        val = true;
      } else if (token.startsWith('-')) {
        key = token.slice(1).trim();
        val = false;
      } else if (token.includes(':') || token.includes('=')) {
        const sep = token.includes(':') ? ':' : '=';
        const [k, v] = token.split(sep);
        key = (k ?? '').trim();
        const norm = (v ?? '').trim().toLowerCase();
        if (norm === '1' || norm === 'true' || norm === 'on') val = true;
        else if (norm === '0' || norm === 'false' || norm === 'off') val = false;
      } else {
        key = token;
        val = true;
      }
      if (val !== null && VALID_KEYS.has(key)) {
        const fk = key as FeatureFlagKey;
        this.sessionOverrides[fk] = val;
        applied.push(fk);
      }
    }

    if (applied.length > 0) {
      this.recompute();
      this.notify();
    }
    return applied;
  }

  /** Serializes only non-default flags (or all flags if `includeDefaults=true`) into a `?ff=` value. */
  public toQueryValue(includeDefaults = false): string {
    const parts: string[] = [];
    for (const meta of FEATURE_FLAG_CATALOG) {
      const cur = this.effective[meta.key];
      if (includeDefaults || cur !== meta.defaultValue) {
        parts.push(`${meta.key}:${cur ? '1' : '0'}`);
      }
    }
    return parts.join(',');
  }

  public toQueryString(includeDefaults = false): string {
    const val = this.toQueryValue(includeDefaults);
    return val ? `?ff=${val}` : '';
  }

  public subscribe(listener: AnyListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public subscribeKey(key: FeatureFlagKey, listener: KeyListener): () => void {
    let set = this.keyListeners.get(key);
    if (!set) {
      set = new Set<KeyListener>();
      this.keyListeners.set(key, set);
    }
    set.add(listener);
    return () => {
      set?.delete(listener);
    };
  }
}

export const featureFlags = new FeatureFlagsStore();
