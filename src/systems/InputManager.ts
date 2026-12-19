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
}

const DOUBLE_TAP_MS = 250;
const CHORD_WINDOW_MS = 60;

export class InputManager {
  private scene: Phaser.Scene;
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private prev: [PrevButtons, PrevButtons];
  private chordReady: [boolean, boolean] = [false, false];
  private justRbPressed: [boolean, boolean] = [false, false];

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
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
          // Do not preventDefault on ESC so native <dialog> Escape dismissal always works
          const enableCapture = n !== 'ESC';
          this.keys[n] = kb.addKey(code, enableCapture, false);
        }
      }
      // Prevent browser scrolling / focus jump on arcade movement keys only when game is active
      kb.addCapture([
        Phaser.Input.Keyboard.KeyCodes.UP,
        Phaser.Input.Keyboard.KeyCodes.DOWN,
        Phaser.Input.Keyboard.KeyCodes.LEFT,
        Phaser.Input.Keyboard.KeyCodes.RIGHT,
        Phaser.Input.Keyboard.KeyCodes.SPACE,
        Phaser.Input.Keyboard.KeyCodes.TAB
      ]);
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
      lastJumpAt: -9999
    };
  }

  private down(name: string): boolean {
    return Boolean(this.keys[name]?.isDown);
  }

  private readGamepad(index: 0 | 1): {
    left: boolean; right: boolean; up: boolean; down: boolean;
    attack: boolean; jump: boolean; special: boolean; swap: boolean; throwBtn: boolean; rb: boolean; start: boolean;
  } {
    const pads = this.scene.input.gamepad?.gamepads;
    const pad = pads?.[index];
    if (!pad || !pad.connected) {
      return {
        left: false, right: false, up: false, down: false,
        attack: false, jump: false, special: false, swap: false, throwBtn: false, rb: false, start: false
      };
    }
    const axisX = pad.axes[0]?.getValue() ?? 0;
    const axisY = pad.axes[1]?.getValue() ?? 0;
    const btn = (i: number) => Boolean(pad.buttons[i]?.pressed);
    const rb = btn(5);
    return {
      left: pad.left || btn(14) || axisX < -0.45,
      right: pad.right || btn(15) || axisX > 0.45,
      up: pad.up || btn(12) || axisY < -0.45,
      down: pad.down || btn(13) || axisY > 0.45,
      attack: btn(2) || btn(1), // X or B (SNES/GamePi/Xbox comfortable)
      jump: btn(0),             // A / South
      special: btn(3),          // Y / North
      swap: btn(4),             // LB shoulder always swaps
      throwBtn: rb,             // RB shoulder throws/grabs weapon (StageScene falls back to swap if unarmed)
      rb,
      start: btn(9)             // Start
    };
  }

  public poll(playerIndex: 0 | 1, twoPlayerMode: boolean, nowMs: number): PlayerInputState {
    const dlg = document.getElementById('controls-dialog') as HTMLDialogElement | null;
    if (dlg?.open) {
      this.chordReady[playerIndex] = false;
      this.justRbPressed[playerIndex] = false;
      return {
        left: false, right: false, up: false, down: false,
        attack: false, justAttack: false, jump: false, justJump: false,
        special: false, justSpecial: false, swap: false, justSwap: false,
        throwBtn: false, justThrow: false,
        justStart: false, justBlitzLeft: false, justBlitzRight: false,
        moveX: 0, moveY: 0
      };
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

    let justBlitzLeft = false;
    let justBlitzRight = false;
    if (justLeft) {
      if (nowMs - p.lastLeftTapAt <= DOUBLE_TAP_MS) {
        justBlitzLeft = true;
        p.lastLeftTapAt = -9999;
      } else {
        p.lastLeftTapAt = nowMs;
      }
    }
    if (justRight) {
      if (nowMs - p.lastRightTapAt <= DOUBLE_TAP_MS) {
        justBlitzRight = true;
        p.lastRightTapAt = -9999;
      } else {
        p.lastRightTapAt = nowMs;
      }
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

    const state: PlayerInputState = {
      left,
      right,
      up,
      down,
      attack,
      justAttack,
      jump,
      justJump,
      special,
      justSpecial,
      swap,
      justSwap,
      throwBtn,
      justThrow,
      justStart: start && !p.start,
      justBlitzLeft,
      justBlitzRight,
      moveX: (right ? 1 : 0) - (left ? 1 : 0),
      moveY: (down ? 1 : 0) - (up ? 1 : 0)
    };

    p.left = left;
    p.right = right;
    p.attack = attack;
    p.jump = jump;
    p.special = special;
    p.swap = swap;
    p.throwBtn = throwBtn;
    p.rb = gp.rb;
    p.start = start;

    return state;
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
