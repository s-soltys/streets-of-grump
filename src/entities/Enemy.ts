import Phaser from 'phaser';
import { ENEMY_DEFS } from '../data/enemies';
import { resolveEntitySize } from '../data/entitySizes';
import { visualFlags } from '../systems/VisualFlags';
import * as motion from '../systems/CombatMotion';
import { BOSS_V4_FRAMES, BOSS_EXTENDED_FRAMES, ENEMY_EXTENDED_FRAMES, ENEMY_V4_FRAMES, ENEMY_FRAMES } from '../data/spriteFrames';
import type { Difficulty, EnemyDef, EnemyType, EntitySizeProfile } from '../types/game';
import type { FighterEntity } from './Fighter';

export type EnemyState =
  | 'enter'
  | 'idle'
  | 'walk'
  | 'windup'
  | 'guard'
  | 'roar'
  | 'attack1'
  | 'attack2'
  | 'charge'
  | 'slam'
  | 'teleport'
  | 'hurt'
  | 'grappled'
  | 'thrown'
  | 'knockdown'
  | 'dying';

export interface EnemyHitResult {
  killed: boolean;
  blocked: boolean;
  armored?: boolean;
  armorBroken?: boolean;
  poiseCounter?: boolean;
  wallJuggle?: boolean;
}

type PlannedEnemyMove = 'attack1' | 'attack2' | 'charge' | 'slam' | 'guard' | 'teleport' | 'jk_meteor';

const ENEMY_GRAVITY_Z = 960; // 1.5x of legacy 640

/** Wave 6B (#167 Sec 2) calibrated 8f 3/4 walk stride cycles for bosses (7.6-11.7 fps). */
const BOSS_STRIDE_PX: Partial<Record<EnemyType, number>> = {
  baki: 74,
  sven: 82,
  conehead: 82,
  yujiro: 84,
  jk: 84
};

export class EnemyEntity {
  public readonly scene: Phaser.Scene;
  public readonly def: EnemyDef;
  public readonly sizeProfile: EntitySizeProfile;
  public readonly difficulty: Difficulty;
  public readonly displayName: string;
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  private readonly shadowBaseScaleX: number;
  private readonly shadowBaseScaleY: number;

  public worldX: number;
  public groundY: number;
  public z = 0;
  public vz = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = -1;

  public hp: number;
  public maxHp: number;
  public superArmor = 0;
  public state: EnemyState = 'enter';
  public stateTimerMs = 0;
  public attackCooldownMs: number;
  public hitFlashMs = 0;
  public attackHitDone = false;
  public spellFired = false;
  public slamFired = false;
  public jkPhase2Triggered = false;
  public scriptedInvincibleFloor = 0;
  public jitterOffsetX = 0;

  /** Hanma Duo & crowd-flanking coordination fields set by StageScene. */
  public duoRole: 'solo' | 'primary' | 'support' = 'solo';
  public partnerBusyMs = 0;
  public ogreUnleashed = false;
  public flankSign: 1 | -1 = 1;
  public onGroundImpact?: (x: number, groundY: number, heavy: boolean) => void;
  public onWallBounce?: (x: number, groundY: number, z: number, wallSide: -1 | 1) => void;
  public onDefeatBurst?: (enemy: EnemyEntity, stage: number) => void;

  /** SoR4-style corner wall-bounce juggle window (max 2 follow-up pops per knockdown). */
  public wallBounceJuggleWindowMs = 0;
  public wallJuggleCount = 0;
  private otgGraceMs = 0;

  private afterimageAccum = 0;
  private plannedMove: PlannedEnemyMove = 'attack1';
  private slamWarningRing: Phaser.GameObjects.Ellipse | null = null;
  private telegraphGlint: Phaser.GameObjects.Graphics | null = null;
  private armorAuraRing: Phaser.GameObjects.Ellipse | null = null;
  private underfootBg: Phaser.GameObjects.Rectangle | null = null;
  private underfootFill: Phaser.GameObjects.Rectangle | null = null;
  private underfootArmorPips: Phaser.GameObjects.Rectangle[] = [];
  private stridePhase = 0;
  private strikeDuration = 0;
  private flightDuration = 0;
  private prevWorldX: number;
  private prevGroundY: number;

  // Very subtle kinetic squash-and-stretch (productized P05)
  private squashX = 1;
  private squashY = 1;
  private squashMs = 0;
  private squashDurMs = 1;

  // Batch 02 visual flags state
  private getUpRiseMs = 0;
  private lastObservedBossPhase: 1 | 2 | 3 = 1;
  private lastObservedWrath = false;
  private phaseAuraAccumMs = 0;
  private phaseRingGfx: Phaser.GameObjects.Ellipse | null = null;
  private readonly breathPhaseOffset: number;

  /** Boss anti-stunlock poise counter (authentic SoR2/4 escape threshold). */
  private bossHitStreak = 0;
  private lastBossHitAt = -9999;
  private bossPoiseBurstMs = 0;
  private knockdownBounces = 0;
  private wallBouncedThisFall = false;
  private pendingRoarMs = 0;
  private introRoarDone = false;

  public throwOwner: 0 | 1 = 0;
  public throwHitSet = new Set<EnemyEntity>();
  public isThrowHoisted = false;
  private grappledHitMs = 0;
  private grappleStrugglePhase = 0;
  private grappleBreakMs = 0;
  private thrownEchoAccumMs = 0;

  public dead = false;
  private knockedFlat = false;
  private baseTint = 0xffffff;
  private deathTimerMs = 0;
  public defeatSubPhase: 'none' | 'boss_stagger' | 'boss_collapse' | 'normal_fall' = 'none';
  private defeatElapsedMs = 0;
  private defeatBurstStage = 0;
  private normalShudderMs = 0;

  constructor(
    scene: Phaser.Scene,
    type: EnemyType,
    x: number,
    groundY: number,
    difficulty: Difficulty,
    nameOverride?: string
  ) {
    this.scene = scene;
    this.def = ENEMY_DEFS[type];
    this.sizeProfile = resolveEntitySize(this.def);
    this.difficulty = difficulty;
    const pool = this.def.variants;
    this.displayName = nameOverride ?? pool[Math.floor(Math.random() * pool.length)];

    this.maxHp = Math.round(this.def.maxHp * (difficulty === 'hard' ? 1.25 : 1.0));
    this.hp = this.maxHp;
    if (this.sizeProfile.sizeClass === 'colossus') {
      this.superArmor = this.sizeProfile.superArmorHits;
    }

    this.worldX = x;
    this.groundY = groundY;
    this.prevWorldX = x;
    this.prevGroundY = groundY;
    this.attackCooldownMs = 450 + Math.random() * 520;
    this.flankSign = Math.random() < 0.5 ? 1 : -1;
    this.breathPhaseOffset = Math.random() * Math.PI * 2;

    if (this.def.tintVariants && this.def.tintVariants.length > 0) {
      this.baseTint = this.def.tintVariants[Math.floor(Math.random() * this.def.tintVariants.length)];
    }

    if (scene.textures.exists('shadow-soft')) {
      this.shadow = scene.add.image(Math.round(x), Math.round(groundY + 2), 'shadow-soft');
      this.shadowBaseScaleX = (this.sizeProfile.shadowWidth + 6) / 64;
      this.shadowBaseScaleY = (this.sizeProfile.shadowHeight + 4) / 24;
      this.shadow.setScale(this.shadowBaseScaleX, this.shadowBaseScaleY);
    } else {
      this.shadow = scene.add.ellipse(
        Math.round(x),
        Math.round(groundY + 2),
        this.sizeProfile.shadowWidth,
        this.sizeProfile.shadowHeight,
        0x05050a,
        0.56
      );
      this.shadowBaseScaleX = 1;
      this.shadowBaseScaleY = 1;
    }
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY), this.def.textureKey, ENEMY_FRAMES.idle[0]);
    this.sprite.setOrigin(0.5, this.sizeProfile.footAnchorY / this.sizeProfile.frameHeight);
    if (this.sizeProfile.displayScale !== 1) this.sprite.setScale(this.sizeProfile.displayScale);
    if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
    this.sprite.setDepth(groundY);
    this.playAnim('walk', true);
    this.stateTimerMs = 360;
  }

  public getMaxSuperArmor(): number {
    if (this.ogreUnleashed) return Math.max(4, this.sizeProfile.superArmorHits + 1);
    return this.sizeProfile.superArmorHits;
  }

  public isSuperArmorActive(): boolean {
    if (this.superArmor <= 0) return false;
    if (this.sizeProfile.sizeClass === 'colossus') return true;
    if (this.bossPoiseBurstMs > 0) return true;
    if (this.def.isBoss) {
      if (this.state === 'charge' || this.state === 'slam') return true;
      if (
        this.state === 'windup' &&
        (this.plannedMove === 'charge' || this.plannedMove === 'slam' || this.plannedMove === 'jk_meteor')
      ) {
        return true;
      }
    }
    if (this.sizeProfile.sizeClass === 'heavy' && !this.def.isBoss && this.state === 'windup') {
      return true;
    }
    return false;
  }

  public startSkyDrop(startZ = 240): void {
    this.z = startZ;
    this.vz = -120;
    this.state = 'slam';
    this.stateTimerMs = 950;
    this.slamFired = false;
    this.superArmor = this.getMaxSuperArmor();
    if (this.def.isBoss && !this.introRoarDone && this.scene.anims.exists(`${this.def.textureKey}:roar`)) {
      this.introRoarDone = true;
      this.pendingRoarMs = 360;
    }
    this.showSlamWarning(this.def.role === 'boss_yujiro' ? 0xef4444 : 0xf97316);
    this.playAnim('attack2', false);
  }

  public getBossPhase(): 1 | 2 | 3 {
    const ratio = this.hp / Math.max(1, this.maxHp);
    if (ratio > 0.66) return 1;
    if (ratio > 0.33) return 2;
    return 3;
  }

  public getSlamRadius(): { rx: number; ry: number } {
    if (this.sizeProfile.sizeClass === 'colossus') return { rx: 150, ry: 54 };
    if (this.sizeProfile.sizeClass === 'large_boss') return { rx: 112, ry: 42 };
    return { rx: 88, ry: 34 };
  }

  public playAnim(suffix: string, ignoreIfPlaying = true): void {
    const key = `${this.def.textureKey}:${suffix}`;
    if (this.scene.anims.exists(key)) {
      this.sprite.play(key, ignoreIfPlaying);
    }
  }

  public playRoar(durationMs = 420): boolean {
    if (this.dead || this.state === 'dying') return false;
    const key = `${this.def.textureKey}:roar`;
    if (!this.scene.anims.exists(key)) return false;
    if (this.state === 'teleport' || this.z > 0) {
      this.pendingRoarMs = Math.max(this.pendingRoarMs, durationMs);
      if (this.state === 'teleport') {
        this.playAnim('roar', false);
      }
      return true;
    }
    this.clearSlamWarning();
    this.clearTelegraphGlint();
    this.state = 'roar';
    this.stateTimerMs = durationMs;
    this.vx = 0;
    this.vy = 0;
    this.playAnim('roar', false);
    return true;
  }

  private checkWallRebound(lockMinX: number, lockMaxX: number): void {
    if (this.wallBouncedThisFall || this.z <= 4 || Math.abs(this.vx) < 145) return;
    const wallMinX = lockMinX + 16;
    const wallMaxX = lockMaxX - 16;
    if (this.vx < 0 && this.worldX <= wallMinX) {
      this.worldX = wallMinX;
      this.wallBouncedThisFall = true;
      this.wallBounceJuggleWindowMs = 750;
      this.otgGraceMs = 140;
      this.vx = -this.vx * 0.48;
      this.vz = Math.max(this.vz, 155);
      this.facing = 1;
      if (this.hasThrownTumbleV4Sprites()) {
        this.playAnim('thrown_rebound', false);
      }
      this.onWallBounce?.(wallMinX, this.groundY, this.z, -1);
    } else if (this.vx > 0 && this.worldX >= wallMaxX) {
      this.worldX = wallMaxX;
      this.wallBouncedThisFall = true;
      this.wallBounceJuggleWindowMs = 750;
      this.otgGraceMs = 140;
      this.vx = -this.vx * 0.48;
      this.vz = Math.max(this.vz, 155);
      this.facing = -1;
      if (this.hasThrownTumbleV4Sprites()) {
        this.playAnim('thrown_rebound', false);
      }
      this.onWallBounce?.(wallMaxX, this.groundY, this.z, 1);
    }
  }

  private clearSlamWarning(): void {
    if (this.slamWarningRing) {
      this.slamWarningRing.destroy();
      this.slamWarningRing = null;
    }
  }

  private clearTelegraphGlint(): void {
    if (this.telegraphGlint) {
      this.telegraphGlint.destroy();
      this.telegraphGlint = null;
    }
  }

  /** Very subtle kinetic squash-and-stretch (productized P05 tweak). */
  private triggerSquash(sx: number, sy: number, durationMs = 95): void {
    const amp = 0.45;
    const dur = Math.min(95, Math.max(1, durationMs));
    this.squashX = 1 + (sx - 1) * amp;
    this.squashY = 1 + (sy - 1) * amp;
    this.squashMs = dur;
    this.squashDurMs = dur;
  }

  private showSlamWarning(color: number): void {
    this.clearSlamWarning();
    if (!true) return;
    const { rx, ry } = this.getSlamRadius();
    this.slamWarningRing = this.scene.add
      .ellipse(Math.round(this.worldX), Math.round(this.groundY), rx * 2, ry * 2, color, 0.14)
      .setStrokeStyle(2, color, 0.85)
      .setDepth(this.groundY - 0.7);
  }

  private updateTelegraphGlint(color: number): void {
    if (!this.telegraphGlint) {
      this.telegraphGlint = this.scene.add.graphics();
    }
    const gx = Math.round(this.worldX + this.facing * 14);
    const gy = Math.round(this.groundY - this.z - this.sizeProfile.targetHeightPx * 0.76);
    const pulse = 0.75 + 0.4 * Math.abs(Math.sin(this.scene.time.now * 0.025));
    const r = Math.round(9 * pulse);
    const g = this.telegraphGlint;
    g.clear();
    g.setDepth(this.groundY + 5);
    g.lineStyle(2, color, 0.95);
    g.lineBetween(gx - r, gy, gx + r, gy);
    g.lineBetween(gx, gy - r, gx, gy + r);
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(gx, gy, Math.max(2, Math.round(2.5 * pulse)));
  }

  private updateArmorAura(): void {
    const active = this.isSuperArmorActive() && true && !this.dead && this.state !== 'dying';
    if (!active) {
      if (this.armorAuraRing) this.armorAuraRing.setVisible(false);
      return;
    }
    if (!this.armorAuraRing) {
      this.armorAuraRing = this.scene.add
        .ellipse(
          Math.round(this.worldX),
          Math.round(this.groundY + 2),
          this.sizeProfile.shadowWidth + 14,
          this.sizeProfile.shadowHeight + 5,
          0xf59e0b,
          0.16
        )
        .setStrokeStyle(2, 0xfacc15, 0.85);
    }
    const pulse = 0.94 + 0.09 * Math.sin(this.scene.time.now * 0.016);
    this.armorAuraRing.setVisible(true);
    this.armorAuraRing.setPosition(Math.round(this.worldX), Math.round(this.groundY + 2));
    this.armorAuraRing.setScale(pulse, pulse);
    this.armorAuraRing.setDepth(this.groundY - 0.85);
  }

  public takeDamage(
    dmg: number,
    dirFrom: 1 | -1,
    knockdown: boolean,
    canBreakBlock = false,
    armorDmg = 1
  ): EnemyHitResult {
    if (this.dead || this.state === 'dying' || this.state === 'teleport') return { killed: false, blocked: false };

    const inWallJuggleWindow =
      this.state === 'knockdown' &&
      this.wallBounceJuggleWindowMs > 0 &&
      this.wallJuggleCount < 2 &&
      (!this.knockedFlat || this.otgGraceMs > 0);
    if (this.state === 'knockdown' && !inWallJuggleWindow) {
      return { killed: false, blocked: false };
    }

    // Shield/forearm block behavior on heavy enemies & bosses (break with jump-strike/blitz/weapon/throw/flank!)
    const hitFromFront = (dirFrom === 1 && this.facing === -1) || (dirFrom === -1 && this.facing === 1);
    if (this.def.canBlock && this.state === 'guard' && hitFromFront && !canBreakBlock) {
      this.hp = Math.max(1, this.hp - Math.round(dmg * 0.15));
      this.vx = dirFrom * 22;
      return { killed: false, blocked: true };
    }

    const effDmg = inWallJuggleWindow && this.wallJuggleCount >= 1 ? Math.max(1, Math.round(dmg * 0.85)) : dmg;
    const floorHp = this.scriptedInvincibleFloor > 0 ? Math.ceil(this.maxHp * this.scriptedInvincibleFloor) : 0;
    this.hp = Math.max(floorHp, this.hp - effDmg);
    this.triggerSquash(0.87, 1.12, 115);

    if (this.hp <= 0) {
      this.enterDyingState(dirFrom);
      return { killed: true, blocked: false, wallJuggle: inWallJuggleWindow || undefined };
    }

    // Crisp SoR4 corner Wall-Bounce Juggle follow-up pop (max 2 pops per knockdown!)
    if (inWallJuggleWindow) {
      this.wallJuggleCount += 1;
      this.wallBounceJuggleWindowMs = 460;
      this.otgGraceMs = 120;
      this.state = 'knockdown';
      this.stateTimerMs = 760;
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 74;
      this.vz = Math.max(170, 208 - this.wallJuggleCount * 28);
      this.z = Math.max(this.z, 10);
      this.knockedFlat = false;
      this.knockdownBounces = 0;
      this.hitFlashMs = 100;
      this.sprite.setTint(0xffffff);
      this.sprite.setTintMode(Phaser.TintModes.FILL);
      this.playAnim('knockdown', false);
      return { killed: false, blocked: false, wallJuggle: true };
    }

    // Super Armor check (Colossus passive armor, Boss poise/charge/slam armor, Heavy windup poise)
    if (this.isSuperArmorActive()) {
      this.superArmor = Math.max(0, this.superArmor - Math.max(1, armorDmg));
      if (this.superArmor > 0) {
        // Absorbed flinch! Crisp amber armor flash
        this.hitFlashMs = 90;
        this.sprite.setTint(0xf59e0b);
        this.sprite.setTintMode(Phaser.TintModes.FILL);
        return { killed: false, blocked: false, armored: true, armorBroken: false };
      }
      // ARMOR BREAK! Heavy punish stagger cancelling charge/slam/poise
      this.clearSlamWarning();
      this.clearTelegraphGlint();
      this.bossPoiseBurstMs = 0;
      this.pendingRoarMs = 0;
      this.bossHitStreak = 0;
      this.attackHitDone = true;
      this.hitFlashMs = 110;
      this.sprite.setTint(0xffffff);
      this.sprite.setTintMode(Phaser.TintModes.FILL);
      this.state = 'hurt';
      this.stateTimerMs = 460;
      this.vx = dirFrom * 68;
      this.playAnim('hurt', false);
      return { killed: false, blocked: false, armored: false, armorBroken: true };
    }

    // Authentic SoR2/4 Boss Anti-Stunlock Poise Counter (prevents 100-to-0 infinite jab-lock!)
    if (this.def.isBoss) {
      const now = this.scene.time.now;
      if (now - this.lastBossHitAt <= 1800) {
        this.bossHitStreak += 1;
      } else {
        this.bossHitStreak = 1;
      }
      this.lastBossHitAt = now;

      const atScriptedFloor =
        this.scriptedInvincibleFloor > 0 && this.hp <= Math.ceil(this.maxHp * (this.scriptedInvincibleFloor + 0.04));
      const threshold = atScriptedFloor ? 2 : this.difficulty === 'hard' ? 3 : 4;
      if (this.bossHitStreak >= threshold) {
        this.bossHitStreak = 0;
        this.clearSlamWarning();
        this.clearTelegraphGlint();
        this.superArmor = Math.max(2, this.getMaxSuperArmor());
        this.bossPoiseBurstMs = 1200;
        this.attackCooldownMs = 0;
        this.hitFlashMs = 90;
        this.sprite.setTint(0xf59e0b);
        this.sprite.setTintMode(Phaser.TintModes.FILL);
        if (this.def.role === 'boss_jk') {
          // J.K. escapes corner mash with an instant arcane warp!
          this.state = 'teleport';
          this.stateTimerMs = 260;
          this.vx = 0;
          this.playRoar(320);
        } else {
          this.vx = 0;
          if (!this.playRoar(340)) {
            this.state = 'idle';
            this.stateTimerMs = 0;
            this.playAnim('idle', true);
          }
        }
        return { killed: false, blocked: false, poiseCounter: true };
      }
    }

    this.clearSlamWarning();
    this.clearTelegraphGlint();
    this.hitFlashMs = 100;
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.attackHitDone = true;

    const resist = this.sizeProfile.knockbackResist;
    const canBeKnockedDown = knockdown && !this.def.isBoss && this.sizeProfile.sizeClass !== 'colossus';

    if (canBeKnockedDown) {
      this.state = 'knockdown';
      this.stateTimerMs = 820;
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * Math.round(176 * (1 - resist));
      this.vz = Math.round(228 * (1 - resist * 0.4));
      this.z = Math.max(this.z, 3);
      this.knockedFlat = false;
      this.knockdownBounces = 0;
      this.wallBouncedThisFall = false;
      this.wallBounceJuggleWindowMs = 0;
      this.wallJuggleCount = 0;
      this.otgGraceMs = 0;
      this.playAnim('knockdown', false);
    } else if (knockdown && (this.def.isBoss || this.sizeProfile.sizeClass === 'colossus')) {
      this.state = 'hurt';
      this.stateTimerMs = this.sizeProfile.sizeClass === 'colossus' ? 170 : 210;
      this.vx = dirFrom * Math.max(18, Math.round(88 * (1 - resist)));
      this.playAnim('hurt', false);
    } else {
      this.state = 'hurt';
      this.stateTimerMs = this.sizeProfile.sizeClass === 'colossus' ? 140 : 230;
      this.vx = dirFrom * Math.max(12, Math.round(54 * (1 - resist)));
      this.playAnim('hurt', false);
    }
    return { killed: false, blocked: false };
  }

  private enterDyingState(dirFrom: 1 | -1): void {
    this.clearSlamWarning();
    this.clearTelegraphGlint();
    this.superArmor = 0;
    this.bossPoiseBurstMs = 0;
    this.pendingRoarMs = 0;
    this.wallBounceJuggleWindowMs = 0;
    this.otgGraceMs = 0;
    this.state = 'dying';
    this.facing = dirFrom === 1 ? -1 : 1;
    const resist = this.sizeProfile.knockbackResist;
    this.knockedFlat = false;
    this.knockdownBounces = 0;
    this.wallBouncedThisFall = false;
    this.defeatElapsedMs = 0;
    this.defeatBurstStage = 0;
    this.normalShudderMs = 0;
    this.hitFlashMs = 110;
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);

    if (this.def.isBoss) {
      // Phase 1: Dramatic stagger-recoil + rapid shudder + 3 staggered bursts (0..750ms) -> Phase 2 collapse (750..1550ms)
      this.defeatSubPhase = 'boss_stagger';
      this.deathTimerMs = 1550;
      this.vx = dirFrom * Math.max(58, Math.round(126 * (1 - resist * 0.45)));
      this.vz = 195;
      this.z = Math.max(this.z, 4);
      this.playAnim('hurt', false);
    } else {
      this.defeatSubPhase = 'normal_fall';
      this.deathTimerMs = 780;
      this.vx = dirFrom * Math.max(52, Math.round(138 * (1 - resist * 0.55)));
      this.vz = 220;
      this.z = Math.max(this.z, 3);
      this.playAnim('knockdown', false);
    }
  }

  /** Auto-KO remaining minions cleanly in sync when a stage boss falls (#169 Sec 1B). */
  public forceAutoKO(dirFrom: 1 | -1): void {
    if (this.dead || this.state === 'dying') return;
    this.hp = 0;
    this.enterDyingState(dirFrom);
  }

  public hasGrappleV4Sprites(): boolean {
    return this.sprite.texture.frameTotal - 1 >= 30;
  }

  public hasThrownTumbleV4Sprites(): boolean {
    return this.sprite.texture.frameTotal - 1 >= 36;
  }

  public startGrappled(heroFacing?: 1 | -1): void {
    this.clearSlamWarning();
    this.clearTelegraphGlint();
    this.state = 'grappled';
    this.vx = 0;
    this.vy = 0;
    this.z = 0;
    this.vz = 0;
    this.isThrowHoisted = false;
    this.grappledHitMs = 0;
    this.grappleStrugglePhase = 0;
    this.grappleBreakMs = 0;
    if (heroFacing) {
      this.facing = heroFacing === 1 ? -1 : 1;
    }
    if (this.hasGrappleV4Sprites()) {
      this.playAnim('grappled', true);
    } else {
      this.playAnim('hurt', false);
    }
  }

  public playGrappledGutHit(): void {
    this.grappledHitMs = 175;
    this.hitFlashMs = Math.max(this.hitFlashMs, 95);
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.triggerSquash(0.94, 1.06, 95);
    if (this.hasGrappleV4Sprites()) {
      this.playAnim('grappled_hit', false);
    } else {
      this.playAnim('hurt', false);
    }
  }

  public setThrowHoistPose(x: number, groundY: number, z: number, facing: 1 | -1): void {
    this.state = 'grappled';
    this.isThrowHoisted = true;
    this.worldX = x;
    this.groundY = groundY;
    this.z = z;
    this.vz = 0;
    this.facing = facing;
    this.jitterOffsetX = 0;
    if (this.hasGrappleV4Sprites()) {
      this.playAnim('thrown_lift', true);
    } else {
      this.sprite.stop();
      this.sprite.setFrame(ENEMY_FRAMES.hurt[0]);
    }
  }

  public playGrappleBreakShove(pushFacing: 1 | -1): void {
    this.isThrowHoisted = false;
    this.grappledHitMs = 0;
    this.jitterOffsetX = 0;
    this.z = 0;
    this.vz = 0;
    this.sprite.setAngle(0);
    this.state = 'idle';
    this.stateTimerMs = 220;
    this.facing = pushFacing;
    this.grappleBreakMs = 220;
    if (this.hasGrappleV4Sprites()) {
      this.playAnim('grapple_break', false);
    } else {
      this.playAnim('attack1', false);
    }
  }

  public releaseFromGrapple(): void {
    this.isThrowHoisted = false;
    this.grappledHitMs = 0;
    this.grappleBreakMs = 0;
    this.jitterOffsetX = 0;
    this.z = 0;
    this.vz = 0;
    this.sprite.setAngle(0);
    if (this.state === 'grappled') {
      this.state = 'idle';
      this.stateTimerMs = 150;
      this.playAnim('idle', true);
    }
  }

  public launchThrown(
    dir: 1 | -1,
    ownerIndex: 0 | 1,
    dmg: number,
    opts?: { mode?: 'back' | 'forward'; startZ?: number; speedX?: number; vz?: number }
  ): void {
    this.clearSlamWarning();
    this.clearTelegraphGlint();
    this.isThrowHoisted = false;
    this.grappledHitMs = 0;
    this.jitterOffsetX = 0;
    this.thrownEchoAccumMs = 0;
    this.state = 'thrown';
    this.throwOwner = ownerIndex;
    this.throwHitSet.clear();
    this.facing = dir === 1 ? -1 : 1;
    this.vx = dir * (opts?.speedX ?? 305);
    this.vz = opts?.vz ?? 235;
    this.z = opts?.startZ ?? 24;
    this.hp = Math.max(0, this.hp - dmg);
    this.flightDuration = (this.vz + Math.sqrt(this.vz * this.vz + 2 * 930 * this.z)) / 930;
    this.stateTimerMs = 920;
    this.knockedFlat = false;
    this.knockdownBounces = 0;
    this.wallBouncedThisFall = false;
    this.wallBounceJuggleWindowMs = 0;
    this.wallJuggleCount = 0;
    this.otgGraceMs = 0;
    if (this.hasGrappleV4Sprites()) {
      this.playAnim('thrown_spin', true);
    } else {
      this.playAnim('hurt', false);
    }
  }

  private chooseNextMove(absX: number, inMelee: boolean, inSpellRange: boolean, inChargeRange: boolean): PlannedEnemyMove {
    const phase = this.getBossPhase();
    const roll = Math.random();
    const isSupportHanma = this.duoRole === 'support';
    const slamBlockedByPartner = this.partnerBusyMs > 0;
    const inSlamRange = absX <= this.getSlamRadius().rx + 18;

    if (this.def.role === 'boss_jk') {
      if (this.jkPhase2Triggered && roll < 0.36) return 'jk_meteor';
      if (!inMelee && inSpellRange) {
        return roll < 0.68 ? 'attack2' : 'teleport';
      }
      if (this.def.canBlock && inMelee && roll < 0.2) return 'guard';
      if (roll < 0.45) return 'attack2';
      if (roll < 0.72) return 'teleport';
      return 'attack1';
    }
    if (this.def.role === 'boss_baki') {
      if (!inMelee && inChargeRange) return 'charge';
      if (isSupportHanma && this.def.canBlock && inMelee && roll < 0.42) return 'guard';
      if (!slamBlockedByPartner && roll < (isSupportHanma ? 0.25 : 0.42) && absX > 62) return 'charge';
      if (roll < 0.7) return 'attack2';
      if (this.def.canBlock && inMelee && roll < 0.84) return 'guard';
      return 'attack1';
    }
    if (this.def.role === 'boss_yujiro') {
      if (!inMelee && inChargeRange) {
        if (!slamBlockedByPartner && inSlamRange && roll < 0.42) return 'slam';
        return 'charge';
      }
      if (isSupportHanma && this.def.canBlock && inMelee && roll < 0.38) return 'guard';
      if (!slamBlockedByPartner && inSlamRange && roll < (isSupportHanma ? 0.24 : 0.42)) return 'slam';
      if (!slamBlockedByPartner && roll < 0.68 && absX > 64) return 'charge';
      if (this.def.canBlock && inMelee && roll < 0.82) return 'guard';
      return 'attack1';
    }
    if (this.def.role === 'caster') {
      return !inMelee || absX > 78 ? 'attack2' : 'attack1';
    }
    if (this.def.role === 'boss_cone' || this.def.role === 'boss_sven') {
      if (!inMelee && inChargeRange) {
        if (phase >= 2 && inSlamRange && roll < 0.38) return 'slam';
        return 'charge';
      }
      if (this.def.canBlock && inMelee && roll < (this.def.role === 'boss_sven' ? 0.28 : 0.22)) return 'guard';
      if (phase >= 2 && inSlamRange && roll < 0.46) return 'slam';
      if (roll < 0.7 && absX > 66) return 'charge';
      return 'attack1';
    }
    if (this.def.role === 'midboss') {
      if (!inMelee && inChargeRange) return 'charge';
      if (this.def.canBlock && inMelee && roll < 0.28) return 'guard';
      if (roll < 0.38 && absX > 54) return 'charge';
      return 'attack1';
    }
    if (this.def.role === 'rusher' && (!inMelee || absX > 70)) {
      return 'charge';
    }
    if (this.def.canBlock && inMelee && roll < 0.26) {
      return 'guard';
    }
    return 'attack1';
  }

  private effectiveCooldown(baseMs: number): number {
    let mult = 1.0;
    if (this.def.isBoss && this.getBossPhase() === 3) mult *= 0.78;
    if (this.duoRole === 'support') mult *= 1.45;
    if (this.ogreUnleashed) mult *= 0.85;
    if (this.difficulty === 'hard') mult *= 0.88;
    return Math.round(baseMs * mult);
  }

  public updateAI(
    dtSec: number,
    dtMs: number,
    target: FighterEntity | null,
    lockMinX: number,
    lockMaxX: number,
    walkMinY: number,
    walkMaxY: number,
    canTakeAttackSlot: boolean,
    callbacks: {
      onMeleeHit: (enemy: EnemyEntity, dmg: number, reachX: number, knock: boolean) => void;
      onCastProjectile: (enemy: EnemyEntity, spread?: boolean) => void;
      onBossSlam: (enemy: EnemyEntity, color: number) => void;
      onJkMeteor: (x: number, groundY: number) => void;
      onJkPhase2: (enemy: EnemyEntity) => void;
    },
    realDtMs = dtMs,
    sharedView?: { readonly scrollX: number; readonly viewWidth: number }
  ): void {
    if (this.dead) return;

    if (this.partnerBusyMs > 0) this.partnerBusyMs = Math.max(0, this.partnerBusyMs - dtMs);
    if (this.bossPoiseBurstMs > 0) {
      this.bossPoiseBurstMs = Math.max(0, this.bossPoiseBurstMs - dtMs);
      if (this.bossPoiseBurstMs === 0 && this.state !== 'charge' && this.state !== 'slam' && this.sizeProfile.sizeClass !== 'colossus') {
        this.superArmor = 0;
      }
    }

    if (this.hitFlashMs > 0) {
      this.hitFlashMs -= realDtMs;
      if (this.hitFlashMs <= 0) {
        if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
        else this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      } else if (this.hitFlashMs <= 55) {
        this.sprite.setTint(0xffb48a);
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    if (this.attackCooldownMs > 0) this.attackCooldownMs -= dtMs;

    // Trigger Empress J.K. Scowling Phase 2 transformation at 50% HP with dramatic warp pushback!
    if (this.def.role === 'boss_jk' && !this.jkPhase2Triggered && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.jkPhase2Triggered = true;
      this.clearSlamWarning();
      this.clearTelegraphGlint();
      this.state = 'teleport';
      this.stateTimerMs = 280;
      this.vx = 0;
      this.attackCooldownMs = 360;
      callbacks.onJkPhase2(this);
    }

    if (this.state === 'dying') {
      this.defeatElapsedMs += realDtMs;

      if (this.defeatSubPhase === 'boss_stagger' || this.defeatSubPhase === 'boss_collapse') {
        // Iconic Streets of Rage 2/4 multi-phase Boss Defeat Drama (#166 / #169 Sec 1B)
        if (this.defeatSubPhase === 'boss_stagger') {
          // Rapid +-3px shudder + 3 staggered crimson/gold bursts during 0..750ms slow-mo stagger!
          this.jitterOffsetX = Math.floor(this.defeatElapsedMs / 36) % 2 === 0 ? 3 : -3;
          this.worldX += this.vx * dtSec;
          this.vx *= Math.pow(0.18, dtSec);
          if (this.z > 0 || this.vz > 0) {
            this.z = Math.max(4, this.z + this.vz * dtSec);
            this.vz -= ENEMY_GRAVITY_Z * 0.72 * dtSec;
          }

          if (this.defeatBurstStage === 0 && this.defeatElapsedMs >= 180) {
            this.defeatBurstStage = 1;
            this.hitFlashMs = 70;
            this.sprite.setTint(0xffffff);
            this.sprite.setTintMode(Phaser.TintModes.FILL);
            this.onDefeatBurst?.(this, 1);
          } else if (this.defeatBurstStage === 1 && this.defeatElapsedMs >= 380) {
            this.defeatBurstStage = 2;
            this.hitFlashMs = 70;
            this.sprite.setTint(0xffffff);
            this.sprite.setTintMode(Phaser.TintModes.FILL);
            this.onDefeatBurst?.(this, 2);
          } else if (this.defeatBurstStage === 2 && this.defeatElapsedMs >= 580) {
            this.defeatBurstStage = 3;
            this.hitFlashMs = 80;
            this.sprite.setTint(0xffffff);
            this.sprite.setTintMode(Phaser.TintModes.FILL);
            this.onDefeatBurst?.(this, 3);
          }

          if (this.defeatElapsedMs >= 750) {
            this.defeatSubPhase = 'boss_collapse';
            this.jitterOffsetX = 0;
            this.playAnim('knockdown', false);
            this.vz = Math.min(this.vz, -40);
          }
        } else {
          // Phase 2 (750..1550ms): heavy road crash + rebound + 2 defeat spark puffs + smooth dissolve
          this.worldX += this.vx * dtSec;
          this.vx *= Math.pow(0.08, dtSec);
          if (this.z > 0 || this.vz > 0) {
            this.z += this.vz * dtSec;
            this.vz -= ENEMY_GRAVITY_Z * dtSec;
            if (this.z <= 0) {
              this.z = 0;
              if (!this.knockedFlat && this.knockdownBounces === 0) {
                this.knockdownBounces = 1;
                this.vz = 112;
                this.vx *= 0.42;
                if (this.sprite.texture.frameTotal - 1 >= 24) this.playAnim('knockdown', true);
                else this.sprite.setFrame(ENEMY_FRAMES.knockdown[0]);
                this.onGroundImpact?.(this.worldX, this.groundY, true);
              } else {
                this.vz = 0;
                this.knockedFlat = true;
                this.sprite.setFrame(ENEMY_FRAMES.knockdown[0]);
                this.vx = 0;
                this.onGroundImpact?.(this.worldX, this.groundY, false);
              }
            }
          }

          if (this.defeatBurstStage < 4 && this.defeatElapsedMs >= 1000) {
            this.defeatBurstStage = 4;
            this.onDefeatBurst?.(this, 4);
          } else if (this.defeatBurstStage < 5 && this.defeatElapsedMs >= 1220) {
            this.defeatBurstStage = 5;
            this.onDefeatBurst?.(this, 5);
          }

          if (this.defeatElapsedMs >= 1150) {
            const fade = Math.max(0, 1 - (this.defeatElapsedMs - 1150) / 400);
            const blink = Math.floor(this.defeatElapsedMs / 48) % 2 === 0 ? 0.35 : 1;
            this.sprite.setAlpha(fade * blink);
            this.shadow.setAlpha(fade * 0.7);
          }
        }

        if (this.defeatElapsedMs >= 1550) {
          this.jitterOffsetX = 0;
          this.dead = true;
          this.destroy();
          return;
        }
        this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX - 36, lockMaxX + 36);
        return;
      }

      // Normal enemy visible fall, bounce, flat impact shudder, and smooth blink-dissolve (~780ms)
      this.deathTimerMs -= realDtMs;
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.08, dtSec);
      if (this.z > 0 || this.vz > 0) {
        this.z += this.vz * dtSec;
        this.vz -= ENEMY_GRAVITY_Z * dtSec;
        if (this.z <= 0) {
          this.z = 0;
          if (!this.knockedFlat && this.knockdownBounces === 0) {
            this.knockdownBounces = 1;
            this.vz = 104;
            this.vx *= 0.42;
            if (this.sprite.texture.frameTotal - 1 >= 24) this.playAnim('knockdown', true);
            else this.sprite.setFrame(ENEMY_FRAMES.knockdown[0]);
            this.triggerSquash(1.15, 0.85, 120);
            for (let s = 0; s < 2; s++) {
              const sd = this.scene.add
                .rectangle(
                  Math.round(this.worldX - Math.sign(this.vx || this.facing) * (6 + s * 6)),
                  Math.round(this.groundY - 2),
                  6,
                  3,
                  0xdbe4f5,
                  0.56
                )
                .setDepth(this.groundY - 0.3);
              this.scene.tweens.add({
                targets: sd,
                x: Math.round(sd.x - Math.sign(this.vx || this.facing) * 14),
                alpha: 0,
                duration: 180,
                onComplete: () => sd.destroy()
              });
            }
            this.onGroundImpact?.(this.worldX, this.groundY, true);
          } else {
            this.vz = 0;
            this.knockedFlat = true;
            this.normalShudderMs = 150;
            this.sprite.setFrame(ENEMY_FRAMES.knockdown[0]);
            this.vx = 0;
            this.onGroundImpact?.(this.worldX, this.groundY, false);
          }
        }
      }
      if (this.normalShudderMs > 0) {
        this.normalShudderMs = Math.max(0, this.normalShudderMs - realDtMs);
        this.jitterOffsetX = this.normalShudderMs > 0 ? (Math.floor(this.normalShudderMs / 28) % 2 === 0 ? 2 : -2) : 0;
      }
      if (this.deathTimerMs < 360) {
        const fade = Math.max(0, this.deathTimerMs / 360);
        const blink = Math.floor(this.deathTimerMs / 45) % 2 === 0 ? 0.25 : 1;
        this.sprite.setAlpha(fade * blink);
        this.shadow.setAlpha(fade * 0.7);
      }
      if (this.deathTimerMs <= 0) {
        this.jitterOffsetX = 0;
        this.dead = true;
        this.destroy();
        return;
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX - 36, lockMaxX + 36);
      return;
    }

    if (this.state === 'grappled') {
      if (this.isThrowHoisted) {
        this.jitterOffsetX = 0;
      } else if (this.grappledHitMs > 0) {
        this.grappledHitMs = Math.max(0, this.grappledHitMs - dtMs);
        this.jitterOffsetX = Math.floor(this.grappledHitMs / 32) % 2 === 0 ? 2 : -2;
        if (this.grappledHitMs === 0 && this.hasGrappleV4Sprites()) {
          this.playAnim('grappled', true);
        }
      } else {
        this.grappleStrugglePhase += dtSec;
        this.jitterOffsetX = Math.round(Math.sin(this.grappleStrugglePhase * 11) * 1);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX, lockMaxX);
      return;
    }

    if (this.grappleBreakMs > 0) {
      this.grappleBreakMs = Math.max(0, this.grappleBreakMs - dtMs);
      if (this.state === 'idle' && this.grappleBreakMs > 0) {
        this.stateTimerMs -= dtMs;
        this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX, lockMaxX);
        return;
      }
    }

    if (this.state === 'thrown') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      this.z += this.vz * dtSec;
      this.vz -= 930 * dtSec;
      this.thrownEchoAccumMs += dtMs;
      if (this.thrownEchoAccumMs >= 48) {
        this.thrownEchoAccumMs = 0;
        const echo = this.scene.add.sprite(
          this.sprite.x,
          this.sprite.y,
          this.def.textureKey,
          this.sprite.frame?.name ?? ENEMY_FRAMES.knockdown[0]
        );
        echo.setOrigin(0.5, this.sizeProfile.footAnchorY / this.sizeProfile.frameHeight);
        echo.setFlipX(this.sprite.flipX);
        echo.setScale(this.sprite.scaleX, this.sprite.scaleY);
        echo.setAngle(this.sprite.angle);
        echo.setTint(this.throwHitSet.size > 0 ? 0xffcf44 : 0x48e0f0);
        echo.setAlpha(0.36);
        echo.setDepth(this.groundY - 0.5);
        this.scene.tweens.add({
          targets: echo,
          alpha: 0,
          duration: 150,
          onComplete: () => echo.destroy()
        });
        // Batch 09 P93: throwImpactSpec airborne wind-cut chevrons
        if (visualFlags.get('throwImpactSpec') === 'bowling_shock') {
          const dir = this.vx >= 0 ? 1 : -1;
          const cx = Math.round(this.worldX + dir * 24);
          const cy = Math.round(this.groundY - this.z - 28);
          const cut = this.scene.add
            .rectangle(cx, cy, 4, 24, 0x48e0f0, 0.78)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(this.groundY + 2);
          this.scene.tweens.add({ targets: cut, scaleY: 1.5, alpha: 0, duration: 130, onComplete: () => cut.destroy() });
        }
      }
      this.checkWallRebound(lockMinX, lockMaxX);
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 92;
        this.vx *= 0.35;
        this.knockdownBounces = 1;
        this.sprite.setAngle(0);
        const throwSpec = visualFlags.get('throwImpactSpec');
        if (throwSpec === 'bowling_shock') {
          const ring = this.scene.add
            .ellipse(Math.round(this.worldX), Math.round(this.groundY + 2), 34, 10, 0xffcf44, 0.16)
            .setStrokeStyle(2, 0xffcf44, 0.92)
            .setDepth(this.groundY - 0.1);
          this.scene.tweens.add({ targets: ring, scaleX: 2.3, scaleY: 1.9, alpha: 0, duration: 240, onComplete: () => ring.destroy() });
        } else if (throwSpec === 'skid_furrow') {
          const dir = Math.sign(this.vx || this.facing);
          for (let s = 0; s < 3; s++) {
            const puf = this.scene.add
              .rectangle(Math.round(this.worldX - dir * (s * 8)), Math.round(this.groundY - 1), 10, 3, s === 0 ? 0xffcf44 : 0xdbe4f5, 0.72)
              .setDepth(this.groundY - 0.1);
            this.scene.tweens.add({ targets: puf, x: puf.x - dir * 18, y: puf.y - 6, alpha: 0, duration: 220, onComplete: () => puf.destroy() });
          }
        }
        this.onGroundImpact?.(this.worldX, this.groundY, true);
        if (this.hp <= 0) {
          this.state = 'dying';
          this.deathTimerMs = 520;
        } else {
          this.state = 'knockdown';
          this.stateTimerMs = 540;
        }
        this.knockedFlat = false;
        // End the looping tumble before the flat pose takes ownership.
        if (this.hasThrownTumbleV4Sprites()) this.sprite.stop();
        this.sprite.setFrame(ENEMY_FRAMES.knockdown[0]);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 16, lockMaxX - 16);
      return;
    }

    if (this.state === 'knockdown') {
      this.stateTimerMs -= dtMs;
      if (this.wallBounceJuggleWindowMs > 0) {
        this.wallBounceJuggleWindowMs = Math.max(0, this.wallBounceJuggleWindowMs - dtMs);
      }
      if (this.knockedFlat && this.otgGraceMs > 0) {
        this.otgGraceMs = Math.max(0, this.otgGraceMs - dtMs);
      }
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(this.z > 0 ? 0.55 : 0.08, dtSec);
      if (this.z > 0 || this.vz > 0) {
        this.z += this.vz * dtSec;
        this.vz -= ENEMY_GRAVITY_Z * dtSec;
        this.checkWallRebound(lockMinX, lockMaxX);
        if (this.z <= 0) {
          this.z = 0;
          if (!this.knockedFlat && this.knockdownBounces === 0) {
            this.knockdownBounces = 1;
            this.vz = 104;
            this.vx *= 0.42;
            if (this.sprite.texture.frameTotal - 1 >= 24) this.playAnim('knockdown', true);
            else this.sprite.setFrame(ENEMY_FRAMES.knockdown[0]);
            this.triggerSquash(1.15, 0.85, 120);
            for (let s = 0; s < 2; s++) {
              const sd = this.scene.add
                .rectangle(
                  Math.round(this.worldX - Math.sign(this.vx || this.facing) * (6 + s * 6)),
                  Math.round(this.groundY - 2),
                  6,
                  3,
                  0xdbe4f5,
                  0.56
                )
                .setDepth(this.groundY - 0.3);
              this.scene.tweens.add({
                targets: sd,
                x: Math.round(sd.x - Math.sign(this.vx || this.facing) * 14),
                alpha: 0,
                duration: 180,
                onComplete: () => sd.destroy()
              });
            }
            this.onGroundImpact?.(this.worldX, this.groundY, true);
          } else {
            this.vz = 0;
            this.knockedFlat = true;
            this.sprite.setFrame(ENEMY_FRAMES.knockdown[0]);
            this.vx = 0;
            this.onGroundImpact?.(this.worldX, this.groundY, false);
          }
        }
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.knockedFlat = false;
        this.wallBounceJuggleWindowMs = 0;
        this.wallJuggleCount = 0;
        this.otgGraceMs = 0;
        this.getUpRiseMs = 160;
        this.playAnim('idle', true);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 16, lockMaxX - 16);
      return;
    }

    if (this.state === 'hurt' || this.state === 'guard') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.05, dtSec);
      if (this.state === 'guard' && this.hitFlashMs <= 0) {
        // Subtle metallic guard sheen so player reads forearm/shield block immediately
        this.sprite.setTint(0x99d6ff);
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        if (this.sizeProfile.sizeClass === 'colossus') {
          this.superArmor = this.sizeProfile.superArmorHits;
        }
        if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
        else this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        this.playAnim('idle', true);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 16, lockMaxX - 16);
      return;
    }

    if (this.state === 'roar') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.08, dtSec);
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.playAnim('idle', true);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 16, lockMaxX - 16);
      return;
    }

    if (this.state === 'teleport') {
      this.stateTimerMs -= dtMs;
      this.sprite.setAlpha(Math.max(0.1, this.stateTimerMs / 350));
      if (this.stateTimerMs <= 0) {
        this.sprite.setAlpha(1);
        const minSafeX = lockMinX + 64;
        const maxSafeX = Math.max(minSafeX + 40, lockMaxX - 64);
        let newX = minSafeX + Math.random() * (maxSafeX - minSafeX);
        if (target && Math.abs(newX - target.worldX) < 110) {
          // Enforce safe minimum separation from player so J.K. never teleports directly onto hero's face
          const leftSpot = Math.max(minSafeX, target.worldX - 150);
          const rightSpot = Math.min(maxSafeX, target.worldX + 150);
          newX = Math.abs(leftSpot - target.worldX) >= Math.abs(rightSpot - target.worldX) ? leftSpot : rightSpot;
        }
        this.worldX = newX;
        this.groundY = walkMinY + 20 + Math.random() * (walkMaxY - walkMinY - 40);
        this.attackCooldownMs = Math.max(this.attackCooldownMs, this.effectiveCooldown(680));
        if (this.pendingRoarMs > 0) {
          const roarMs = this.pendingRoarMs;
          this.pendingRoarMs = 0;
          this.state = 'idle';
          this.playRoar(roarMs);
        } else {
          this.state = 'idle';
          this.playAnim('idle', true);
        }
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 18, lockMaxX - 18);
      return;
    }

    if (this.state === 'enter') {
      this.stateTimerMs -= dtMs;
      const centerX = (lockMinX + lockMaxX) * 0.5;
      const dir = this.worldX < centerX ? 1 : -1;
      this.facing = dir;
      this.worldX += dir * this.def.walkSpeedX * 1.15 * dtSec;
      this.playAnim('walk', true);
      if (this.stateTimerMs <= 0 && this.worldX >= lockMinX + 28 && this.worldX <= lockMaxX - 28) {
        if (this.def.isBoss && !this.introRoarDone && this.playRoar(380)) {
          this.introRoarDone = true;
        } else {
          this.state = 'idle';
          this.playAnim('idle', true);
        }
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX - 64, lockMaxX + 64);
      return;
    }

    if (!target) {
      this.clearTelegraphGlint();
      this.playAnim('idle', true);
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 16, lockMaxX - 16);
      return;
    }

    const dx = target.worldX - this.worldX;
    const dy = target.groundY - this.groundY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (this.state === 'windup') {
      this.stateTimerMs -= dtMs;
      this.facing = dx >= 0 ? 1 : -1;

      // Non-obscuring modern-retro telegraph: subtle warm MULTIPLY pulse + crisp 4-point arcade star glint!
      const telegraphColor =
        this.plannedMove === 'charge'
          ? 0xff5252
          : this.plannedMove === 'slam' || this.plannedMove === 'jk_meteor'
            ? (this.def.role === 'boss_jk' ? 0xd884ff : 0xff7033)
            : this.def.role === 'boss_jk'
              ? 0xd884ff
              : 0xffcf44;
      const multiplyPulse =
        this.plannedMove === 'charge'
          ? 0xffc0c0
          : this.def.role === 'boss_jk'
            ? 0xe9c4ff
            : 0xffe4a8;

      if (this.hitFlashMs <= 0) {
        if (Math.floor(this.stateTimerMs / 65) % 2 === 0) {
          this.sprite.setTint(multiplyPulse);
          this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        } else {
          if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
          else this.sprite.clearTint();
          this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        }
      }

      if (true) {
        this.updateTelegraphGlint(telegraphColor);
      }

      if (this.slamWarningRing) {
        this.slamWarningRing.setPosition(Math.round(this.worldX), Math.round(this.groundY));
        this.slamWarningRing.setAlpha(0.14 + 0.16 * Math.abs(Math.sin(this.scene.time.now * 0.018)));
      }

      if (this.stateTimerMs <= 0) {
        this.clearTelegraphGlint();
        if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
        else this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        this.attackHitDone = false;
        this.spellFired = false;
        this.slamFired = false;
        const phase = this.getBossPhase();

        if (this.plannedMove === 'jk_meteor') {
          this.clearSlamWarning();
          this.state = 'slam';
          this.stateTimerMs = 540;
          this.superArmor = this.getMaxSuperArmor();
          this.playAnim('attack2', false);
          callbacks.onJkMeteor(target.worldX, target.groundY);
        } else if (this.plannedMove === 'teleport') {
          this.clearSlamWarning();
          this.state = 'teleport';
          this.stateTimerMs = 340;
        } else if (this.plannedMove === 'slam') {
          this.state = 'slam';
          this.stateTimerMs = this.def.role === 'boss_yujiro' ? 620 : 580;
          if (this.def.isBoss) this.superArmor = Math.max(this.superArmor, this.getMaxSuperArmor());
          this.playAnim('attack2', false);
        } else if (this.plannedMove === 'charge') {
          this.clearSlamWarning();
          this.state = 'charge';
          if (this.def.isBoss) this.superArmor = Math.max(this.superArmor, this.getMaxSuperArmor());
          if (this.def.role === 'boss_baki') {
            this.stateTimerMs = 500;
            this.vx = this.facing * (phase === 3 ? 315 : 282);
            this.playAnim('attack2', false);
          } else if (this.def.role === 'boss_yujiro') {
            this.stateTimerMs = 580;
            this.vx = this.facing * 238;
            this.playAnim('attack1', false);
          } else if (this.def.role === 'boss_cone' || this.def.role === 'boss_sven') {
            this.stateTimerMs = 640;
            this.vx = this.facing * (phase === 3 ? 252 : 214);
            this.playAnim('attack1', false);
          } else if (this.def.role === 'midboss') {
            this.stateTimerMs = 500;
            this.vx = this.facing * 224;
            this.playAnim('attack1', false);
          } else {
            this.stateTimerMs = 420;
            this.vx = this.facing * 208;
            this.playAnim('attack2', false);
          }
        } else if (this.plannedMove === 'guard') {
          this.clearSlamWarning();
          this.state = 'guard';
          this.stateTimerMs = this.def.isBoss ? 480 : 600;
          if (this.def.isMidBoss && this.sprite.texture.frameTotal - 1 >= 16) {
            this.playAnim('guard', false);
          } else if (this.def.guardFrame !== undefined && this.sprite.texture.frameTotal - 1 > this.def.guardFrame) {
            this.sprite.stop();
            this.sprite.setFrame(this.def.guardFrame);
          } else {
            this.playAnim('guard', false);
          }
        } else if (this.plannedMove === 'attack2') {
          this.clearSlamWarning();
          this.state = 'attack2';
          if (this.def.role === 'boss_baki') {
            this.stateTimerMs = 380;
            this.vx = this.facing * 90;
          } else if (this.def.role === 'boss_jk') {
            this.stateTimerMs = 460;
          } else {
            this.stateTimerMs = 420;
          }
          this.strikeDuration = this.stateTimerMs;
          this.playAnim('attack2', false);
        } else {
          this.clearSlamWarning();
          this.state = 'attack1';
          this.stateTimerMs = this.def.role === 'boss_baki' ? 320 : this.def.isBoss ? 390 : 360;
          this.strikeDuration = this.stateTimerMs;
          this.playAnim('attack1', false);
        }
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 18, lockMaxX - 18);
      return;
    }

    if (this.state === 'attack1') {
      this.stateTimerMs -= dtMs;
      if (!this.attackHitDone && this.stateTimerMs < 200) {
        this.attackHitDone = true;
        callbacks.onMeleeHit(this, this.def.attackDamage, this.def.attackRangeX, this.def.isBoss);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        if (this.bossPoiseBurstMs <= 0) {
          this.superArmor = this.sizeProfile.sizeClass === 'colossus' ? this.sizeProfile.superArmorHits : 0;
        }
        this.attackCooldownMs = this.effectiveCooldown(this.def.attackCooldownMs);
        this.playAnim('idle', true);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 16, lockMaxX - 16);
      return;
    }

    if (this.state === 'attack2') {
      this.stateTimerMs -= dtMs;
      if (this.def.role === 'boss_baki') {
        this.worldX += this.vx * dtSec;
        this.vx *= Math.pow(0.08, dtSec);
        if (!this.attackHitDone && this.stateTimerMs < 220) {
          this.attackHitDone = true;
          callbacks.onMeleeHit(this, this.def.attackDamage + 2, this.def.attackRangeX + 14, true);
        }
      } else if ((this.def.role === 'caster' || this.def.role === 'boss_jk') && !this.spellFired && this.stateTimerMs < 240) {
        this.spellFired = true;
        callbacks.onCastProjectile(this, this.def.role === 'boss_jk' && this.jkPhase2Triggered);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.vx = 0;
        this.attackCooldownMs = this.effectiveCooldown(this.def.attackCooldownMs);
        this.playAnim('idle', true);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 16, lockMaxX - 16);
      return;
    }

    if (this.state === 'charge') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      if ((this.def.role === 'boss_baki' || this.def.role === 'boss_yujiro') && !false) {
        this.afterimageAccum += dtMs;
        if (this.afterimageAccum >= 52) {
          this.afterimageAccum = 0;
          const ghost = this.scene.add.sprite(this.sprite.x, this.sprite.y, this.def.textureKey, this.sprite.frame.name);
          ghost.setOrigin(0.5, this.sizeProfile.footAnchorY / this.sizeProfile.frameHeight);
          ghost.setFlipX(this.sprite.flipX);
          ghost.setTint(this.def.role === 'boss_yujiro' ? 0xef4444 : 0xf97316);
          ghost.setAlpha(0.45);
          ghost.setDepth(this.groundY - 0.5);
          this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 190, onComplete: () => ghost.destroy() });
        }
      }
      const inFront = (target.worldX - this.worldX) * this.facing >= -16;
      if (!this.attackHitDone && inFront && absX < this.def.attackRangeX * 0.9 && absY < this.sizeProfile.meleeDepthToleranceY) {
        this.attackHitDone = true;
        callbacks.onMeleeHit(this, this.def.attackDamage + 3, this.def.attackRangeX, true);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.vx = 0;
        if (this.bossPoiseBurstMs <= 0) {
          this.superArmor = this.sizeProfile.sizeClass === 'colossus' ? this.sizeProfile.superArmorHits : 0;
        }
        this.attackCooldownMs = this.effectiveCooldown(this.def.attackCooldownMs * 0.92);
        this.playAnim('idle', true);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 20, lockMaxX - 20);
      return;
    }

    if (this.state === 'slam') {
      this.stateTimerMs -= dtMs;
      if (this.slamWarningRing) {
        this.slamWarningRing.setPosition(Math.round(this.worldX), Math.round(this.groundY));
        this.slamWarningRing.setAlpha(0.16 + 0.18 * Math.abs(Math.sin(this.scene.time.now * 0.022)));
      }
      // Handle dramatic sky-drop landing (used by Yujiro Hanma!)
      if (this.z > 0) {
        this.z += this.vz * dtSec;
        this.vz -= 1020 * dtSec;
        if (this.z <= 0) {
          this.z = 0;
          this.vz = 0;
          this.clearSlamWarning();
          this.triggerSquash(1.15, 0.85, 125);
          this.onGroundImpact?.(this.worldX, this.groundY, true);
          if (!this.slamFired) {
            this.slamFired = true;
            callbacks.onBossSlam(this, this.def.role === 'boss_yujiro' ? 0xef4444 : 0xf97316);
          }
          this.stateTimerMs = Math.min(this.stateTimerMs, 280);
        }
      } else if (!this.slamFired && this.stateTimerMs < 280) {
        this.slamFired = true;
        this.clearSlamWarning();
        if (this.def.role === 'boss_sven') callbacks.onBossSlam(this, 0x38bdf8);
        else if (this.def.role === 'boss_cone') callbacks.onBossSlam(this, 0xf97316);
        else if (this.def.role === 'boss_yujiro') callbacks.onBossSlam(this, 0xef4444);
      }
      if (this.stateTimerMs <= 0 && this.z <= 0) {
        this.clearSlamWarning();
        if (this.bossPoiseBurstMs <= 0) {
          this.superArmor = this.sizeProfile.sizeClass === 'colossus' ? this.sizeProfile.superArmorHits : 0;
        }
        this.attackCooldownMs = this.effectiveCooldown(this.def.role === 'boss_yujiro' ? 920 : 1120);
        if (this.pendingRoarMs > 0) {
          const roarMs = this.pendingRoarMs;
          this.pendingRoarMs = 0;
          this.state = 'idle';
          this.playRoar(roarMs);
        } else {
          this.state = 'idle';
          this.playAnim('idle', true);
        }
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 20, lockMaxX - 20);
      return;
    }

    // Tactical flank slot pacing (persistent flankSign flips only at arena edges to eliminate magnet oscillation!)
    this.facing = dx >= 0 ? 1 : -1;
    if (!canTakeAttackSlot && !this.def.isBoss) {
      if (this.flankSign === -1 && target.worldX - 96 < lockMinX + 36) this.flankSign = 1;
      else if (this.flankSign === 1 && target.worldX + 96 > lockMaxX - 36) this.flankSign = -1;
      const waitSide = this.flankSign;
      this.moveToward(target.worldX + waitSide * 96, target.groundY + (waitSide === 1 ? 30 : -30), 0.62, dtSec);
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 18, lockMaxX - 18);
      return;
    }

    const inMelee = absX <= this.def.attackRangeX && absY <= this.sizeProfile.meleeDepthToleranceY;
    const ranged = this.def.role === 'caster' || this.def.role === 'boss_jk';
    const visible = !sharedView ||
      (this.worldX >= sharedView.scrollX && this.worldX <= sharedView.scrollX + sharedView.viewWidth);
    const inSpellRange =
      ranged && visible &&
      absX >= 84 &&
      absX <= 280 &&
      absY <= 32;
    const inChargeRange =
      (this.def.role === 'rusher' ||
        this.def.role === 'midboss' ||
        this.def.role === 'boss_cone' ||
        this.def.role === 'boss_sven' ||
        this.def.role === 'boss_baki' ||
        this.def.role === 'boss_yujiro') &&
      absX >= 80 &&
      absX <= 235 &&
      absY <= this.sizeProfile.meleeDepthToleranceY + 4;

    if (this.attackCooldownMs <= 0 && (inMelee || inSpellRange || inChargeRange)) {
      this.plannedMove = this.chooseNextMove(absX, inMelee, inSpellRange, inChargeRange);
      this.state = 'windup';
      const isHard = this.difficulty === 'hard';
      // Fair readable windup windows (#163 Sec 3B #3): slam 460/390, charge 360/300, grunt melee 240/200!
      if (this.plannedMove === 'slam') {
        this.stateTimerMs = isHard ? 390 : 460;
        if (this.def.isBoss) this.superArmor = Math.max(this.superArmor, this.getMaxSuperArmor());
        const slamColor =
          this.def.role === 'boss_sven' ? 0x38bdf8 : this.def.role === 'boss_yujiro' ? 0xef4444 : 0xf97316;
        this.showSlamWarning(slamColor);
      } else if (this.plannedMove === 'jk_meteor') {
        this.stateTimerMs = isHard ? 300 : 360;
        this.superArmor = Math.max(this.superArmor, this.getMaxSuperArmor());
      } else if (this.plannedMove === 'charge') {
        this.stateTimerMs = isHard ? 300 : 360;
        if (this.def.isBoss) this.superArmor = Math.max(this.superArmor, this.getMaxSuperArmor());
      } else {
        this.stateTimerMs = this.def.isBoss ? (isHard ? 210 : 250) : (isHard ? 200 : 240);
      }
      // Heavy grunts get brief 1-hit poise during windup
      if (this.sizeProfile.sizeClass === 'heavy' && !this.def.isBoss) {
        this.superArmor = this.sizeProfile.superArmorHits;
      }
      if (this.scene.anims.exists(`${this.def.textureKey}:windup`)) {
        this.playAnim('windup', false);
      } else {
        this.playAnim('idle', true);
      }
      this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 18, lockMaxX - 18);
      return;
    }

    const desiredOffset = ranged ? 152 : Math.max(36, this.def.attackRangeX - 10);
    const side = this.worldX >= target.worldX ? 1 : -1;
    const supportSpreadY = this.duoRole === 'support' ? (this.flankSign * 26) : 0;
    let goalX = target.worldX + side * desiredOffset;
    if (ranged && sharedView) {
      // Opposite casters can otherwise keep retreating beyond both players'
      // reach. Limit the walking goal, leaving throws and arena walls intact.
      const { scrollX, viewWidth } = sharedView;
      goalX = Math.max(scrollX + 18, Math.min(scrollX + viewWidth - 18, goalX));
    }
    this.moveToward(goalX, target.groundY + supportSpreadY, this.duoRole === 'support' ? 0.78 : 1.0, dtSec);
    this.syncVisuals(dtSec, walkMinY, walkMaxY, lockMinX + 18, lockMaxX - 18);
  }

  private moveToward(goalX: number, goalY: number, speedFactor: number, dtSec: number): void {
    const mx = goalX - this.worldX;
    const my = goalY - this.groundY;
    const dist = Math.hypot(mx, my);
    if (dist < 6) {
      this.state = 'idle';
      this.playAnim('idle', true);
      return;
    }
    this.state = 'walk';
    this.playAnim('walk', true);
    this.worldX += (mx / dist) * this.def.walkSpeedX * speedFactor * dtSec;
    this.groundY += (my / dist) * this.def.walkSpeedY * speedFactor * dtSec;
  }

  private sampleMotion(): motion.Pose | undefined {
    const total = this.sprite.texture.frameTotal - 1;
    const boss = this.def.isBoss && !this.def.isMidBoss;
    if (this.state === 'walk' || this.state === 'enter') {
      if (total < 16 || this.def.role === 'boss_jk' || this.def.type === 'blackmage') return;
      const seq = boss ? (total >= 48 ? BOSS_V4_FRAMES.walk : BOSS_EXTENDED_FRAMES.walk) : ENEMY_EXTENDED_FRAMES.walk;
      const gait = motion.enemyStride(this.stridePhase, (this.worldX - this.prevWorldX) * this.facing,
        this.groundY - this.prevGroundY, BOSS_STRIDE_PX[this.def.type] ?? this.sizeProfile.strideCyclePx, seq);
      this.stridePhase = gait.phase;
      return { frame: gait.frame, x: 0 };
    }
    if (this.state === 'attack1' || this.state === 'attack2') {
      const threshold = this.state === 'attack1' ? 200 : this.def.role === 'boss_baki' ? 220 : 240;
      if (total < (boss ? 48 : 24)) {
        if (total < 16) return;
        return motion.compactStrike(this.stateTimerMs, this.strikeDuration, threshold, boss, this.state === 'attack2');
      }
      const seq = (boss ? BOSS_V4_FRAMES : ENEMY_V4_FRAMES)[this.state];
      return motion.enemyStrike(seq, this.stateTimerMs, this.strikeDuration, threshold);
    }
    if (boss) return;
    if (this.state === 'knockdown' && total >= 30 && !this.wallBouncedThisFall) {
      return motion.fallPose(false, this.z, this.vz, this.knockdownBounces > 0, this.stateTimerMs);
    }
    if (total >= 36) {
      if (this.state === 'grappled' && this.isThrowHoisted) {
        return { frame: this.z < 29 ? 27 : 35, x: 0 };
      }
      if (this.state === 'thrown') {
        if (!this.wallBouncedThisFall && this.flightDuration > 0) {
          const progress = (920 - this.stateTimerMs) / (this.flightDuration * 1000);
          return { frame: motion.tumbleFrame(progress), x: 0 };
        }
        if (this.wallBouncedThisFall) {
          return { frame: this.vz > 60 ? 34 : 23, x: 0 };
        }
      }
    }
  }

  private syncVisuals(dtSec: number, walkMinY: number, walkMaxY: number, minX: number, maxX: number): void {
    if (this.dead || !this.sprite?.active || !this.sprite.anims) return;
    // Safety gravity decay prevents any non-aerial state from ever levitating permanently
    if (
      this.z > 0 &&
      this.state !== 'dying' &&
      this.state !== 'thrown' &&
      this.state !== 'knockdown' &&
      this.state !== 'slam' &&
      !(this.state === 'grappled' && this.isThrowHoisted)
    ) {
      this.vz -= ENEMY_GRAVITY_Z * dtSec;
      this.z = Math.max(0, this.z + this.vz * dtSec);
      if (this.z === 0) this.vz = 0;
    }
    this.worldX = Math.max(minX, Math.min(maxX, this.worldX));
    this.groundY = Math.max(walkMinY, Math.min(walkMaxY, this.groundY));

    // Velocity-coupled stride lock calibrated for 8f 3/4 enemy & boss walks (#167 Sec 2)
    if ((this.state === 'walk' || this.state === 'enter') && dtSec > 0.0001) {
      const dx = this.worldX - this.prevWorldX;
      const dy = this.groundY - this.prevGroundY;
      const effSpeed = Math.hypot(dx, dy * 1.35) / dtSec;
      const stridePx = BOSS_STRIDE_PX[this.def.type] ?? this.sizeProfile.strideCyclePx;
      const walkAnimFrames = this.scene.anims.get(`${this.def.textureKey}:walk`)?.frames.length ?? 8;
      const baseFps = this.sprite.anims.currentAnim?.frameRate || 10;
      const targetFps = (effSpeed / Math.max(1, stridePx)) * walkAnimFrames;
      this.sprite.anims.timeScale = Phaser.Math.Clamp(targetFps / baseFps, 0.55, 1.5);
    } else {
      this.sprite.anims.timeScale = 1;
    }
    const pose = this.sampleMotion();
    if (pose) {
      this.sprite.anims.timeScale = 0;
      this.sprite.setFrame(pose.frame);
    }
    this.prevWorldX = this.worldX;
    this.prevGroundY = this.groundY;

    const rx = Math.round(this.worldX);
    const ry = Math.round(this.groundY);
    this.shadow.setPosition(rx, ry + 2);
    const sc = Math.max(0.45, 1 - this.z / 165);
    this.shadow.setScale(this.shadowBaseScaleX * sc, this.shadowBaseScaleY * sc);
    this.shadow.setDepth(this.groundY - 1);

    // Gentle hover bob for Empress J.K. Scowling & floating Retcon Mage!
    const hover =
      this.state !== 'dying' && this.state !== 'knockdown'
        ? this.def.role === 'boss_jk'
          ? Math.round(Math.sin(this.scene.time.now * 0.006) * 4) + 6
          : this.def.type === 'blackmage'
            ? Math.round(Math.sin(this.scene.time.now * 0.007) * 2) + 2
            : 0
        : 0;
    this.sprite.setPosition(rx + this.jitterOffsetX + (pose?.x ?? 0) * this.facing, Math.round(this.groundY - this.z - hover));
    this.sprite.setFlipX(this.facing === -1);
    this.sprite.setDepth(this.state === 'grappled' ? this.groundY - 0.35 : this.groundY);

    // Productized P14 + P29: use hand-drawn 4f hurdled somersault on 36f V4 sheets, rigid spin fallback otherwise
    const isTumbleState =
      this.state === 'knockdown' || this.state === 'thrown' || this.defeatSubPhase === 'normal_fall';
    if (pose?.tilt !== undefined) {
      this.sprite.setAngle(pose.tilt * this.facing);
    } else if (this.state === 'thrown') {
      if (this.hasThrownTumbleV4Sprites()) {
        this.sprite.setAngle(0);
      } else {
        this.sprite.setAngle(Phaser.Math.Clamp(-this.vz * 0.08, -22, 22) * this.facing);
      }
    } else if (isTumbleState && this.z > 2 && !this.isThrowHoisted) {
      this.sprite.setAngle(Phaser.Math.Clamp(-this.vz * 0.055, -14, 12) * this.facing);
    } else if (this.sprite.angle !== 0) {
      this.sprite.setAngle(0);
    }

    // Single composed scale pass: P05 squash-stretch -> P14 get-up rise -> P13 boss-only very subtle breathing
    const ds = this.sizeProfile.displayScale;
    if (this.getUpRiseMs > 0) this.getUpRiseMs = Math.max(0, this.getUpRiseMs - dtSec * 1000);
    if (this.squashMs > 0) {
      this.squashMs = Math.max(0, this.squashMs - dtSec * 1000);
      const t = this.squashMs / this.squashDurMs;
      this.sprite.setScale(ds * (1 + (this.squashX - 1) * t), ds * (1 + (this.squashY - 1) * t));
    } else if (this.getUpRiseMs > 0 && this.state === 'idle') {
      const u = this.getUpRiseMs / 160;
      this.sprite.setScale(ds * (1 + 0.12 * u), ds * (1 - 0.2 * u));
    } else if (this.def.isBoss && this.state === 'idle' && this.z <= 0) {
      const wave = Math.sin(this.scene.time.now * 0.001 * 3.0 + this.breathPhaseOffset);
      this.sprite.setScale(ds * (1 - wave * 0.005), ds * (1 + wave * 0.009));
    } else if (Math.abs(this.sprite.scaleX - ds) > 0.001 || Math.abs(this.sprite.scaleY - ds) > 0.001) {
      this.sprite.setScale(ds, ds);
    }

    this.updateBossPhaseAura(dtSec * 1000);
    this.updateArmorAura();
    this.updateUnderfootPowerBar();
  }

  private updateUnderfootPowerBar(): void {
    const mode = visualFlags.get('enemyPowerDisplay');
    const hideAll = () => {
      if (this.underfootBg) this.underfootBg.setVisible(false);
      if (this.underfootFill) this.underfootFill.setVisible(false);
      for (let i = 0; i < this.underfootArmorPips.length; i++) {
        this.underfootArmorPips[i].setVisible(false);
      }
    };
    if (mode === 'off' || this.dead || this.state === 'dying') {
      hideAll();
      return;
    }
    const shouldShow =
      mode === 'underfoot_clean'
        ? this.hp < this.maxHp || this.isSuperArmorActive() || this.def.isBoss
        : this.hp < this.maxHp;
    if (!shouldShow) {
      hideAll();
      return;
    }

    const rx = Math.round(this.worldX);
    const by = Math.round(this.groundY + 7);
    const barW = this.def.isBoss ? 40 : mode === 'top_compact' ? 22 : 28;
    const barH = mode === 'top_compact' && !this.def.isBoss ? 2 : 3;

    if (!this.underfootBg) {
      this.underfootBg = this.scene.add
        .rectangle(rx, by, barW + 2, barH + 2, 0x05060e, 0.9)
        .setStrokeStyle(1, 0x3b4466, 0.95);
    }
    if (!this.underfootFill) {
      this.underfootFill = this.scene.add
        .rectangle(rx - barW * 0.5, by, barW, barH, 0xe63946, 0.98)
        .setOrigin(0, 0.5);
    }

    const colors = [0xe63946, 0xffd633, 0x3be07e, 0xc084fc];
    const bars = Math.max(1, this.def.bars);
    const maxBarHp = this.maxHp / bars;
    const barIdx = this.hp > 0 ? Math.min(bars - 1, Math.max(0, Math.floor((this.hp - 0.01) / maxBarHp))) : 0;
    const inBar = this.hp > 0 ? this.hp - barIdx * maxBarHp : 0;
    const frac = Math.max(0, Math.min(1, inBar / Math.max(1, maxBarHp)));
    const fillW = Math.max(this.hp > 0 ? 1 : 0, Math.round(barW * frac));

    this.underfootBg
      .setVisible(true)
      .setPosition(rx, by)
      .setSize(barW + 2, barH + 2)
      .setDepth(this.groundY + 0.15);
    this.underfootFill
      .setVisible(fillW > 0)
      .setPosition(Math.round(rx - barW * 0.5), by)
      .setSize(fillW, barH)
      .setFillStyle(colors[Math.min(3, barIdx)], 0.98)
      .setDepth(this.groundY + 0.16);

    const maxArmor = mode === 'underfoot_clean' ? Math.min(4, Math.max(0, Math.round(this.getMaxSuperArmor()))) : 0;
    if (maxArmor > 0) {
      while (this.underfootArmorPips.length < maxArmor) {
        const pip = this.scene.add
          .rectangle(rx, by + 4, 4, 2, 0x181d32, 0.95)
          .setStrokeStyle(1, 0x05060e, 0.9);
        this.underfootArmorPips.push(pip);
      }
      const totalW = maxArmor * 4 + (maxArmor - 1) * 2;
      const startX = Math.round(rx - totalW * 0.5 + 2);
      const armorActive = this.isSuperArmorActive();
      const curArmor = Math.max(0, Math.round(this.superArmor));
      for (let i = 0; i < this.underfootArmorPips.length; i++) {
        const pip = this.underfootArmorPips[i];
        if (i < maxArmor) {
          const filled = i < curArmor;
          pip
            .setVisible(true)
            .setPosition(startX + i * 6, by + 4)
            .setFillStyle(filled ? (armorActive ? 0x48e0f0 : 0xffcf44) : 0x181d32, 0.96)
            .setDepth(this.groundY + 0.17);
        } else {
          pip.setVisible(false);
        }
      }
    } else {
      for (let i = 0; i < this.underfootArmorPips.length; i++) {
        this.underfootArmorPips[i].setVisible(false);
      }
    }
  }

  private getBossAuraColor(): number {
    if (this.def.role === 'boss_yujiro') return 0xef4444;
    if (this.def.role === 'boss_sven') return 0x38bdf8;
    if (this.def.role === 'boss_jk') return 0xc084fc;
    return 0xf97316;
  }

  private updateBossPhaseAura(dtMs: number): void {
    if (!this.def.isBoss || this.dead || this.state === 'dying') {
      if (this.phaseRingGfx) this.phaseRingGfx.setVisible(false);
      return;
    }

    const phase = this.getBossPhase();
    const wrath = phase >= 2 || this.ogreUnleashed || this.jkPhase2Triggered;
    const auraCol = this.getBossAuraColor();

    if (phase > this.lastObservedBossPhase || (wrath && !this.lastObservedWrath)) {
      this.lastObservedBossPhase = phase;
      this.lastObservedWrath = wrath;
      const burst = this.scene.add
        .ellipse(
          Math.round(this.worldX),
          Math.round(this.groundY - 24),
          this.sizeProfile.shadowWidth + 24,
          this.sizeProfile.shadowWidth + 24,
          auraCol,
          0.2
        )
        .setStrokeStyle(2, auraCol, 0.92)
        .setDepth(this.groundY + 3);
      this.scene.tweens.add({
        targets: burst,
        scaleX: 2.2,
        scaleY: 2.2,
        alpha: 0,
        duration: 360,
        ease: 'Quad.easeOut',
        onComplete: () => burst.destroy()
      });
      // Batch 09 P95: bossPhaseSurge
      const surgeMode = visualFlags.get('bossPhaseSurge');
      if (surgeMode === 'wrath_pillar') {
        const pillar = this.scene.add
          .rectangle(Math.round(this.worldX), Math.round(this.groundY - 90), 42, 180, auraCol, 0.38)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(this.groundY + 2.5);
        this.scene.tweens.add({ targets: pillar, scaleX: 0.12, alpha: 0, duration: 420, ease: 'Quad.easeOut', onComplete: () => pillar.destroy() });
      } else if (surgeMode === 'crimson_shock') {
        const flash = this.scene.add
          .ellipse(Math.round(this.worldX), Math.round(this.groundY), 76, 22, 0x05060e, 0.45)
          .setStrokeStyle(3, auraCol, 0.95)
          .setDepth(this.groundY + 2.6);
        this.scene.tweens.add({ targets: flash, scaleX: 2.4, scaleY: 2.2, alpha: 0, duration: 280, onComplete: () => flash.destroy() });
        for (let e = 0; e < 8; e++) {
          const ex = Math.round(this.worldX + (e - 3.5) * 14);
          const sp = this.scene.add.rectangle(ex, Math.round(this.groundY - 8), 3, 5, e % 2 === 0 ? 0xffffff : auraCol, 0.95).setDepth(this.groundY + 3);
          this.scene.tweens.add({ targets: sp, y: sp.y - 54, alpha: 0, duration: 360, onComplete: () => sp.destroy() });
        }
      }
    }

    if (!wrath) {
      if (this.phaseRingGfx) this.phaseRingGfx.setVisible(false);
      return;
    }

    if (!this.phaseRingGfx) {
      this.phaseRingGfx = this.scene.add
        .ellipse(
          Math.round(this.worldX),
          Math.round(this.groundY + 2),
          this.sizeProfile.shadowWidth + 18,
          this.sizeProfile.shadowHeight + 8,
          auraCol,
          0.18
        )
        .setStrokeStyle(1.5, auraCol, 0.72);
    }
    const pulse = 0.5 + 0.5 * Math.sin(this.scene.time.now * 0.008);
    this.phaseRingGfx.setVisible(true);
    this.phaseRingGfx.setPosition(Math.round(this.worldX), Math.round(this.groundY + 2));
    this.phaseRingGfx.setScale(0.95 + pulse * 0.14, 0.95 + pulse * 0.14);
    this.phaseRingGfx.setAlpha(0.22 + pulse * 0.2);
    this.phaseRingGfx.setDepth(this.groundY - 0.82);

    this.phaseAuraAccumMs += dtMs;
    if (this.phaseAuraAccumMs >= 140) {
      this.phaseAuraAccumMs = 0;
      const ex = Math.round(this.worldX + (Math.random() - 0.5) * this.sizeProfile.shadowWidth);
      const ey = Math.round(this.groundY - 12 - Math.random() * (this.sizeProfile.targetHeightPx * 0.55));
      const ember = this.scene.add
        .rectangle(ex, ey, 2, 2, Math.random() < 0.3 ? 0xffffff : auraCol, 0.92)
        .setDepth(this.groundY + 1);
      this.scene.tweens.add({
        targets: ember,
        y: ey - 24,
        alpha: 0,
        duration: 280,
        ease: 'Quad.easeOut',
        onComplete: () => ember.destroy()
      });
    }
  }

  public destroy(): void {
    this.clearSlamWarning();
    this.clearTelegraphGlint();
    if (this.armorAuraRing) {
      this.armorAuraRing.destroy();
      this.armorAuraRing = null;
    }
    if (this.phaseRingGfx) {
      this.phaseRingGfx.destroy();
      this.phaseRingGfx = null;
    }
    this.underfootBg?.destroy();
    this.underfootBg = null;
    this.underfootFill?.destroy();
    this.underfootFill = null;
    for (let i = 0; i < this.underfootArmorPips.length; i++) {
      this.underfootArmorPips[i].destroy();
    }
    this.underfootArmorPips.length = 0;
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
