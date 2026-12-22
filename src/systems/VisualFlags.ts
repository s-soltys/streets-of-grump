/**
 * Multi-Variant Visual Experiment Feature Flags.
 *
 * Shared between the game runtime and Dev Studio. All runtime code, strings,
 * and comments in this module are strictly printable ASCII (32..126) for
 * QA Gate 4A BMFont safety.
 *
 * Lifecycle:
 *  - Batches 01-10 are resolved & archived. Batch 11 pitches one flag: jimothy (P115).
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
  jimothy: ['off', 'bin_cameo', 'tagalong']
} as const;

export type VisualFlagKey = string;
export type VisualFlagVariant<_K extends VisualFlagKey = VisualFlagKey> = string;
export type VisualFlagState = Record<string, string>;

export const VISUAL_FLAG_KEYS: readonly VisualFlagKey[] = Object.keys(VISUAL_FLAG_VARIANTS);

export const VISUAL_FLAG_BATCHES: Readonly<Record<string, string>> = { jimothy: 'batch-11' };

export const DEFAULT_VISUAL_FLAGS: Readonly<VisualFlagState> = { jimothy: 'off' };

export function isVisualFlagKey(key: string): key is VisualFlagKey {
  return Object.prototype.hasOwnProperty.call(VISUAL_FLAG_VARIANTS, key);
}

export function isValidVisualVariant(
  key: string,
  value: unknown
): value is string {
  if (typeof value !== 'string' || !isVisualFlagKey(key)) return false;
  const allowed = (VISUAL_FLAG_VARIANTS as Record<string, readonly string[]>)[key];
  return Boolean(allowed && allowed.includes(value));
}

export function parseVisualFlags(raw: unknown): VisualFlagState {
  const out: VisualFlagState = { ...DEFAULT_VISUAL_FLAGS };
  if (!raw || typeof raw !== 'object') return out;
  const record = raw as Record<string, unknown>;
  for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
    const key = VISUAL_FLAG_KEYS[i];
    const candidate = record[key];
    if (isValidVisualVariant(key, candidate)) {
      out[key] = candidate;
    }
  }
  return out;
}

export function parseVisualFlagQuery(raw: string | null | undefined): Partial<VisualFlagState> {
  const out: Partial<VisualFlagState> = {};
  if (!raw) return out;
  const parts = raw.split(',');
  for (let i = 0; i < parts.length; i++) {
    const piece = parts[i].trim();
    if (!piece) continue;
    const colon = piece.indexOf(':');
    const key = (colon >= 0 ? piece.slice(0, colon) : piece).trim();
    const val = colon >= 0 ? piece.slice(colon + 1).trim() : '';
    if (!isVisualFlagKey(key)) continue;
    if (isValidVisualVariant(key, val)) {
      out[key] = val;
    }
  }
  return out;
}

export function serializeVisualFlagQuery(flags: Partial<VisualFlagState>): string {
  const parts: string[] = [];
  for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
    const key = VISUAL_FLAG_KEYS[i];
    const val = flags[key];
    if (val && val !== 'off' && isValidVisualVariant(key, val)) {
      parts.push(`${key}:${val}`);
    }
  }
  return parts.join(',');
}

type VisualFlagsListener = (state: Readonly<VisualFlagState>) => void;

class VisualFlagsStore {
  private state: VisualFlagState = { ...DEFAULT_VISUAL_FLAGS };
  private readonly listeners = new Set<VisualFlagsListener>();
  private previewIsolated = false;

  constructor() {
    this.hydrateFromEnvironment();
  }

  private hydrateFromEnvironment(): void {
    if (typeof window === 'undefined') return;
    let params: URLSearchParams | null = null;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      params = null;
    }

    this.previewIsolated = params?.get('vfMode') === 'preview';
    const next: VisualFlagState = { ...DEFAULT_VISUAL_FLAGS };

    if (!this.previewIsolated) {
      try {
        const raw = window.localStorage.getItem(VISUAL_FLAGS_STORAGE_KEY);
        if (raw) {
          Object.assign(next, parseVisualFlags(JSON.parse(raw)));
        }
      } catch {
        // Ignore storage read or parse errors
      }
    }

    if (params) {
      const overrides = parseVisualFlagQuery(params.get('vf'));
      Object.assign(next, overrides);
    }

    this.state = next;
  }

  public isPreviewIsolated(): boolean {
    return this.previewIsolated;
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
    const snapshot = this.getAll();
    this.listeners.forEach((listener) => listener(snapshot));
  }

  public get(key: VisualFlagKey): string {
    return this.state[key] ?? 'off';
  }

  public isOn(key: VisualFlagKey): boolean {
    return this.get(key) !== 'off';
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

  public toQueryString(): string {
    return serializeVisualFlagQuery(this.state);
  }

  public set(
    key: VisualFlagKey,
    variant: string,
    opts?: { persist?: boolean }
  ): void {
    if (!isVisualFlagKey(key) || !isValidVisualVariant(key, variant)) return;
    if (this.state[key] === variant) return;
    this.state = { ...this.state, [key]: variant };
    if (opts?.persist !== false) this.persist();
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
          base[key] = candidate;
        }
      }
      if (base[key] !== this.state[key]) changed = true;
    }

    if (!changed) return;
    this.state = base;
    if (opts?.persist !== false) this.persist();
    this.emit();
  }

  public resetAll(): void {
    this.setMany({ ...DEFAULT_VISUAL_FLAGS }, { replaceAll: true, persist: true });
  }

  public subscribe(listener: VisualFlagsListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const visualFlags = new VisualFlagsStore();

let bridgeAttached = false;

export function attachVisualFlagsMessageBridge(): () => void {
  if (bridgeAttached || typeof window === 'undefined') return () => {};
  bridgeAttached = true;

  const onMessage = (event: MessageEvent) => {
    if (event.origin !== window.location.origin && event.origin !== 'null') return;
    const data = event.data as {
      type?: unknown;
      flags?: unknown;
      replaceAll?: unknown;
    } | null;
    if (!data || typeof data !== 'object' || data.type !== VISUAL_FLAGS_MESSAGE_TYPE) return;

    const validPatch: Partial<VisualFlagState> = {};
    if (data.flags && typeof data.flags === 'object') {
      const rec = data.flags as Record<string, unknown>;
      for (let i = 0; i < VISUAL_FLAG_KEYS.length; i++) {
        const key = VISUAL_FLAG_KEYS[i];
        const val = rec[key];
        if (isValidVisualVariant(key, val)) {
          validPatch[key] = val;
        }
      }
    }

    visualFlags.setMany(validPatch, { replaceAll: Boolean(data.replaceAll), persist: false });
  };

  window.addEventListener('message', onMessage);
  return () => {
    window.removeEventListener('message', onMessage);
    bridgeAttached = false;
  };
}
