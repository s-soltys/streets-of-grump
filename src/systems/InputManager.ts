import Phaser from 'phaser';
import type { PlayerInputState } from '../types/game';
import { COOP_MENU_KEYS, KEY_NAMES, PAD, SHARED_KEYS, SOLO_KEYS } from './Controls';
import { connectedPads, playerDevices, stickDirection } from './PlayerDevices';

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
  lastSpecialAt: number;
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
  justSuper: boolean;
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
  specialAttackChord: boolean;
  swapAttackChord: boolean;
  swapAttackChordFromSwap: boolean;
  justRb: boolean;
}

const DOUBLE_TAP_MS = 260;
const DODGE_DOUBLE_TAP_MS = 195;
const BLITZ_WINDOW_MS = 220;
const CHORD_WINDOW_MS = 60;
const PLAY_SCENES = new Set(['StageScene', 'HorizontalRaceScene', 'VerticalRaceScene']);
/** Swap, P2 hit and P2 pause. In the menus the browser keeps them: Tab reaches the buttons above the screen. */
const PLAY_KEYS = 'TAB,FORWARD_SLASH,BACKSPACE';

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
    justSuper: false,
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
    justSuper: false,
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
    specialAttackChord: false,
    swapAttackChord: false,
    swapAttackChordFromSwap: false,
    justRb: false
  };
}

export class InputManager {
  private keys: Record<string, Phaser.Input.Keyboard.Key> = {};
  private prev: [PrevButtons, PrevButtons];
  private chordReady: [boolean, boolean] = [false, false];
  private specialAttackChordReady: [boolean, boolean] = [false, false];
  private swapAttackChordReady: [boolean, boolean] = [false, false];
  private swapAttackChordFromSwap: [boolean, boolean] = [false, false];
  private justRbPressed: [boolean, boolean] = [false, false];

  private pauseAsked = false;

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
    const kb = scene.input.keyboard;
    if (kb) {
      // Phaser must see keydown before preventDefault. DOM controls are isolated by CabinetPause.
      kb.addCapture('UP,DOWN,LEFT,RIGHT,SPACE');
      for (const n of KEY_NAMES) {
        const code = Phaser.Input.Keyboard.KeyCodes[n as keyof typeof Phaser.Input.Keyboard.KeyCodes];
        if (code !== undefined) {
          // Pass enableCapture=false so Phaser never globally hijacks TAB/ENTER/SPACE inside DOM dialogs/header buttons
          this.keys[n] = kb.addKey(code, false, false);
        }
      }
    }

    this.prev = [this.emptyPrev(), this.emptyPrev()];
    playerDevices.suppressHeldButtons();
    const reset = () => {
      kb?.resetKeys();
      playerDevices.suppressHeldButtons();
      this.prev = [this.emptyPrev(), this.emptyPrev()];
      this.clearLatch(0);
      this.clearLatch(1);
    };
    scene.game.events.on('sog:reset-input', reset);
    scene.events.on(Phaser.Scenes.Events.RESUME, reset);
    if (PLAY_SCENES.has(scene.sys.settings.key)) this.holdPlayKeys(scene);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      scene.events.off(Phaser.Scenes.Events.RESUME, reset);
      scene.game.events.off('sog:reset-input', reset);
    });
  }

  private holdPlayKeys(scene: Phaser.Scene): void {
    const { events, input, game } = scene;
    const hold = () => input.keyboard?.addCapture(PLAY_KEYS);
    const release = () => input.keyboard?.removeCapture(PLAY_KEYS);
    // Leaving full screen takes Escape away from the game, so it arrives here instead.
    const pause = () => {
      if (scene.scene.isActive()) this.pauseAsked = true;
    };
    hold();
    events.on(Phaser.Scenes.Events.RESUME, hold);
    events.on(Phaser.Scenes.Events.PAUSE, release);
    game.events.on('sog:request-pause', pause);
    events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      release();
      events.off(Phaser.Scenes.Events.RESUME, hold);
      events.off(Phaser.Scenes.Events.PAUSE, release);
      game.events.off('sog:request-pause', pause);
    });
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
      lastSpecialAt: -9999,
      lastSwapAt: -9999,
      blitzDir: 0,
      blitzWindowUntilMs: -9999,
      sprintDir: 0
    };
  }

  private down(name: string): boolean {
    return Boolean(this.keys[name]?.isDown);
  }

  /** Allow leaving player select even before the first pad is claimed. */
  public selectBackPressed(): boolean {
    return this.isEscJustDown() || this.isPadBackDown();
  }

  public isPadBackDown(): boolean {
    const back = PAD.back[0];
    return connectedPads().some(pad =>
      pad?.connected && pad.buttons[back]?.pressed && !playerDevices.heldButtons(pad)?.has(back)
    );
  }

  /** Reserve a keyboard side before assigning any simultaneous pad joins. */
  public joinPlayers(): void {
    for (const slot of [0, 1] as const) {
      const keys = SHARED_KEYS[slot];
      if (Object.values(keys).some(names => names.some(key => this.down(key)))) {
        playerDevices.claimKeys(slot);
      }
    }
    playerDevices.join(connectedPads());
  }

  private readGamepad(index: 0 | 1, perPlayer: boolean): GamepadScratch {
    const out = this.gpScratch;
    out.left = out.right = out.up = out.down = false;
    out.attack = out.jump = out.special = out.swap = out.throwBtn = false;
    out.dodge = out.assist = out.rb = out.start = false;

    for (const pad of connectedPads()) {
      if (!pad?.connected) continue;
      if (playerDevices.coop) {
        const owner = playerDevices.owner(pad);
        if (owner === undefined || (perPlayer && owner !== index)) continue;
      } else if (index !== 0) continue;

      const held = playerDevices.heldButtons(pad);
      const btn = (i: number) => Boolean(pad.buttons[i]?.pressed && !held?.has(i));
      const stick = stickDirection(pad);
      out.left ||= btn(14) || stick.x < 0;
      out.right ||= btn(15) || stick.x > 0;
      out.up ||= btn(12) || stick.y < 0;
      out.down ||= btn(13) || stick.y > 0;
      out.attack ||= btn(PAD.attack[0]) || btn(1);
      out.jump ||= btn(PAD.jump[0]);
      out.special ||= btn(PAD.special[0]);
      out.swap ||= btn(PAD.swap[0]);
      out.throwBtn ||= btn(PAD.throw[0]);
      out.rb = out.throwBtn;
      out.dodge ||= btn(PAD.dodge[0]);
      out.assist ||= btn(PAD.assist[0]);
      out.start ||= btn(PAD.pause[0]);
    }
    return out;
  }

  private clearLatch(playerIndex: 0 | 1): void {
    const l = this.hitstopLatch[playerIndex];
    l.justAttack = false;
    l.justJump = false;
    l.justSpecial = false;
    l.justSuper = false;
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
    l.specialAttackChord = false;
    l.swapAttackChord = false;
    l.swapAttackChordFromSwap = false;
    l.justRb = false;
  }

  private sampleInto(playerIndex: 0 | 1, twoPlayerMode: boolean, nowMs: number, out: PlayerInputState): void {
    const gp = this.readGamepad(playerIndex, twoPlayerMode);
    const keys = twoPlayerMode ? SHARED_KEYS[playerIndex] : playerDevices.coop ? COOP_MENU_KEYS : SOLO_KEYS;
    const keyboard = twoPlayerMode ? !playerDevices.pad(playerIndex) : playerIndex === 0;
    const held = (names: readonly string[]) => {
      if (keyboard) {
        for (const name of names) if (this.down(name)) return true;
      }
      return false;
    };
    const left = gp.left || held(keys.left);
    const right = gp.right || held(keys.right);
    const up = gp.up || held(keys.up);
    const down = gp.down || held(keys.down);
    const attack = gp.attack || held(keys.attack);
    const jump = gp.jump || held(keys.jump);
    const special = gp.special || held(keys.special);
    const swap = gp.swap || held(keys.swap);
    const throwBtn = gp.throwBtn || held(keys.throw);
    const dodge = gp.dodge || held(keys.dodge);
    const assist = gp.assist || held(keys.assist);
    const start = gp.start || held(keys.pause);
    const esc = this.down('ESC');

    const moveX = (right ? 1 : 0) - (left ? 1 : 0);
    const moveY = (down ? 1 : 0) - (up ? 1 : 0);

    const p = this.prev[playerIndex];
    const justLeft = left && !p.left;
    const justRight = right && !p.right;
    const justUp = up && !p.up;
    const justDown = down && !p.down;
    let justAttack = attack && !p.attack;
    const justJump = jump && !p.jump;
    let justSpecial = special && !p.special;
    let justSuper = false;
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
    if (justSpecial) p.lastSpecialAt = nowMs;
    if (justSwap) p.lastSwapAt = nowMs;

    // 60ms universal Special + Attack chord -> Super Special (3 pips)
    const specialAttackChord =
      (justSpecial && justAttack) ||
      (justSpecial && attack && nowMs - p.lastAttackAt <= CHORD_WINDOW_MS) ||
      (justAttack && special && nowMs - p.lastSpecialAt <= CHORD_WINDOW_MS);
    this.specialAttackChordReady[playerIndex] = specialAttackChord;
    if (specialAttackChord) {
      justSuper = true;
      justSpecial = false;
      justAttack = false;
    }

    // 60ms universal 4-button chord (Attack + Jump): Weapon Throw when armed, Unarmed Back-Attack when unarmed!
    const attackJumpChord =
      !specialAttackChord &&
      ((justAttack && jump && nowMs - p.lastJumpAt <= CHORD_WINDOW_MS) ||
        (justJump && attack && nowMs - p.lastAttackAt <= CHORD_WINDOW_MS) ||
        (justAttack && justJump));
    this.chordReady[playerIndex] = attackJumpChord;

    // 60ms Swap + Attack chord (LB + Attack on 4-button handhelds / keyboards) -> Tag Assist Strike
    // Track whether justSwap was pressed so FighterController cleanly falls back to Hero Swap if Assist is on cooldown!
    const swapAttackChord =
      !specialAttackChord &&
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
    out.justSuper = justSuper;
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
    if (out.justSuper) l.justSuper = true;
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
    if (this.specialAttackChordReady[playerIndex]) l.specialAttackChord = true;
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
    if (l.justSuper) {
      out.justSuper = true;
      out.justSpecial = false;
      out.justAttack = false;
    }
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
    if (l.specialAttackChord) this.specialAttackChordReady[playerIndex] = true;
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

  /** True on the tick a player triggers the 60ms Special + Attack chord (Super Special). */
  public isSpecialAttackChord(playerIndex: 0 | 1): boolean {
    return this.specialAttackChordReady[playerIndex];
  }

  public consumeSpecialAttackChord(playerIndex: 0 | 1): void {
    this.specialAttackChordReady[playerIndex] = false;
    this.prev[playerIndex].lastSpecialAt = -9999;
    this.prev[playerIndex].lastAttackAt = -9999;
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

  public pauseHeld(): boolean {
    return this.prev.some(buttons => buttons.start || buttons.esc);
  }

  public isEscJustDown(): boolean {
    if (this.pauseAsked) {
      this.pauseAsked = false;
      return true;
    }
    const k = this.keys.ESC;
    return Boolean(k && Phaser.Input.Keyboard.JustDown(k));
  }
}
