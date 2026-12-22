import type { PlayerSlot } from './Controls';

type PadId = Pick<Gamepad, 'index' | 'id'>;
type Device = PadId | 'keyboard' | null;
const SLOTS = [0, 1] as const;

export function connectedPads(): readonly (Gamepad | null)[] {
  try {
    return navigator.getGamepads?.() ?? [];
  } catch {
    // Embedded pages may disable gamepad access.
    return [];
  }
}

const STICK_ON = 0.35;
const STICK_OFF = 0.25;
/** sin(22.5 deg): every one of the eight directions gets an equal slice of the circle. */
const SECTOR = 0.3827;
const tilted = new Set<number>();

/** Which way the left stick points. It lets go later than it starts, so a hand at the edge does not flicker into a sprint. */
export function stickDirection(pad: Pick<Gamepad, 'index' | 'axes'>): { x: -1 | 0 | 1; y: -1 | 0 | 1 } {
  const [ax = 0, ay = 0] = pad.axes;
  const reach = Math.hypot(ax, ay);
  if (reach < (tilted.has(pad.index) ? STICK_OFF : STICK_ON)) {
    tilted.delete(pad.index);
    return { x: 0, y: 0 };
  }
  tilted.add(pad.index);
  const side = (v: number) => (v > reach * SECTOR ? 1 : v < -reach * SECTOR ? -1 : 0);
  return { x: side(ax), y: side(ay) };
}

export function padBusy(pad: Gamepad): boolean {
  return pad.buttons.some(b => b.pressed) || Math.hypot(pad.axes[0], pad.axes[1]) > STICK_ON;
}

// A campaign owns its assignments across scene shutdowns. A browser index is
// neither a player number nor a guarantee that the same device is still there.
export class PlayerDevices {
  private devices: [Device, Device] = [null, null];
  private missing = new Set<PlayerSlot>();
  private listeners = new Set<() => void>();
  private heldOnEntry = new Map<number, Set<number>>();
  public coop = false;

  public begin(coop: boolean): void {
    this.coop = coop;
    this.devices = [null, null];
    this.missing.clear();
    this.heldOnEntry.clear();
    this.changed();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private changed(): void {
    for (const listener of this.listeners) listener();
  }

  public pad(slot: PlayerSlot): PadId | null {
    const device = this.devices[slot];
    return device && device !== 'keyboard' ? device : null;
  }

  public owner(pad: PadId): PlayerSlot | undefined {
    return SLOTS.find(slot => {
      const device = this.pad(slot);
      return device?.index === pad.index && device.id === pad.id && !this.missing.has(slot);
    });
  }

  public label(slot: PlayerSlot): string {
    const pad = this.pad(slot);
    if (pad) return 'PAD ' + (pad.index + 1);
    return this.devices[slot] ? 'KEYS' : 'JOIN';
  }

  public claimKeys(slot: PlayerSlot): void {
    if (!this.coop || this.devices[slot]) return;
    this.devices[slot] = 'keyboard';
    this.changed();
  }

  public join(pads: readonly (Gamepad | null)[]): void {
    for (const pad of pads) {
      if (!pad?.connected || this.owner(pad) !== undefined) continue;
      const held = this.heldButtons(pad);
      if (!pad.buttons.some((b, i) => b.pressed && !held?.has(i))) continue;
      const slot = SLOTS.find(i => !this.devices[i]);
      if (slot === undefined) return;
      this.devices[slot] = { index: pad.index, id: pad.id };
      this.changed();
    }
  }

  // A press that dismissed a menu must not also pause or spend a continue
  // on the next scene's first frame. Other buttons and the other pad stay live.
  public suppressHeldButtons(): void {
    this.heldOnEntry.clear();
    for (const pad of connectedPads()) {
      if (!pad?.connected) continue;
      const held = new Set<number>();
      pad.buttons.forEach((button, i) => { if (button.pressed) held.add(i); });
      if (held.size) this.heldOnEntry.set(pad.index, held);
    }
  }

  public heldButtons(pad: Gamepad): ReadonlySet<number> | undefined {
    const held = this.heldOnEntry.get(pad.index);
    if (!held) return;
    for (const i of held) {
      if (!pad.buttons[i]?.pressed) held.delete(i);
    }
    if (held.size) return held;
    this.heldOnEntry.delete(pad.index);
  }

  public check(pads: readonly (Gamepad | null)[], disconnected?: PadId): void {
    if (!this.coop) return;
    for (const slot of SLOTS) {
      const device = this.pad(slot);
      if (!device) continue;
      const current = pads[device.index];
      if (disconnected?.index === device.index || !current?.connected || current.id !== device.id) {
        this.missing.add(slot);
      }
    }
  }

  public get waiting(): PlayerSlot | undefined {
    return SLOTS.find(slot => this.missing.has(slot));
  }

  public restore(slot: PlayerSlot, pad?: Gamepad): void {
    if (!this.missing.has(slot) || (pad && (!pad.connected || this.owner(pad) !== undefined))) return;
    this.devices[slot] = pad ? { index: pad.index, id: pad.id } : 'keyboard';
    this.missing.delete(slot);
    this.changed();
  }
}

export const playerDevices = new PlayerDevices();
