import Phaser from 'phaser';
import type { PlayerInputState } from '../types/game';
import { featureFlags } from './FeatureFlags';

interface PrevButtons {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  attack: boolean;
  jump: boolean;
  special: boolean;
  swap: boolean;
  throwBtn: boolean;
  dodge: boolean;
  assist: boolean;
  rb: boolean;
  start: boolean;
  esc: boolean;
  lastLeftTapAt: number;
  lastRightTapAt: number;
  lastUpTapAt: number;
  lastDownTapAt: number;
  lastAttackAt: number;
  lastJumpAt: number;
  lastSwapAt: number;
  blitzDir: 1 | -1 | 0;
  blitzWindowUntilMs: number;
  sprintDir: 1 | -1 | 0;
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
  dodge: boolean;
  assist: boolean;
  rb: boolean;
  start: boolean;
}

interface HitstopLatch {
  justAttack: boolean;
  justJump: boolean;
  justSpecial: boolean;
  justSwap: boolean;
  justThrow: boolean;
  justDodge: boolean;
  justDodgeButton: boolean;
  dodgeDirX: number;
  dodgeDirY: number;
  justAssist: boolean;
  justStart: boolean;
  justPause: boolean;
  justBlitzLeft: boolean;
  justBlitzRight: boolean;
  chordReady: boolean;
  swapAttackChord: boolean;
  swapAttackChordFromSwap: boolean;
  justRb: boolean;
}

const DOUBLE_TAP_MS = 260;
const DODGE_DOUBLE_TAP_MS = 195;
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
    dodge: false,
    justDodge: false,
    justDodgeButton: false,
    dodgeDirX: 0,
    dodgeDirY: 0,
    sprinting: false,
    sprintDir: 0,
    assist: false,
    justAssist: false,
    justStart: false,
    justPause: false,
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
    justDodge: false,
    justDodgeButton: false,
    dodgeDirX: 0,
    dodgeDirY: 0,
    justAssist: false,
    justStart: false,
    justPause: false,
    justBlitzLeft: false,
    justBlitzRight: false,
    chordReady: false,
    swapAttackChord: false,
    swapAttackChordFromSwap: false,
    justRb: false
  };
}

export class InputManager {
  private scene: Phaser.Scene;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private prev: [PrevButtons, PrevButtons];
  private chordReady: [boolean, boolean] = [false, false];
  private swapAttackChordReady: [boolean, boolean] = [false, false];
  private swapAttackChordFromSwap: [boolean, boolean] = [false, false];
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
    dodge: false,
    assist: false,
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
      'W', 'A', 'S', 'D', 'E', 'B', 'N', 'O',
      'F', 'G', 'H', 'R', 'T',
      'Z', 'X', 'C', 'V', 'Q', 'U', 'I', 'J', 'K', 'L', 'M',
      'UP', 'DOWN', 'LEFT', 'RIGHT',
      'ENTER', 'SPACE', 'TAB', 'ESC', 'BACKSPACE',
      'ONE', 'TWO', 'THREE', 'ZERO',
      'NUMPAD_ONE', 'NUMPAD_TWO', 'NUMPAD_THREE', 'NUMPAD_FOUR', 'NUMPAD_FIVE', 'NUMPAD_SIX', 'NUMPAD_ZERO',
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
      up: false,
      down: false,
      attack: false,
      jump: false,
      special: false,
      swap: false,
      throwBtn: false,
      dodge: false,
      assist: false,
      rb: false,
      start: false,
      esc: false,
      lastLeftTapAt: -9999,
      lastRightTapAt: -9999,
      lastUpTapAt: -9999,
      lastDownTapAt: -9999,
      lastAttackAt: -9999,
      lastJumpAt: -9999,
      lastSwapAt: -9999,
      blitzDir: 0,
      blitzWindowUntilMs: -9999,
      sprintDir: 0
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
      out.dodge = false;
      out.assist = false;
      out.rb = false;
      out.start = false;
      return out;
    }
    const axisX = pad.axes[0]?.getValue() ?? 0;
    const axisY = pad.axes[1]?.getValue() ?? 0;
    const btn = (i: number) => Boolean(pad.buttons[i]?.pressed);
    const rb = btn(5);
    const lt = btn(6);
    const rt = btn(7);
    const assistEnabled = featureFlags.isEnabled('teamAssist');

    out.left = pad.left || btn(14) || axisX < -0.45;
    out.right = pad.right || btn(15) || axisX > 0.45;
    out.up = pad.up || btn(12) || axisY < -0.45;
    out.down = pad.down || btn(13) || axisY > 0.45;
    out.attack = btn(2) || btn(1); // X or B (SNES/GamePi/Xbox comfortable)
    out.jump = btn(0);              // A / South
    out.special = btn(3);           // Y / North
    out.swap = btn(4);              // LB shoulder always swaps
    out.throwBtn = rb;              // RB shoulder throws/grabs weapon
    out.dodge = rt || (!assistEnabled && lt); // RT = Dodge Roll (LT falls back to Dodge if Team Assist is OFF)
    out.assist = assistEnabled && lt;         // LT = Tag Assist Strike (LB+Attack chord also works on 4-button pads)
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
    l.justDodge = false;
    l.justDodgeButton = false;
    l.dodgeDirX = 0;
    l.dodgeDirY = 0;
    l.justAssist = false;
    l.justStart = false;
    l.justPause = false;
    l.justBlitzLeft = false;
    l.justBlitzRight = false;
    l.chordReady = false;
    l.swapAttackChord = false;
    l.swapAttackChordFromSwap = false;
    l.justRb = false;
  }

  private sampleInto(playerIndex: 0 | 1, twoPlayerMode: boolean, nowMs: number, out: PlayerInputState): void {
    if (this.controlsDialog?.open) {
      this.chordReady[playerIndex] = false;
      this.swapAttackChordReady[playerIndex] = false;
      this.swapAttackChordFromSwap[playerIndex] = false;
      this.justRbPressed[playerIndex] = false;
      this.prev[playerIndex].sprintDir = 0;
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
      out.dodge = false;
      out.justDodge = false;
      out.justDodgeButton = false;
      out.dodgeDirX = 0;
      out.dodgeDirY = 0;
      out.sprinting = false;
      out.sprintDir = 0;
      out.assist = false;
      out.justAssist = false;
      out.justStart = false;
      out.justPause = false;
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
    let dodge = gp.dodge;
    let assist = gp.assist;
    let start = gp.start;
    const esc = this.down('ESC');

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
        dodge = dodge || this.down('SHIFT') || this.down('B');
        assist = assist || this.down('E');
        start = start || this.down('ENTER') || this.down('SPACE');
      } else {
        // 2P Co-op P1: keeps SHIFT free for P2 Swap!
        left = left || this.down('A');
        right = right || this.down('D');
        up = up || this.down('W');
        down = down || this.down('S');
        attack = attack || this.down('F') || this.down('Z');
        jump = jump || this.down('G') || this.down('X');
        special = special || this.down('H') || this.down('C');
        swap = swap || this.down('R') || this.down('Q') || this.down('TAB');
        throwBtn = throwBtn || this.down('T') || this.down('V');
        dodge = dodge || this.down('B');
        assist = assist || this.down('E');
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
      dodge = dodge || this.down('N') || this.down('NUMPAD_SIX');
      assist = assist || this.down('O') || this.down('NUMPAD_FIVE');
      // Keep NUMPAD_ZERO strictly as P2 Swap; bind P2 Start to Gamepad btn(9) or BACKSPACE!
      start = start || this.down('BACKSPACE');
    }

    const moveX = (right ? 1 : 0) - (left ? 1 : 0);
    const moveY = (down ? 1 : 0) - (up ? 1 : 0);

    const p = this.prev[playerIndex];
    const justLeft = left && !p.left;
    const justRight = right && !p.right;
    const justUp = up && !p.up;
    const justDown = down && !p.down;
    const justAttack = attack && !p.attack;
    const justJump = jump && !p.jump;
    const justSpecial = special && !p.special;
    let justSwap = swap && !p.swap;
    const justThrow = throwBtn && !p.throwBtn;
    const justDodgeBtn = dodge && !p.dodge;
    let justAssist = assist && !p.assist;
    const justRb = gp.rb && !p.rb;
    const justStart = start && !p.start;
    const justEsc = esc && !p.esc;
    const justPause = justEsc || justStart;

    // Double-tap Left/Right: opens classic 220ms Blitz window AND engages True Sprint Run while held!
    let justBlitzLeft = false;
    let justBlitzRight = false;
    if (justLeft) {
      p.lastRightTapAt = -9999;
      if (nowMs - p.lastLeftTapAt <= DOUBLE_TAP_MS) {
        justBlitzLeft = true;
        p.lastLeftTapAt = -9999;
        p.blitzDir = -1;
        p.blitzWindowUntilMs = nowMs + BLITZ_WINDOW_MS;
        p.sprintDir = -1;
      } else {
        p.lastLeftTapAt = nowMs;
        if (p.blitzDir === 1) {
          p.blitzDir = 0;
          p.blitzWindowUntilMs = -9999;
        }
        if (p.sprintDir === 1) {
          p.sprintDir = 0;
        }
      }
    }
    if (justRight) {
      p.lastLeftTapAt = -9999;
      if (nowMs - p.lastRightTapAt <= DOUBLE_TAP_MS) {
        justBlitzRight = true;
        p.lastRightTapAt = -9999;
        p.blitzDir = 1;
        p.blitzWindowUntilMs = nowMs + BLITZ_WINDOW_MS;
        p.sprintDir = 1;
      } else {
        p.lastRightTapAt = nowMs;
        if (p.blitzDir === -1) {
          p.blitzDir = 0;
          p.blitzWindowUntilMs = -9999;
        }
        if (p.sprintDir === -1) {
          p.sprintDir = 0;
        }
      }
    }

    // Sustain Sprint only while matching horizontal direction stays held without opposing direction
    if (p.sprintDir === -1 && (!left || right)) {
      p.sprintDir = 0;
    } else if (p.sprintDir === 1 && (!right || left)) {
      p.sprintDir = 0;
    }

    // Expire blitz window if time elapsed
    if (p.blitzDir !== 0 && nowMs > p.blitzWindowUntilMs) {
      p.blitzDir = 0;
    }

    // Double-tap Up/Down (tight 195ms window + opposite-tap clearing): Z-lane Tactical Dodge / Evade Roll
    let justDodgeUp = false;
    let justDodgeDown = false;
    if (justUp) {
      p.lastDownTapAt = -9999;
      if (nowMs - p.lastUpTapAt <= DODGE_DOUBLE_TAP_MS) {
        justDodgeUp = true;
        p.lastUpTapAt = -9999;
      } else {
        p.lastUpTapAt = nowMs;
      }
    }
    if (justDown) {
      p.lastUpTapAt = -9999;
      if (nowMs - p.lastDownTapAt <= DODGE_DOUBLE_TAP_MS) {
        justDodgeDown = true;
        p.lastDownTapAt = -9999;
      } else {
        p.lastDownTapAt = nowMs;
      }
    }

    let justDodge = false;
    let dodgeDirX = 0;
    let dodgeDirY = 0;
    if (justDodgeBtn) {
      justDodge = true;
      dodgeDirX = moveX;
      dodgeDirY = moveY;
    } else if (justDodgeUp) {
      justDodge = true;
      dodgeDirX = moveX * 0.45;
      dodgeDirY = -1;
    } else if (justDodgeDown) {
      justDodge = true;
      dodgeDirX = moveX * 0.45;
      dodgeDirY = 1;
    }

    if (justAttack) p.lastAttackAt = nowMs;
    if (justJump) p.lastJumpAt = nowMs;
    if (justSwap) p.lastSwapAt = nowMs;

    // 60ms universal 4-button chord (Attack + Jump): Weapon Throw when armed, Unarmed Back-Attack when unarmed!
    const attackJumpChord =
      (justAttack && jump && nowMs - p.lastJumpAt <= CHORD_WINDOW_MS) ||
      (justJump && attack && nowMs - p.lastAttackAt <= CHORD_WINDOW_MS) ||
      (justAttack && justJump);
    this.chordReady[playerIndex] = attackJumpChord;

    // 60ms Swap + Attack chord (LB + Attack on 4-button handhelds / keyboards) -> Tag Assist Strike
    // Track whether justSwap was pressed so FighterController cleanly falls back to Hero Swap if Assist is on cooldown!
    const swapAttackChord =
      featureFlags.isEnabled('teamAssist') &&
      ((justSwap && justAttack) ||
        (justSwap && attack && nowMs - p.lastAttackAt <= CHORD_WINDOW_MS) ||
        (justAttack && swap && nowMs - p.lastSwapAt <= CHORD_WINDOW_MS));
    this.swapAttackChordReady[playerIndex] = swapAttackChord;
    this.swapAttackChordFromSwap[playerIndex] = swapAttackChord && justSwap;
    if (swapAttackChord) {
      justAssist = true;
      justSwap = false;
    }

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
    out.dodge = dodge;
    out.justDodge = justDodge;
    out.justDodgeButton = justDodgeBtn;
    out.dodgeDirX = dodgeDirX;
    out.dodgeDirY = dodgeDirY;
    out.sprinting = p.sprintDir !== 0;
    out.sprintDir = p.sprintDir;
    out.assist = assist;
    out.justAssist = justAssist;
    out.justStart = justStart;
    out.justPause = justPause;
    out.justBlitzLeft = justBlitzLeft;
    out.justBlitzRight = justBlitzRight;
    out.moveX = moveX;
    out.moveY = moveY;

    p.left = left;
    p.right = right;
    p.up = up;
    p.down = down;
    p.attack = attack;
    p.jump = jump;
    p.special = special;
    p.swap = swap;
    p.throwBtn = throwBtn;
    p.dodge = dodge;
    p.assist = assist;
    p.rb = gp.rb;
    p.start = start;
    p.esc = esc;
  }

  /**
   * Keeps button edge detection, double-tap blitz/dodge/sprint timers, and 60ms chord timestamps alive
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
    if (out.justDodge) {
      l.justDodge = true;
      l.dodgeDirX = out.dodgeDirX ?? 0;
      l.dodgeDirY = out.dodgeDirY ?? 0;
    }
    if (out.justDodgeButton) l.justDodgeButton = true;
    if (out.justAssist) l.justAssist = true;
    if (out.justStart) l.justStart = true;
    if (out.justPause) l.justPause = true;
    if (out.justBlitzLeft) l.justBlitzLeft = true;
    if (out.justBlitzRight) l.justBlitzRight = true;
    if (this.chordReady[playerIndex]) l.chordReady = true;
    if (this.swapAttackChordReady[playerIndex]) l.swapAttackChord = true;
    if (this.swapAttackChordFromSwap[playerIndex]) l.swapAttackChordFromSwap = true;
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
    if (l.justDodge && !out.justDodge) {
      out.justDodge = true;
      out.dodgeDirX = l.dodgeDirX;
      out.dodgeDirY = l.dodgeDirY;
    }
    if (l.justDodgeButton) out.justDodgeButton = true;
    if (l.justAssist) out.justAssist = true;
    if (l.justStart) out.justStart = true;
    if (l.justPause) out.justPause = true;
    if (l.justBlitzLeft) out.justBlitzLeft = true;
    if (l.justBlitzRight) out.justBlitzRight = true;
    if (l.chordReady) this.chordReady[playerIndex] = true;
    if (l.swapAttackChord) {
      this.swapAttackChordReady[playerIndex] = true;
      if (l.swapAttackChordFromSwap) this.swapAttackChordFromSwap[playerIndex] = true;
      out.justAssist = true;
      out.justSwap = false;
    }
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

  /** Clears active Sprint hold when committing to Blitz, Dodge, or taking damage. */
  public consumeSprint(playerIndex: 0 | 1): void {
    this.prev[playerIndex].sprintDir = 0;
  }

  /** True on the tick a grounded player presses Attack + Jump within 60ms (Throw when armed, Back-Attack when unarmed). */
  public isAttackJumpChord(playerIndex: 0 | 1): boolean {
    return this.chordReady[playerIndex];
  }

  /** Clears chord timestamps once consumed by Weapon Throw / Unarmed Back-Attack so jump/attack don't double-fire. */
  public consumeAttackJumpChord(playerIndex: 0 | 1): void {
    this.chordReady[playerIndex] = false;
    this.prev[playerIndex].lastAttackAt = -9999;
    this.prev[playerIndex].lastJumpAt = -9999;
  }

  /** True when Swap + Attack chord fired this tick (LB + Attack Assist on 4-button gamepads). */
  public isSwapAttackChord(playerIndex: 0 | 1): boolean {
    return this.swapAttackChordReady[playerIndex];
  }

  /** True when the Swap button itself was freshly pressed in the Swap+Attack chord (allows Hero Swap fallback). */
  public wasSwapPressedInChord(playerIndex: 0 | 1): boolean {
    return this.swapAttackChordFromSwap[playerIndex];
  }

  public consumeSwapAttackChord(playerIndex: 0 | 1): void {
    this.swapAttackChordReady[playerIndex] = false;
    this.swapAttackChordFromSwap[playerIndex] = false;
    this.prev[playerIndex].lastSwapAt = -9999;
    this.prev[playerIndex].lastAttackAt = -9999;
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
