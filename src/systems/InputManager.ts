import Phaser from 'phaser';
import type { PlayerInputState } from '../types/game';

interface PrevButtons {
  left: boolean;
  right: boolean;
  attack: boolean;
  jump: boolean;
  special: boolean;
  swap: boolean;
  throwBtn: boolean;
  rb: boolean;
  start: boolean;
  lastLeftTapAt: number;
  lastRightTapAt: number;
  lastAttackAt: number;
  lastJumpAt: number;
  blitzDir: 1 | -1 | 0;
  blitzWindowUntilMs: number;
}

interface GamepadScratch {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  attack: boolean;
  jump: boolean;
  special: boolean;
  swap: boolean;
  throwBtn: boolean;
  rb: boolean;
  start: boolean;
}

interface HitstopLatch {
  justAttack: boolean;
  justJump: boolean;
  justSpecial: boolean;
  justSwap: boolean;
  justThrow: boolean;
  justStart: boolean;
  justBlitzLeft: boolean;
  justBlitzRight: boolean;
  chordReady: boolean;
  justRb: boolean;
}

const DOUBLE_TAP_MS = 260;
const BLITZ_WINDOW_MS = 220;
const CHORD_WINDOW_MS = 60;

const PREVENT_SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', ' ']);

function makeEmptyInputState(): PlayerInputState {
  return {
    left: false,
    right: false,
    up: false,
    down: false,
    attack: false,
    justAttack: false,
    jump: false,
    justJump: false,
    special: false,
    justSpecial: false,
    swap: false,
    justSwap: false,
    throwBtn: false,
    justThrow: false,
    justStart: false,
    justBlitzLeft: false,
    justBlitzRight: false,
    moveX: 0,
    moveY: 0
  };
}

function makeEmptyLatch(): HitstopLatch {
  return {
    justAttack: false,
    justJump: false,
    justSpecial: false,
    justSwap: false,
    justThrow: false,
    justStart: false,
    justBlitzLeft: false,
    justBlitzRight: false,
    chordReady: false,
    justRb: false
  };
}

export class InputManager {
  private scene: Phaser.Scene;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private prev: [PrevButtons, PrevButtons];
  private chordReady: [boolean, boolean] = [false, false];
  private justRbPressed: [boolean, boolean] = [false, false];
  private controlsDialog: HTMLDialogElement | null = null;

  private readonly gpScratch: GamepadScratch = {
    left: false,
    right: false,
    up: false,
    down: false,
    attack: false,
    jump: false,
    special: false,
    swap: false,
    throwBtn: false,
    rb: false,
    start: false
  };
  private readonly pollScratch: [PlayerInputState, PlayerInputState] = [makeEmptyInputState(), makeEmptyInputState()];
  private readonly hitstopLatch: [HitstopLatch, HitstopLatch] = [makeEmptyLatch(), makeEmptyLatch()];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.controlsDialog =
      typeof document !== 'undefined' ? (document.getElementById('controls-dialog') as HTMLDialogElement | null) : null;

    const kb = scene.input.keyboard;
    const names = [
      'W', 'A', 'S', 'D',
      'F', 'G', 'H', 'R', 'T',
      'Z', 'X', 'C', 'V', 'Q', 'U', 'I', 'J', 'K', 'L', 'M',
      'UP', 'DOWN', 'LEFT', 'RIGHT',
      'ENTER', 'SPACE', 'TAB', 'ESC',
      'ONE', 'TWO', 'THREE', 'ZERO',
      'NUMPAD_ONE', 'NUMPAD_TWO', 'NUMPAD_THREE', 'NUMPAD_FOUR', 'NUMPAD_ZERO',
      'FORWARD_SLASH', 'PERIOD', 'COMMA', 'SHIFT'
    ];
    if (kb) {
      for (const n of names) {
        const code = Phaser.Input.Keyboard.KeyCodes[n as keyof typeof Phaser.Input.Keyboard.KeyCodes];
        if (code !== undefined) {
          // Pass enableCapture=false so Phaser never globally hijacks TAB/ENTER/SPACE inside DOM dialogs/header buttons
          this.keys[n] = kb.addKey(code, false, false);
        }
      }
    }

    // Scoped scroll-prevention ONLY when focus is outside interactive DOM controls & controls-dialog is closed
    if (typeof window !== 'undefined') {
      const onWindowKeyDown = (e: KeyboardEvent) => {
        if (!PREVENT_SCROLL_KEYS.has(e.key) && !PREVENT_SCROLL_KEYS.has(e.code)) return;
        if (this.controlsDialog?.open) return;
        const active = document.activeElement;
        if (active) {
          const tag = active.tagName;
          if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
            return;
          }
          if (active.closest('dialog')) return;
        }
        e.preventDefault();
      };
      window.addEventListener('keydown', onWindowKeyDown);
      scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
        window.removeEventListener('keydown', onWindowKeyDown);
      });
    }

    this.prev = [this.emptyPrev(), this.emptyPrev()];
  }

  private emptyPrev(): PrevButtons {
    return {
      left: false,
      right: false,
      attack: false,
      jump: false,
      special: false,
      swap: false,
      throwBtn: false,
      rb: false,
      start: false,
      lastLeftTapAt: -9999,
      lastRightTapAt: -9999,
      lastAttackAt: -9999,
      lastJumpAt: -9999,
      blitzDir: 0,
      blitzWindowUntilMs: -9999
    };
  }

  private down(name: string): boolean {
    return Boolean(this.keys[name]?.isDown);
  }

  private readGamepad(index: 0 | 1): GamepadScratch {
    const out = this.gpScratch;
    const pads = this.scene.input.gamepad?.gamepads;
    const pad = pads?.[index];
    if (!pad || !pad.connected) {
      out.left = false;
      out.right = false;
      out.up = false;
      out.down = false;
      out.attack = false;
      out.jump = false;
      out.special = false;
      out.swap = false;
      out.throwBtn = false;
      out.rb = false;
      out.start = false;
      return out;
    }
    const axisX = pad.axes[0]?.getValue() ?? 0;
    const axisY = pad.axes[1]?.getValue() ?? 0;
    const btn = (i: number) => Boolean(pad.buttons[i]?.pressed);
    const rb = btn(5);
    out.left = pad.left || btn(14) || axisX < -0.45;
    out.right = pad.right || btn(15) || axisX > 0.45;
    out.up = pad.up || btn(12) || axisY < -0.45;
    out.down = pad.down || btn(13) || axisY > 0.45;
    out.attack = btn(2) || btn(1); // X or B (SNES/GamePi/Xbox comfortable)
    out.jump = btn(0);              // A / South
    out.special = btn(3);           // Y / North
    out.swap = btn(4);              // LB shoulder always swaps
    out.throwBtn = rb;              // RB shoulder throws/grabs weapon
    out.rb = rb;
    out.start = btn(9);             // Start
    return out;
  }

  private clearLatch(playerIndex: 0 | 1): void {
    const l = this.hitstopLatch[playerIndex];
    l.justAttack = false;
    l.justJump = false;
    l.justSpecial = false;
    l.justSwap = false;
    l.justThrow = false;
    l.justStart = false;
    l.justBlitzLeft = false;
    l.justBlitzRight = false;
    l.chordReady = false;
    l.justRb = false;
  }

  private sampleInto(playerIndex: 0 | 1, twoPlayerMode: boolean, nowMs: number, out: PlayerInputState): void {
    if (this.controlsDialog?.open) {
      this.chordReady[playerIndex] = false;
      this.justRbPressed[playerIndex] = false;
      this.clearLatch(playerIndex);
      out.left = false;
      out.right = false;
      out.up = false;
      out.down = false;
      out.attack = false;
      out.justAttack = false;
      out.jump = false;
      out.justJump = false;
      out.special = false;
      out.justSpecial = false;
      out.swap = false;
      out.justSwap = false;
      out.throwBtn = false;
      out.justThrow = false;
      out.justStart = false;
      out.justBlitzLeft = false;
      out.justBlitzRight = false;
      out.moveX = 0;
      out.moveY = 0;
      return;
    }

    const gp = this.readGamepad(playerIndex);
    let left = gp.left;
    let right = gp.right;
    let up = gp.up;
    let down = gp.down;
    let attack = gp.attack;
    let jump = gp.jump;
    let special = gp.special;
    let swap = gp.swap;
    let throwBtn = gp.throwBtn;
    let start = gp.start;

    if (playerIndex === 0) {
      if (!twoPlayerMode) {
        left = left || this.down('LEFT') || this.down('A');
        right = right || this.down('RIGHT') || this.down('D');
        up = up || this.down('UP') || this.down('W');
        down = down || this.down('DOWN') || this.down('S');
        attack = attack || this.down('Z') || this.down('J') || this.down('F');
        jump = jump || this.down('X') || this.down('K') || this.down('G');
        special = special || this.down('C') || this.down('L') || this.down('H');
        swap = swap || this.down('Q') || this.down('U') || this.down('R') || this.down('TAB');
        throwBtn = throwBtn || this.down('V') || this.down('I') || this.down('T');
        start = start || this.down('ENTER') || this.down('SPACE');
      } else {
        left = left || this.down('A');
        right = right || this.down('D');
        up = up || this.down('W');
        down = down || this.down('S');
        attack = attack || this.down('F') || this.down('Z');
        jump = jump || this.down('G') || this.down('X');
        special = special || this.down('H') || this.down('C');
        swap = swap || this.down('R') || this.down('Q') || this.down('TAB');
        throwBtn = throwBtn || this.down('T') || this.down('V');
        start = start || this.down('ENTER');
      }
    } else if (twoPlayerMode) {
      left = left || this.down('LEFT');
      right = right || this.down('RIGHT');
      up = up || this.down('UP');
      down = down || this.down('DOWN');
      attack = attack || this.down('NUMPAD_ONE') || this.down('FORWARD_SLASH') || this.down('J');
      jump = jump || this.down('NUMPAD_TWO') || this.down('PERIOD') || this.down('K');
      special = special || this.down('NUMPAD_THREE') || this.down('COMMA') || this.down('L');
      swap = swap || this.down('NUMPAD_ZERO') || this.down('SHIFT') || this.down('U');
      throwBtn = throwBtn || this.down('NUMPAD_FOUR') || this.down('M') || this.down('I');
      start = start || this.down('NUMPAD_ZERO');
    }

    const p = this.prev[playerIndex];
    const justLeft = left && !p.left;
    const justRight = right && !p.right;
    const justAttack = attack && !p.attack;
    const justJump = jump && !p.jump;
    const justSpecial = special && !p.special;
    const justSwap = swap && !p.swap;
    const justThrow = throwBtn && !p.throwBtn;
    const justRb = gp.rb && !p.rb;
    const justStart = start && !p.start;

    let justBlitzLeft = false;
    let justBlitzRight = false;
    if (justLeft) {
      if (nowMs - p.lastLeftTapAt <= DOUBLE_TAP_MS) {
        justBlitzLeft = true;
        p.lastLeftTapAt = -9999;
        p.blitzDir = -1;
        p.blitzWindowUntilMs = nowMs + BLITZ_WINDOW_MS;
      } else {
        p.lastLeftTapAt = nowMs;
        if (p.blitzDir === 1) {
          p.blitzDir = 0;
          p.blitzWindowUntilMs = -9999;
        }
      }
    }
    if (justRight) {
      if (nowMs - p.lastRightTapAt <= DOUBLE_TAP_MS) {
        justBlitzRight = true;
        p.lastRightTapAt = -9999;
        p.blitzDir = 1;
        p.blitzWindowUntilMs = nowMs + BLITZ_WINDOW_MS;
      } else {
        p.lastRightTapAt = nowMs;
        if (p.blitzDir === -1) {
          p.blitzDir = 0;
          p.blitzWindowUntilMs = -9999;
        }
      }
    }

    // Expire blitz window if time elapsed
    if (p.blitzDir !== 0 && nowMs > p.blitzWindowUntilMs) {
      p.blitzDir = 0;
    }

    if (justAttack) p.lastAttackAt = nowMs;
    if (justJump) p.lastJumpAt = nowMs;

    // 60ms universal 4-button chord (Attack + Jump) for deliberate Weapon Throw on Pi handhelds
    const attackJumpChord =
      (justAttack && jump && nowMs - p.lastJumpAt <= CHORD_WINDOW_MS) ||
      (justJump && attack && nowMs - p.lastAttackAt <= CHORD_WINDOW_MS) ||
      (justAttack && justJump);
    this.chordReady[playerIndex] = attackJumpChord;
    this.justRbPressed[playerIndex] = justRb;

    out.left = left;
    out.right = right;
    out.up = up;
    out.down = down;
    out.attack = attack;
    out.justAttack = justAttack;
    out.jump = jump;
    out.justJump = justJump;
    out.special = special;
    out.justSpecial = justSpecial;
    out.swap = swap;
    out.justSwap = justSwap;
    out.throwBtn = throwBtn;
    out.justThrow = justThrow;
    out.justStart = justStart;
    out.justBlitzLeft = justBlitzLeft;
    out.justBlitzRight = justBlitzRight;
    out.moveX = (right ? 1 : 0) - (left ? 1 : 0);
    out.moveY = (down ? 1 : 0) - (up ? 1 : 0);

    p.left = left;
    p.right = right;
    p.attack = attack;
    p.jump = jump;
    p.special = special;
    p.swap = swap;
    p.throwBtn = throwBtn;
    p.rb = gp.rb;
    p.start = start;
  }

  /**
   * Keeps button edge detection, double-tap blitz timers, and 60ms chord timestamps alive
   * while combat hitstop freezes gameplay, latching action presses until hitstop finishes!
   */
  public pollDuringHitstop(playerIndex: 0 | 1, twoPlayerMode: boolean, nowMs: number): void {
    const out = this.pollScratch[playerIndex];
    this.sampleInto(playerIndex, twoPlayerMode, nowMs, out);
    const l = this.hitstopLatch[playerIndex];
    if (out.justAttack) l.justAttack = true;
    if (out.justJump) l.justJump = true;
    if (out.justSpecial) l.justSpecial = true;
    if (out.justSwap) l.justSwap = true;
    if (out.justThrow) l.justThrow = true;
    if (out.justStart) l.justStart = true;
    if (out.justBlitzLeft) l.justBlitzLeft = true;
    if (out.justBlitzRight) l.justBlitzRight = true;
    if (this.chordReady[playerIndex]) l.chordReady = true;
    if (this.justRbPressed[playerIndex]) l.justRb = true;
  }

  public poll(playerIndex: 0 | 1, twoPlayerMode: boolean, nowMs: number): PlayerInputState {
    const out = this.pollScratch[playerIndex];
    this.sampleInto(playerIndex, twoPlayerMode, nowMs, out);

    // Merge any action presses latched during preceding hitstop frames so zero taps are lost
    const l = this.hitstopLatch[playerIndex];
    if (l.justAttack) out.justAttack = true;
    if (l.justJump) out.justJump = true;
    if (l.justSpecial) out.justSpecial = true;
    if (l.justSwap) out.justSwap = true;
    if (l.justThrow) out.justThrow = true;
    if (l.justStart) out.justStart = true;
    if (l.justBlitzLeft) out.justBlitzLeft = true;
    if (l.justBlitzRight) out.justBlitzRight = true;
    if (l.chordReady) this.chordReady[playerIndex] = true;
    if (l.justRb) this.justRbPressed[playerIndex] = true;
    this.clearLatch(playerIndex);

    return out;
  }

  /** Returns active double-tap blitz direction (1 or -1) within the 220ms post-double-tap window, else 0. */
  public hasBlitzWindow(playerIndex: 0 | 1, nowMs: number): 1 | -1 | 0 {
    const p = this.prev[playerIndex];
    if (p.blitzDir !== 0 && nowMs <= p.blitzWindowUntilMs) {
      return p.blitzDir;
    }
    return 0;
  }

  /** Consumes the active double-tap blitz window once Blitz / Weapon Blitz fires. */
  public consumeBlitzWindow(playerIndex: 0 | 1): void {
    const p = this.prev[playerIndex];
    p.blitzDir = 0;
    p.blitzWindowUntilMs = -9999;
  }

  /** True on the tick a grounded player presses Attack + Jump within 60ms (4-button gamepad throw chord). */
  public isAttackJumpChord(playerIndex: 0 | 1): boolean {
    return this.chordReady[playerIndex];
  }

  /** Clears chord timestamps once consumed by Weapon Throw so jump/attack don't double-fire. */
  public consumeAttackJumpChord(playerIndex: 0 | 1): void {
    this.chordReady[playerIndex] = false;
    this.prev[playerIndex].lastAttackAt = -9999;
    this.prev[playerIndex].lastJumpAt = -9999;
  }

  /** True when gamepad RB was tapped this tick (allows fallback to Swap Hero when unarmed). */
  public isGamepadRbJustDown(playerIndex: 0 | 1): boolean {
    return this.justRbPressed[playerIndex];
  }

  public isEscJustDown(): boolean {
    const k = this.keys.ESC;
    return Boolean(k && Phaser.Input.Keyboard.JustDown(k));
  }
}
