import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL, GAME_HEIGHT, GAME_WIDTH, STAGE_DEPTHS } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import type {
  FighterId,
  HudEnemySnapshot,
  HudRaceSnapshot,
  HudSnapshot,
  PlayerInputState,
  StageDef
} from '../types/game';
import { formatPromptGlyph } from './GamepadToast';
import { progressStore, type ArcadeGrade } from './ProgressStore';
import { RACE_PHYSICS_CONFIG } from './RaceWeaponPatterns';
import { sessionStore } from './SessionStore';
import { settingsStore } from './SettingsStore';

/**
 * Shared Zero-Allocation Racing & Vertical-Shmup Helpers.
 *
 * Consumed by both `HorizontalRaceScene` (W2-R) and `VerticalRaceScene` (W3-R):
 * - 1P/2P live driver swap (600ms CD), 5 HP/s bench gray-health regen, auto-tag-in on KO,
 *   life/1UP tracking, and independent 2P Co-op continue rejoin (justStart || justAttack).
 * - Fair alternating living-player target picker so bosses & drones target both P1 and P2.
 * - Shared Continue / GameOver overlay controller + arcade score recording.
 * - Zero-allocation reusable HudSnapshot + HudRaceSnapshot + combo rank builder.
 */

const VALID_HERO_IDS = new Set<string>(['danny', 'brian', 'arin']);

export interface RaceComboRank {
  readonly label: string;
  readonly tier: number;
}

const RANK_0: RaceComboRank = { label: '', tier: 0 };
const RANK_1: RaceComboRank = { label: 'GOOD!', tier: 1 };
const RANK_2: RaceComboRank = { label: 'GREAT!', tier: 2 };
const RANK_3: RaceComboRank = { label: 'ROCKIN!', tier: 3 };
const RANK_4: RaceComboRank = { label: 'OUTRAGEOUS!', tier: 4 };
const RANK_5: RaceComboRank = { label: 'GRUMP GOD!', tier: 5 };

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function parseValidHero(raw: unknown): FighterId | null {
  return typeof raw === 'string' && VALID_HERO_IDS.has(raw) ? (raw as FighterId) : null;
}

export function compactInPlace<T>(arr: T[], keep: (item: T) => boolean): void {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    if (keep(arr[i])) arr[w++] = arr[i];
  }
  arr.length = w;
}

export function isNotDead(item: { dead: boolean }): boolean {
  return !item.dead;
}

export function isNotDone(item: { done: boolean }): boolean {
  return !item.done;
}

export function isSparkAlive(item: { lifeMs: number }): boolean {
  return item.lifeMs > 0;
}

/**
 * Returns a pre-allocated combo rank object (zero heap allocation per call).
 */
export function getRaceComboRank(count: number): RaceComboRank {
  if (count >= 18) return RANK_5;
  if (count >= 12) return RANK_4;
  if (count >= 8) return RANK_3;
  if (count >= 5) return RANK_2;
  if (count >= 3) return RANK_1;
  return RANK_0;
}

export interface RacePlayerCommon {
  playerIndex: 0 | 1;
  fighterId: FighterId;
  x: number;
  y: number;
  z: number;
  turboCharge: number;
  turboActiveMs: number;
  turboInvulnMs: number;
  invulnMs: number;
  swapCooldownMs: number;
  hurtMoodMs: number;
  downWaiting: boolean;
}

export type RaceDamageOutcome = 'damaged' | 'auto_tag' | 'next_life' | 'player_down' | 'all_down';

/**
 * Passive bench gray-health regen (~5 HP/s) for inactive team members.
 */
export function tickBenchGrayHealthRegen(
  playerIndex: 0 | 1,
  activeFighterId: FighterId,
  dtSec: number,
  ratePerSec = 5
): void {
  const pState = sessionStore.state.players[playerIndex];
  for (let i = 0; i < pState.team.length; i++) {
    const m = pState.team[i];
    if (m.id !== activeFighterId && !m.ko && m.pendingRegen > 0 && m.hp < m.maxHp) {
      const gain = Math.min(m.pendingRegen, ratePerSec * dtSec, m.maxHp - m.hp);
      m.hp += gain;
      m.pendingRegen = Math.max(0, m.pendingRegen - gain);
    }
  }
}

/**
 * Attempts a 600ms-cooldown live driver swap to the next living team member (zero allocations).
 * Returns the newly active FighterId if swapped, or null otherwise.
 */
export function tryDriverSwap(player: RacePlayerCommon): FighterId | null {
  if (player.swapCooldownMs > 0) return null;
  const pState = sessionStore.state.players[player.playerIndex];
  const team = pState.team;
  let curIdx = -1;
  for (let i = 0; i < team.length; i++) {
    if (team[i].id === player.fighterId) {
      curIdx = i;
      break;
    }
  }
  const start = curIdx >= 0 ? curIdx : 0;
  for (let step = 1; step < team.length; step++) {
    const candidate = team[(start + step) % team.length];
    if (!candidate.ko && candidate.hp > 0 && candidate.id !== player.fighterId) {
      player.fighterId = candidate.id;
      pState.activeFighter = candidate.id;
      player.swapCooldownMs = RACE_PHYSICS_CONFIG.swapCooldownMs;
      return candidate.id;
    }
  }
  return null;
}

/**
 * 2P Co-op independent continue rejoin: when a player is downed while their partner keeps
 * fighting, pressing Start or Attack spends a continue and immediately re-enters play!
 */
export function tryIndependentCoopRejoin(
  player: RacePlayerCommon,
  inp: PlayerInputState
): boolean {
  if (!player.downWaiting) return false;
  if (!inp.justStart && !inp.justAttack) return false;
  sessionStore.continuePlayer(player.playerIndex);
  player.downWaiting = false;
  player.fighterId = sessionStore.state.players[player.playerIndex].activeFighter;
  player.invulnMs = RACE_PHYSICS_CONFIG.respawnInvulnMs;
  player.turboCharge = 1.0;
  player.turboActiveMs = 0;
  player.turboInvulnMs = 0;
  player.hurtMoodMs = 0;
  return true;
}

/**
 * Applies damage to the active driver, handles gray-health pending regen, auto-tag-in on KO,
 * extra-life respawn, or downed / all-down detection (zero heap allocations).
 */
export function applyRacePlayerDamage(
  player: RacePlayerCommon,
  dmg: number,
  allPlayers: readonly RacePlayerCommon[]
): RaceDamageOutcome {
  const pState = sessionStore.state.players[player.playerIndex];
  const member = sessionStore.getMember(player.playerIndex, player.fighterId);

  member.hp = Math.max(0, member.hp - dmg);
  member.pendingRegen = Math.min(member.maxHp - member.hp, member.pendingRegen + Math.round(dmg * 0.45));
  player.invulnMs = RACE_PHYSICS_CONFIG.hitInvulnMs;
  player.hurtMoodMs = 550;

  if (member.hp > 0) return 'damaged';

  member.hp = 0;
  member.ko = true;
  member.pendingRegen = 0;

  // Auto-tag-in next living partner on team
  for (let i = 0; i < pState.team.length; i++) {
    const candidate = pState.team[i];
    if (!candidate.ko && candidate.hp > 0) {
      player.fighterId = candidate.id;
      pState.activeFighter = candidate.id;
      return 'auto_tag';
    }
  }

  // All 3 heroes down -> spend extra life if available
  if (pState.lives > 1) {
    pState.lives -= 1;
    for (let i = 0; i < pState.team.length; i++) {
      const m = pState.team[i];
      m.ko = false;
      m.hp = m.maxHp;
      m.pendingRegen = 0;
    }
    pState.activeFighter = pState.team[0].id;
    player.fighterId = pState.activeFighter;
    player.invulnMs = RACE_PHYSICS_CONFIG.respawnInvulnMs;
    return 'next_life';
  }

  // Out of lives -> mark player downed
  pState.lives = 0;
  player.downWaiting = true;
  let allDown = true;
  for (let i = 0; i < allPlayers.length; i++) {
    if (!allPlayers[i].downWaiting) {
      allDown = false;
      break;
    }
  }
  return allDown ? 'all_down' : 'player_down';
}

/**
 * Awards score to a player and returns true if a 1UP extra life threshold was crossed.
 */
export function awardRaceScore(playerIndex: 0 | 1, amount: number): boolean {
  return sessionStore.addScore(playerIndex, amount);
}

/**
 * Computes stage score delta across 1P or 2P Co-op (`Math.max(p1Delta, p2Delta)`).
 */
export function computeCoopStageScore(
  p1StartScore: number,
  p2StartScore: number,
  isCoop: boolean
): number {
  const p1Delta = Math.max(0, sessionStore.state.players[0].score - p1StartScore);
  const p2Delta = isCoop ? Math.max(0, sessionStore.state.players[1].score - p2StartScore) : 0;
  return Math.max(p1Delta, p2Delta);
}

/**
 * Picks a living player index using a round-robin cursor so bosses, turrets, gargoyles,
 * and drones target BOTH P1 and P2 fairly in 2P Co-op (zero allocations).
 */
export function pickLivingPlayerIndex(
  players: readonly RacePlayerCommon[],
  cursor: { next: number }
): number {
  const len = players.length;
  if (len === 0) return -1;
  const start = cursor.next % len;
  cursor.next = (cursor.next + 1) % Math.max(1, len * 64);
  for (let offset = 0; offset < len; offset++) {
    const idx = (start + offset) % len;
    if (!players[idx].downWaiting) return idx;
  }
  return 0;
}

export function pickLivingPlayer<T extends RacePlayerCommon>(
  players: readonly T[],
  cursor: { next: number }
): T | null {
  const idx = pickLivingPlayerIndex(players, cursor);
  return idx >= 0 ? players[idx] : null;
}

/**
 * Records a high score to `progressStore` on Game Over countdown expiration.
 */
export function recordRaceGameOverScore(stageDef: StageDef): void {
  const p1 = sessionStore.state.players[0];
  const p2 = sessionStore.state.players[1];
  const isCoop = sessionStore.state.twoPlayer && p2.active;
  const p1Score = p1.score;
  const p2Score = isCoop ? p2.score : 0;
  const rankScore = isCoop ? Math.max(p1Score, p2Score) : p1Score;
  if (rankScore <= 0) return;

  const grade: ArcadeGrade =
    rankScore >= 50000 ? 'S' : rankScore >= 32000 ? 'A' : rankScore >= 18000 ? 'B' : 'C';
  const leadHeroId = isCoop && p2Score > p1Score ? p2.activeFighter : p1.activeFighter;
  const leadInitials = (FIGHTER_MAP[leadHeroId]?.shortName ?? 'PLR').slice(0, 3);
  const worldReached = Math.max(1, Math.min(3, stageDef.worldIndex + 1));

  progressStore.recordRunScore({
    initials: leadInitials,
    score: rankScore,
    heroId: leadHeroId,
    difficulty: settingsStore.get().difficulty,
    worldReached,
    grade
  });
}

/**
 * Shared Continue / Game Over overlay controller for horizontal & vertical racing modes.
 */
export class RaceContinueController {
  public active = false;
  private seconds = 10;
  private accumMs = 0;
  private runScoreRecorded = false;
  private overlay: Phaser.GameObjects.Container | null = null;
  private numText: Phaser.GameObjects.BitmapText | null = null;

  public reset(): void {
    this.active = false;
    this.seconds = 10;
    this.accumMs = 0;
    this.runScoreRecorded = false;
    this.overlay = null;
    this.numText = null;
  }

  public build(scene: Phaser.Scene): void {
    this.overlay = scene.add.container(0, 0).setDepth(STAGE_DEPTHS.OVERLAY).setVisible(false);
    this.numText = scene.add
      .bitmapText(CENTER_X, CENTER_Y, FONT_SMALL, '10', 24)
      .setOrigin(0.5)
      .setTint(0xff4c4c);
    const prompt = `${formatPromptGlyph('attack')} / ENTER TO CONTINUE`;
    this.overlay.add([
      scene.add.rectangle(CENTER_X, CENTER_Y, GAME_WIDTH, GAME_HEIGHT, 0x05060e, 0.82),
      scene.add.rectangle(CENTER_X, CENTER_Y, 324, 144, 0x120e1e).setStrokeStyle(2, 0xe63946),
      scene.add.bitmapText(CENTER_X, CENTER_Y - 46, FONT_SMALL, 'CONTINUE?', 16).setOrigin(0.5).setTint(0xffcf44),
      this.numText,
      scene.add.bitmapText(CENTER_X, CENTER_Y + 46, FONT_MED, prompt, 12).setOrigin(0.5).setTint(0xdbe2f4)
    ]);
  }

  public open(onOpened?: () => void): void {
    this.active = true;
    this.seconds = 10;
    this.accumMs = 0;
    this.overlay?.setVisible(true);
    this.numText?.setText('10');
    fmSynth.setCombatIntensity(0);
    fmSynth.playTrack('game_over');
    onOpened?.();
  }

  /**
   * Advances the Continue countdown. Returns `'continue'`, `'gameover'`, or `'waiting'`.
   */
  public update(
    dtMs: number,
    inp1: PlayerInputState,
    inp2: PlayerInputState | null,
    stageDef: StageDef
  ): 'waiting' | 'continue' | 'gameover' {
    this.accumMs += dtMs;
    if (this.accumMs >= 1000) {
      this.accumMs -= 1000;
      this.seconds -= 1;
      fmSynth.sfx(this.seconds > 0 ? 'arcade_countdown' : 'score_tick');
    }
    this.numText?.setText(String(Math.max(0, this.seconds)));

    const pressed =
      inp1.justAttack || inp1.justStart || Boolean(inp2 && (inp2.justAttack || inp2.justStart));
    if (pressed) {
      this.active = false;
      this.overlay?.setVisible(false);
      return 'continue';
    }

    if (this.seconds <= 0) {
      if (!this.runScoreRecorded) {
        this.runScoreRecorded = true;
        recordRaceGameOverScore(stageDef);
      }
      this.active = false;
      return 'gameover';
    }

    return 'waiting';
  }
}

/**
 * Zero-allocation reusable HudSnapshot + HudRaceSnapshot + HudEnemySnapshot builder.
 * Mutates pre-allocated objects in place every frame so `emitHudSnapshot()` creates 0 garbage.
 */
export class RaceHudSnapshotBuilder {
  private readonly enemy: HudEnemySnapshot = {
    name: '',
    hp: 0,
    maxHp: 1,
    bars: 1,
    isBoss: false,
    hudKey: undefined
  };
  private hasEnemy = false;

  private readonly raceHud: HudRaceSnapshot = {
    progressRatio: 0,
    speedKmh: 0,
    p1TurboRatio: 0,
    p2TurboRatio: undefined,
    ringsCollected: 0,
    bossPhase: false
  };

  private readonly snap: HudSnapshot = {
    stageNumber: '',
    timeLeft: 0,
    showGo: false,
    bossBanner: null,
    bossTagline: undefined,
    bossHudKey: undefined,
    p1SwapReady: 1,
    p2SwapReady: 1,
    p1Weapon: null,
    p2Weapon: null,
    p1PortraitMood: 0,
    p2PortraitMood: 0,
    comboCount: 0,
    comboTimerMs: 0,
    comboRankLabel: undefined,
    comboTimerRatio: 0,
    lastEnemy: null,
    raceHud: this.raceHud,
    banterDimAlpha: false
  };

  public setEnemy(
    name: string,
    hp: number,
    maxHp: number,
    bars: number,
    isBoss: boolean,
    hudKey?: string
  ): void {
    this.enemy.name = name;
    this.enemy.hp = hp > 0 ? hp : 0;
    this.enemy.maxHp = maxHp > 0 ? maxHp : 1;
    this.enemy.bars = bars;
    this.enemy.isBoss = isBoss;
    this.enemy.hudKey = hudKey;
    this.hasEnemy = true;
  }

  public clearEnemy(): void {
    this.hasEnemy = false;
  }

  public build(
    stageNumber: string,
    timeLeft: number,
    showGo: boolean,
    bossBanner: string | null,
    bossTagline: string | undefined,
    bossHudKey: string | undefined,
    p1: RacePlayerCommon | undefined,
    p2: RacePlayerCommon | undefined,
    comboCount: number,
    comboTimerMs: number,
    progressRatio: number,
    speedKmh: number,
    ringsCollected: number,
    bossPhase: boolean,
    banterDimAlpha: boolean
  ): HudSnapshot {
    const swapCd = Math.max(1, RACE_PHYSICS_CONFIG.swapCooldownMs);
    const rank = getRaceComboRank(comboCount);

    this.raceHud.progressRatio = clamp(progressRatio, 0, 1);
    this.raceHud.speedKmh = Math.round(speedKmh);
    this.raceHud.p1TurboRatio = p1 ? clamp(p1.turboCharge, 0, 1) : 0;
    this.raceHud.p2TurboRatio = p2 ? clamp(p2.turboCharge, 0, 1) : undefined;
    this.raceHud.ringsCollected = ringsCollected;
    this.raceHud.bossPhase = bossPhase;

    const s = this.snap;
    s.stageNumber = stageNumber;
    s.timeLeft = timeLeft;
    s.showGo = showGo;
    s.bossBanner = bossBanner;
    s.bossTagline = bossBanner ? bossTagline : undefined;
    s.bossHudKey = bossBanner ? bossHudKey : undefined;
    s.p1SwapReady = p1 ? clamp(1 - p1.swapCooldownMs / swapCd, 0, 1) : 1;
    s.p2SwapReady = p2 ? clamp(1 - p2.swapCooldownMs / swapCd, 0, 1) : 1;
    s.p1PortraitMood = p1 ? (p1.hurtMoodMs > 0 || p1.turboActiveMs > 0 ? 2 : 0) : 0;
    s.p2PortraitMood = p2 ? (p2.hurtMoodMs > 0 || p2.turboActiveMs > 0 ? 2 : 0) : 0;
    s.comboCount = comboCount;
    s.comboTimerMs = comboTimerMs;
    s.comboRankLabel = rank.label || undefined;
    s.comboTimerRatio = comboTimerMs > 0 ? clamp(comboTimerMs / 2400, 0, 1) : 0;
    s.lastEnemy = this.hasEnemy ? this.enemy : null;
    s.raceHud = this.raceHud;
    s.banterDimAlpha = banterDimAlpha;
    return s;
  }
}

interface DamageBatchSlot {
  active: boolean;
  targetId: number;
  sum: number;
  x: number;
  y: number;
  color: number;
  timerMs: number;
}

/**
 * Zero-allocation per-target rolling damage-number accumulator for racing modes.
 * Batches rapid multi-hit fire (e.g. Ninja Brian kunai + Spread Shot) into clean
 * summed popups flushing at most once every `flushIntervalMs` (default 220ms)
 * with +-10px horizontal jitter so boss sprites & bullets remain unobstructed.
 */
export class RaceDamageBatcher {
  private readonly slots: DamageBatchSlot[] = [];
  private readonly flushIntervalMs: number;
  private readonly jitterPx: number;

  constructor(maxSlots = 8, flushIntervalMs = 220, jitterPx = 10) {
    this.flushIntervalMs = flushIntervalMs;
    this.jitterPx = jitterPx;
    for (let i = 0; i < maxSlots; i++) {
      this.slots.push({
        active: false,
        targetId: 0,
        sum: 0,
        x: 0,
        y: 0,
        color: 0xffe066,
        timerMs: 0
      });
    }
  }

  public reset(): void {
    for (let i = 0; i < this.slots.length; i++) {
      this.slots[i].active = false;
      this.slots[i].sum = 0;
      this.slots[i].timerMs = 0;
    }
  }

  public add(
    targetId: number,
    damage: number,
    x: number,
    y: number,
    color: number,
    onOverflowFlush?: (sum: number, x: number, y: number, color: number) => void
  ): void {
    let freeSlot: DamageBatchSlot | null = null;
    let oldestSlot: DamageBatchSlot = this.slots[0];

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.active) {
        if (s.targetId === targetId) {
          s.sum += damage;
          s.x = x;
          s.y = y;
          s.color = color;
          return;
        }
        if (!oldestSlot.active || s.timerMs < oldestSlot.timerMs) {
          oldestSlot = s;
        }
      } else if (!freeSlot) {
        freeSlot = s;
      }
    }

    const slot = freeSlot ?? oldestSlot;
    if (slot.active && onOverflowFlush) {
      this.emitSlot(slot, onOverflowFlush);
    }
    slot.active = true;
    slot.targetId = targetId;
    slot.sum = damage;
    slot.x = x;
    slot.y = y;
    slot.color = color;
    slot.timerMs = this.flushIntervalMs;
  }

  public update(
    dtMs: number,
    onFlush: (sum: number, x: number, y: number, color: number) => void
  ): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.timerMs -= dtMs;
      if (s.timerMs <= 0) {
        this.emitSlot(s, onFlush);
      }
    }
  }

  public flushTarget(
    targetId: number,
    onFlush: (sum: number, x: number, y: number, color: number) => void
  ): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.active && s.targetId === targetId) {
        this.emitSlot(s, onFlush);
        return;
      }
    }
  }

  public flushAll(
    onFlush: (sum: number, x: number, y: number, color: number) => void
  ): void {
    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.active) {
        this.emitSlot(s, onFlush);
      }
    }
  }

  private emitSlot(
    slot: DamageBatchSlot,
    onFlush: (sum: number, x: number, y: number, color: number) => void
  ): void {
    const sum = slot.sum;
    const jitter = Math.round((Math.random() * 2 - 1) * this.jitterPx);
    const x = slot.x + jitter;
    const y = slot.y;
    const color = slot.color;
    slot.active = false;
    slot.sum = 0;
    slot.timerMs = 0;
    if (sum > 0) {
      onFlush(sum, x, y, color);
    }
  }
}

