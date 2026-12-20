import type Phaser from 'phaser';
import { CENTER_X, FONT_SMALL, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { glyph, type PlayerSlot, type PromptAction } from './Controls';
import { playerDevices } from './PlayerDevices';

export type { PromptAction } from './Controls';

/**
 * Plug-and-Play Controller Detection & Retro Arcade Toast System (v1.2).
 *
 * - Zero per-frame overhead: attaches once to window `gamepadconnected` / `gamepaddisconnected`
 *   events (plus a single initial snapshot of `navigator.getGamepads()` on startup).
 * - Cleans up window listeners and active scene attachments automatically on Vite HMR dispose.
 * - Renders a sleek, non-blocking top-center retro arcade toast at `STAGE_DEPTHS.OVERLAY`
 *   for 2.6 seconds whenever a controller connects or disconnects mid-game.
 */

export interface GamepadConnectionEvent {
  connected: boolean;
  index: number;
  name: string;
  connectedCount: number;
  activePadName: string | null;
}

type GamepadChangeListener = (event: GamepadConnectionEvent) => void;

const SCENE_EVENT_SHUTDOWN = 'shutdown';
const SCENE_EVENT_DESTROY = 'destroy';

const TOAST_SLIDE_IN_MS = 180;
const TOAST_HOLD_MS = 2200;
const TOAST_SLIDE_OUT_MS = 220; // Total duration: 180 + 2200 + 220 = 2600ms (2.6s)
const TOAST_HIDDEN_Y = -24;
const TOAST_VISIBLE_Y = 22;
const TOAST_PANEL_H = 30;

const PAD_BRAND_PATTERNS: ReadonlyArray<{ pattern: RegExp; label: string }> = [
  { pattern: /gamepi|gpi\s*case|waveshare|retroflag|gpio|raspberry|rpi/i, label: 'GAMEPI PAD' },
  { pattern: /8bitdo/i, label: '8BITDO PAD' },
  { pattern: /xbox|xinput|x-box|microsoft|045e/i, label: 'XBOX PAD' },
  { pattern: /dualsense/i, label: 'DUALSENSE PAD' },
  { pattern: /dualshock|playstation|sony|ps[345]|054c/i, label: 'PS PAD' },
  { pattern: /pro\s*controller|joy-?con|switch|nintendo|057e/i, label: 'SWITCH PAD' },
  { pattern: /snes|super\s*nintendo|buffalo/i, label: 'SNES PAD' },
  { pattern: /steam|valve|28de/i, label: 'STEAM PAD' },
  { pattern: /sega|genesis|mega\s*drive|saturn/i, label: 'SEGA PAD' },
  { pattern: /logitech|046d/i, label: 'LOGITECH PAD' },
  { pattern: /hori/i, label: 'HORI PAD' },
  { pattern: /razer/i, label: 'RAZER PAD' },
  { pattern: /backbone/i, label: 'BACKBONE PAD' },
  { pattern: /stadia/i, label: 'STADIA PAD' }
];

function sanitizeAscii(raw: string, maxLen = 40): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      out += raw[i];
    }
  }
  return out.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

/**
 * Converts a browser Gamepad `id` + `index` into a crisp, BMFont-safe ASCII display name
 * (e.g., `'XBOX PAD'`, `'8BITDO PAD'`, `'GAMEPI PAD'`, `'GAMEPAD #1'`).
 */
export function formatGamepadName(rawId: string | undefined | null, index = 0): string {
  const safeIndex = Number.isFinite(index) && index >= 0 ? Math.floor(index) : 0;
  const cleaned = typeof rawId === 'string' ? sanitizeAscii(rawId, 128) : '';

  if (cleaned) {
    for (const rule of PAD_BRAND_PATTERNS) {
      if (rule.pattern.test(cleaned)) {
        return rule.label;
      }
    }
  }

  return `GAMEPAD #${safeIndex + 1}`;
}

function getWindowSafe(): Window | null {
  try {
    if (typeof window !== 'undefined') return window;
    const g = globalThis as typeof globalThis & { window?: Window };
    return g.window ?? null;
  } catch {
    return null;
  }
}

export class GamepadToastManager {
  private pads = new Map<number, string>();
  private lastActiveIndex: number | null = null;
  private listeners = new Set<GamepadChangeListener>();
  private sceneDetachers = new Set<() => void>();
  private boundWindow: Window | null = null;
  private disposed = false;

  private readonly onPadConnected = (ev: Event): void => {
    const pad = (ev as GamepadEvent).gamepad;
    if (!pad) return;
    const index = Number.isFinite(pad.index) && pad.index >= 0 ? Math.floor(pad.index) : 0;
    const name = formatGamepadName(pad.id, index);
    this.pads.set(index, name);
    this.lastActiveIndex = index;
    this.emit({
      connected: true,
      index,
      name,
      connectedCount: this.pads.size,
      activePadName: this.getActivePadName()
    });
  };

  private readonly onPadDisconnected = (ev: Event): void => {
    const pad = (ev as GamepadEvent).gamepad;
    if (!pad) return;
    const index = Number.isFinite(pad.index) && pad.index >= 0 ? Math.floor(pad.index) : 0;
    const name = this.pads.get(index) ?? formatGamepadName(pad.id, index);
    this.pads.delete(index);
    if (this.lastActiveIndex === index) {
      this.lastActiveIndex = this.findLowestPadIndex();
    }
    this.emit({
      connected: false,
      index,
      name,
      connectedCount: this.pads.size,
      activePadName: this.getActivePadName()
    });
  };

  constructor() {
    this.scanInitialGamepads();
    this.bindWindowEvents();
  }

  private findLowestPadIndex(): number | null {
    let lowest: number | null = null;
    for (const idx of this.pads.keys()) {
      if (lowest === null || idx < lowest) lowest = idx;
    }
    return lowest;
  }

  private scanInitialGamepads(): void {
    try {
      const win = getWindowSafe();
      const nav = win?.navigator ?? (typeof navigator !== 'undefined' ? navigator : undefined);
      if (!nav || typeof nav.getGamepads !== 'function') return;
      const list = nav.getGamepads();
      if (!list) return;
      for (let i = 0; i < list.length; i++) {
        const pad = list[i];
        if (!pad || pad.connected === false) continue;
        const index = Number.isFinite(pad.index) && pad.index >= 0 ? Math.floor(pad.index) : i;
        this.pads.set(index, formatGamepadName(pad.id, index));
      }
      this.lastActiveIndex = this.findLowestPadIndex();
    } catch {
      // Ignore browser permissions / sandbox restrictions on navigator.getGamepads
    }
  }

  private bindWindowEvents(): void {
    const win = getWindowSafe();
    if (!win || typeof win.addEventListener !== 'function') return;
    this.boundWindow = win;
    win.addEventListener('gamepadconnected', this.onPadConnected);
    win.addEventListener('gamepaddisconnected', this.onPadDisconnected);
  }

  private emit(event: GamepadConnectionEvent): void {
    for (const fn of [...this.listeners]) {
      fn(event);
    }
  }

  public isConnected(): boolean {
    return this.pads.size > 0;
  }

  public getConnectedCount(): number {
    return this.pads.size;
  }

  public getActivePadName(): string | null {
    if (this.pads.size === 0) return null;
    if (this.lastActiveIndex !== null && this.pads.has(this.lastActiveIndex)) {
      return this.pads.get(this.lastActiveIndex) ?? null;
    }
    const lowest = this.findLowestPadIndex();
    return lowest !== null ? (this.pads.get(lowest) ?? null) : null;
  }

  public subscribe(listener: GamepadChangeListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Attaches a non-blocking top-center retro arcade toast banner at `STAGE_DEPTHS.OVERLAY`
   * to `scene`. Displays for 2.6s whenever a gamepad connects or disconnects mid-game, and
   * unsubscribes automatically on scene shutdown or destroy.
   */
  public attachToScene(scene: Phaser.Scene): () => void {
    let detached = false;
    let activeContainer: Phaser.GameObjects.Container | null = null;
    let activeTween: Phaser.Tweens.Tween | null = null;
    let holdTimer: Phaser.Time.TimerEvent | null = null;

    const clearToast = (): void => {
      if (activeTween) {
        activeTween.stop();
        activeTween = null;
      }
      if (holdTimer) {
        holdTimer.remove(false);
        holdTimer = null;
      }
      if (activeContainer) {
        activeContainer.destroy();
        activeContainer = null;
      }
    };

    const showToast = (event: GamepadConnectionEvent): void => {
      if (detached || this.disposed) return;
      if (!scene.sys || !scene.scene || !scene.scene.isActive()) return;

      clearToast();

      const accentColor = event.connected ? 0x3be07e : 0xf97316;
      const titleColor = event.connected ? 0xffcf44 : 0xffa4c4;
      const subColor = event.connected ? 0x48e0f0 : 0xdbe2f4;

      const titleStr = sanitizeAscii(
        event.connected ? `${event.name} CONNECTED` : `${event.name} DISCONNECTED`,
        36
      );
      const subStr = sanitizeAscii(
        event.connected
          ? `${formatPromptGlyph('attack', true)}:HIT ${formatPromptGlyph('jump', true)}:JMP ${formatPromptGlyph('swap', true)}:SWP ${formatPromptGlyph('pause', true)}:PAUSE`
          : event.connectedCount > 0 && event.activePadName
            ? `${event.activePadName} STILL ACTIVE`
            : `KEYBOARD: ${formatPromptGlyph('attack', false)} HIT ${formatPromptGlyph('jump', false)} JMP ${formatPromptGlyph('pause', false)}`,
        40
      );

      const maxChars = Math.max(titleStr.length, subStr.length);
      const panelW = Math.min(GAME_WIDTH - 24, Math.max(220, maxChars * 8 + 42));
      const panelH = TOAST_PANEL_H;

      const container = scene.add
        .container(CENTER_X, TOAST_HIDDEN_Y)
        .setDepth(STAGE_DEPTHS.OVERLAY)
        .setScrollFactor(0)
        .setAlpha(0);

      const shadow = scene.add.rectangle(2, 2, panelW, panelH, 0x04050c, 0.72);
      const bg = scene.add.rectangle(0, 0, panelW, panelH, 0x0b0e1d, 0.94).setStrokeStyle(2, accentColor);
      const topGloss = scene.add.rectangle(0, -panelH / 2 + 2, panelW - 8, 1, accentColor, 0.45);

      // Tiny retro pixel-pad icon built purely from shapes (zero texture dependency)
      const iconX = -panelW / 2 + 16;
      const padBody = scene.add.rectangle(iconX, 0, 14, 9, 0x1b223d, 1).setStrokeStyle(1, accentColor);
      const dpadH = scene.add.rectangle(iconX - 4, 0, 4, 2, 0xdbe2f4, 1);
      const dpadV = scene.add.rectangle(iconX - 4, 0, 2, 4, 0xdbe2f4, 1);
      const btnA = scene.add.rectangle(iconX + 3, 1, 2, 2, accentColor, 1);
      const btnB = scene.add.rectangle(iconX + 5, -1, 2, 2, 0xffcf44, 1);

      const textX = 8;
      const hasBmFont = Boolean(scene.cache?.bitmapFont?.exists(FONT_SMALL));
      const titleObj = hasBmFont
        ? scene.add.bitmapText(textX, -6, FONT_SMALL, titleStr, 8).setOrigin(0.5).setTint(titleColor)
        : scene.add
            .text(textX, -6, titleStr, {
              fontFamily: 'monospace',
              fontSize: '9px',
              color: event.connected ? '#ffcf44' : '#ffa4c4'
            })
            .setOrigin(0.5);

      const subObj = hasBmFont
        ? scene.add.bitmapText(textX, 6, FONT_SMALL, subStr, 8).setOrigin(0.5).setTint(subColor)
        : scene.add
            .text(textX, 6, subStr, {
              fontFamily: 'monospace',
              fontSize: '8px',
              color: event.connected ? '#48e0f0' : '#dbe2f4'
            })
            .setOrigin(0.5);

      container.add([shadow, bg, topGloss, padBody, dpadH, dpadV, btnA, btnB, titleObj, subObj]);
      activeContainer = container;

      if (scene.tweens) {
        activeTween = scene.tweens.add({
          targets: container,
          y: TOAST_VISIBLE_Y,
          alpha: 1,
          duration: TOAST_SLIDE_IN_MS,
          ease: 'Back.easeOut'
        });
      } else {
        container.setPosition(CENTER_X, TOAST_VISIBLE_Y).setAlpha(1);
      }

      if (scene.time) {
        holdTimer = scene.time.delayedCall(TOAST_SLIDE_IN_MS + TOAST_HOLD_MS, () => {
          holdTimer = null;
          if (detached || activeContainer !== container) return;
          if (scene.tweens && scene.scene?.isActive()) {
            activeTween = scene.tweens.add({
              targets: container,
              y: TOAST_HIDDEN_Y,
              alpha: 0,
              duration: TOAST_SLIDE_OUT_MS,
              ease: 'Quad.easeIn',
              onComplete: () => {
                if (activeContainer === container) {
                  clearToast();
                }
              }
            });
          } else {
            clearToast();
          }
        });
      }
    };

    const unsub = this.subscribe(showToast);

    const detach = (): void => {
      if (detached) return;
      detached = true;
      unsub();
      this.sceneDetachers.delete(detach);
      scene.events?.off(SCENE_EVENT_SHUTDOWN, detach);
      scene.events?.off(SCENE_EVENT_DESTROY, detach);
      clearToast();
    };

    this.sceneDetachers.add(detach);
    scene.events?.once(SCENE_EVENT_SHUTDOWN, detach);
    scene.events?.once(SCENE_EVENT_DESTROY, detach);

    return detach;
  }

  /**
   * Releases global window listeners and detaches any active scene toasts (called on HMR dispose).
   */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const detach of [...this.sceneDetachers]) {
      detach();
    }
    this.sceneDetachers.clear();
    this.listeners.clear();
    if (this.boundWindow) {
      this.boundWindow.removeEventListener('gamepadconnected', this.onPadConnected);
      this.boundWindow.removeEventListener('gamepaddisconnected', this.onPadDisconnected);
      this.boundWindow = null;
    }
    this.pads.clear();
    this.lastActiveIndex = null;
  }
}

export const gamepadToast = new GamepadToastManager();

/**
 * Returns a concise, printable-ASCII button hint for the given combat/UI action,
 * automatically switching between keyboard (`'Z/J'`) and gamepad (`'X/B'`, `'A'`, `'LB'`) hints.
 */
export function playerGlyph(action: PromptAction, slot: PlayerSlot): string {
  return playerDevices.coop
    ? glyph(action, Boolean(playerDevices.pad(slot)), slot)
    : glyph(action, gamepadToast.isConnected());
}

export function formatPromptGlyph(action: PromptAction, useGamepad?: boolean): string {
  if (useGamepad !== undefined) return glyph(action, useGamepad);
  const first = playerGlyph(action, 0);
  if (!playerDevices.coop) return first;
  const second = playerGlyph(action, 1);
  if (first === second) return first;
  if (action === 'pause') return playerDevices.pad(0) || playerDevices.pad(1) ? 'ESC/START' : 'ESC';
  return first.split('/')[0] + '/' + second.split('/')[0];
}

// A reconnect can change ownership without a browser gamepadconnected event.
export function onControlsChange(refresh: () => void): () => void {
  const unplug = gamepadToast.subscribe(refresh);
  const reassign = playerDevices.subscribe(refresh);
  return () => { unplug(); reassign(); };
}

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    gamepadToast.dispose();
  });
}
