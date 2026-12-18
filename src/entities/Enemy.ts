import Phaser from 'phaser';
import { ENEMY_DEFS } from '../data/enemies';
import type { Difficulty, EnemyDef, EnemyType } from '../types/game';
import type { FighterEntity } from './Fighter';

export type EnemyState =
  | 'enter'
  | 'idle'
  | 'walk'
  | 'windup'
  | 'attack1'
  | 'attack2'
  | 'charge'
  | 'slam'
  | 'hurt'
  | 'grappled'
  | 'thrown'
  | 'knockdown'
  | 'dying';

export class EnemyEntity {
  public readonly scene: Phaser.Scene;
  public readonly def: EnemyDef;
  public readonly displayName: string;
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Ellipse;

  public worldX: number;
  public groundY: number;
  public z = 0;
  public vz = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = -1;

  public hp: number;
  public maxHp: number;
  public state: EnemyState = 'enter';
  public stateTimerMs = 0;
  public attackCooldownMs: number;
  public hitFlashMs = 0;
  public telegraphMs = 0;
  public attackHitDone = false;
  public spellFired = false;
  public slamFired = false;

  public throwOwner: 0 | 1 = 0;
  public throwHitSet = new Set<EnemyEntity>();

  public slotSide: 'left' | 'right' | null = null;
  public dead = false;
  private knockedFlat = false;
  private baseTint = 0xffffff;
  private deathTimerMs = 0;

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
    const pool = this.def.variants;
    this.displayName = nameOverride ?? pool[Math.floor(Math.random() * pool.length)];

    const hpMult = difficulty === 'hard' ? 1.25 : 1.0;
    this.maxHp = Math.round(this.def.maxHp * hpMult);
    this.hp = this.maxHp;

    this.worldX = x;
    this.groundY = groundY;
    this.attackCooldownMs = 450 + Math.random() * 500;

    if (this.def.tintVariants && this.def.tintVariants.length > 0) {
      this.baseTint = this.def.tintVariants[Math.floor(Math.random() * this.def.tintVariants.length)];
    }

    const shadowW = this.def.isBoss ? 36 : 22;
    this.shadow = scene.add.ellipse(Math.round(x), Math.round(groundY + 1), shadowW, 6, 0x05050a, 0.56);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY), this.def.textureKey, 0);
    this.sprite.setOrigin(0.5, this.def.footAnchorY / this.def.frameHeight);
    if (this.baseTint !== 0xffffff) {
      this.sprite.setTint(this.baseTint);
    }
    this.sprite.setDepth(groundY);
    this.playAnim('walk', true);
    this.stateTimerMs = 380;
  }

  public getBossPhase(): 1 | 2 | 3 {
    const ratio = this.hp / Math.max(1, this.maxHp);
    if (ratio > 0.66) return 1;
    if (ratio > 0.33) return 2;
    return 3;
  }

  public playAnim(suffix: string, ignoreIfPlaying = true): void {
    const key = `${this.def.textureKey}:${suffix}`;
    if (this.scene.anims.exists(key)) {
      this.sprite.play(key, ignoreIfPlaying);
    }
  }

  public takeDamage(dmg: number, dirFrom: 1 | -1, knockdown: boolean): boolean {
    if (this.dead || this.state === 'dying') return false;
    // Allow hits while hurt/idle/walk/windup/grappled; brief i-frames only when flat on ground
    if (this.state === 'knockdown' && this.knockedFlat) return false;

    this.hp = Math.max(0, this.hp - dmg);
    this.hitFlashMs = 110;
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.attackHitDone = true;

    if (this.hp <= 0) {
      this.state = 'dying';
      this.deathTimerMs = this.def.isBoss ? 1400 : 760;
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 92;
      this.vz = this.def.isBoss ? 185 : 150;
      this.z = Math.max(this.z, 2);
      this.knockedFlat = false;
      this.slotSide = null;
      this.playAnim('knockdown', false);
      return true;
    }

    // Boss armor resists casual flinch unless knockdown hit
    if (this.def.isBoss && !knockdown && (this.state === 'charge' || this.state === 'slam')) {
      return false;
    }

    if (knockdown && !this.def.isBoss) {
      this.state = 'knockdown';
      this.stateTimerMs = 880;
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 94;
      this.vz = 152;
      this.z = Math.max(this.z, 2);
      this.knockedFlat = false;
      this.slotSide = null;
      this.playAnim('knockdown', false);
    } else if (knockdown && this.def.isBoss) {
      this.state = 'hurt';
      this.stateTimerMs = 240;
      this.vx = dirFrom * 48;
      this.playAnim('hurt', false);
    } else {
      this.state = 'hurt';
      this.stateTimerMs = 260;
      this.vx = dirFrom * 32;
      this.playAnim('hurt', false);
    }
    return false;
  }

  public startGrappled(): void {
    this.state = 'grappled';
    this.vx = 0;
    this.vy = 0;
    this.slotSide = null;
    this.playAnim('hurt', false);
  }

  public releaseFromGrapple(): void {
    if (this.state === 'grappled') {
      this.state = 'idle';
      this.stateTimerMs = 150;
      this.playAnim('idle', true);
    }
  }

  public launchThrown(dir: 1 | -1, ownerIndex: 0 | 1, dmg: number): void {
    this.state = 'thrown';
    this.throwOwner = ownerIndex;
    this.throwHitSet.clear();
    this.facing = dir === 1 ? -1 : 1;
    this.vx = dir * 195;
    this.vz = 165;
    this.z = 12;
    this.hp = Math.max(0, this.hp - dmg);
    this.stateTimerMs = 950;
    this.knockedFlat = false;
    this.slotSide = null;
    this.playAnim('knockdown', false);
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
      onCastProjectile: (enemy: EnemyEntity) => void;
      onBossSlam: (enemy: EnemyEntity) => void;
    }
  ): void {
    if (this.dead) return;

    if (this.hitFlashMs > 0) {
      this.hitFlashMs -= dtMs;
      if (this.hitFlashMs <= 0) {
        if (this.baseTint !== 0xffffff) {
          this.sprite.setTint(this.baseTint);
        } else {
          this.sprite.clearTint();
        }
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    if (this.attackCooldownMs > 0) this.attackCooldownMs -= dtMs;

    // Handle airborne/thrown/dying physics
    if (this.state === 'dying') {
      this.deathTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.08, dtSec);
      if (this.z > 0 || this.vz > 0) {
        this.z += this.vz * dtSec;
        this.vz -= 640 * dtSec;
        if (this.z <= 0) {
          this.z = 0;
          this.vz = 0;
          this.knockedFlat = true;
          this.sprite.setFrame(23);
          this.vx = 0;
        }
      }
      // Classic Sega Genesis blinking KO fade-out!
      if (this.deathTimerMs < 460) {
        this.sprite.setAlpha(Math.floor(this.deathTimerMs / 45) % 2 === 0 ? 0.15 : 1);
      }
      if (this.deathTimerMs <= 0) {
        this.dead = true;
        this.destroy();
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX - 24, lockMaxX + 24);
      return;
    }

    if (this.state === 'grappled') {
      this.syncVisuals(walkMinY, walkMaxY, lockMinX, lockMaxX);
      return;
    }

    if (this.state === 'thrown') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      this.z += this.vz * dtSec;
      this.vz -= 620 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
        this.vx *= 0.2;
        if (this.hp <= 0) {
          this.state = 'dying';
          this.deathTimerMs = 520;
          this.knockedFlat = true;
        } else {
          this.state = 'knockdown';
          this.stateTimerMs = 520;
          this.knockedFlat = true;
        }
        this.sprite.setFrame(23);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 8, lockMaxX - 8);
      return;
    }

    if (this.state === 'knockdown') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.08, dtSec);
      if (this.z > 0 || this.vz > 0) {
        this.z += this.vz * dtSec;
        this.vz -= 640 * dtSec;
        if (this.z <= 0) {
          this.z = 0;
          this.vz = 0;
          this.knockedFlat = true;
          this.sprite.setFrame(23);
          this.vx = 0;
        }
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.knockedFlat = false;
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    if (this.state === 'hurt') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.05, dtSec);
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    if (this.state === 'enter') {
      this.stateTimerMs -= dtMs;
      const centerX = (lockMinX + lockMaxX) * 0.5;
      const dir = this.worldX < centerX ? 1 : -1;
      this.facing = dir;
      this.worldX += dir * this.def.walkSpeedX * 1.15 * dtSec;
      this.playAnim('walk', true);
      if (this.stateTimerMs <= 0 && this.worldX >= lockMinX + 18 && this.worldX <= lockMaxX - 18) {
        this.state = 'idle';
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX - 42, lockMaxX + 42);
      return;
    }

    if (!target) {
      this.playAnim('idle', true);
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    const dx = target.worldX - this.worldX;
    const dy = target.groundY - this.groundY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    // Pre-attack telegraph flash (fair classic arcade readability!)
    if (this.state === 'windup') {
      this.stateTimerMs -= dtMs;
      this.telegraphMs -= dtMs;
      this.facing = dx >= 0 ? 1 : -1;
      // Amber warning flash pulse
      if (Math.floor(this.stateTimerMs / 45) % 2 === 0) {
        this.sprite.setTint(0xffaa33);
        this.sprite.setTintMode(Phaser.TintModes.FILL);
      } else {
        this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }

      if (this.stateTimerMs <= 0) {
        this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
        this.attackHitDone = false;
        this.spellFired = false;
        this.slamFired = false;

        if (this.def.role === 'caster' && absX > 52) {
          this.state = 'attack2';
          this.stateTimerMs = 420;
          this.playAnim('attack2', false);
        } else if (this.def.role === 'boss_cone') {
          const phase = this.getBossPhase();
          const roll = Math.random();
          if (phase >= 3 && roll < 0.36) {
            this.state = 'slam';
            this.stateTimerMs = 620;
            this.playAnim('slam', false);
          } else if (phase >= 2 && roll < 0.68 && absX > 48) {
            this.state = 'charge';
            this.stateTimerMs = 680;
            this.vx = this.facing * (phase === 3 ? 172 : 145);
            this.playAnim('attack2', false);
          } else {
            this.state = 'attack1';
            this.stateTimerMs = 420;
            this.playAnim('attack1', false);
          }
        } else if (this.def.role === 'rusher' && absX > 46) {
          this.state = 'charge';
          this.stateTimerMs = 420;
          this.vx = this.facing * 135;
          this.playAnim('attack2', false);
        } else {
          this.state = 'attack1';
          this.stateTimerMs = 360;
          this.playAnim('attack1', false);
        }
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    if (this.state === 'attack1') {
      this.stateTimerMs -= dtMs;
      if (!this.attackHitDone && this.stateTimerMs < 210) {
        this.attackHitDone = true;
        callbacks.onMeleeHit(this, this.def.attackDamage, this.def.attackRangeX, this.def.isBoss);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.attackCooldownMs = this.def.attackCooldownMs * (this.def.isBoss && this.getBossPhase() === 3 ? 0.72 : 1);
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    if (this.state === 'attack2') {
      this.stateTimerMs -= dtMs;
      if (this.def.role === 'caster' && !this.spellFired && this.stateTimerMs < 220) {
        this.spellFired = true;
        callbacks.onCastProjectile(this);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.attackCooldownMs = this.def.attackCooldownMs;
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    if (this.state === 'charge') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      if (!this.attackHitDone && absX < this.def.attackRangeX * 0.9 && absY < 16) {
        this.attackHitDone = true;
        callbacks.onMeleeHit(this, this.def.attackDamage + 3, this.def.attackRangeX, true);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.vx = 0;
        this.attackCooldownMs = this.def.attackCooldownMs * 0.9;
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 14, lockMaxX - 14);
      return;
    }

    if (this.state === 'slam') {
      this.stateTimerMs -= dtMs;
      if (!this.slamFired && this.stateTimerMs < 280) {
        this.slamFired = true;
        callbacks.onBossSlam(this);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.attackCooldownMs = 1150;
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 14, lockMaxX - 14);
      return;
    }

    // Idle / Walk tactical positioning using SoR2 flank slots
    this.facing = dx >= 0 ? 1 : -1;

    if (!canTakeAttackSlot && !this.def.isBoss) {
      // Circle menacingly at mid distance so fights stay fair!
      const waitSide = this.worldX >= target.worldX ? 1 : -1;
      const goalX = target.worldX + waitSide * 86;
      const goalY = target.groundY + (waitSide === 1 ? 16 : -16);
      this.moveToward(goalX, goalY, 0.62, dtSec);
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 12, lockMaxX - 12);
      return;
    }

    // Decide to initiate attack
    const inMelee = absX <= this.def.attackRangeX && absY <= 13;
    const inSpellRange = this.def.role === 'caster' && absX >= 56 && absX <= 160 && absY <= 18;
    const inChargeRange = (this.def.role === 'rusher' || this.def.role === 'boss_cone') && absX >= 58 && absX <= 145 && absY <= 14;

    if (this.attackCooldownMs <= 0 && (inMelee || inSpellRange || inChargeRange)) {
      this.state = 'windup';
      this.stateTimerMs = this.def.isBoss ? 240 : 190;
      this.telegraphMs = this.stateTimerMs;
      this.playAnim('idle', true);
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 12, lockMaxX - 12);
      return;
    }

    const desiredOffset = this.def.role === 'caster' ? 92 : this.def.attackRangeX - 6;
    const side = this.worldX >= target.worldX ? 1 : -1;
    const goalX = target.worldX + side * desiredOffset;
    const goalY = target.groundY;
    this.moveToward(goalX, goalY, 1.0, dtSec);
    this.syncVisuals(walkMinY, walkMaxY, lockMinX + 12, lockMaxX - 12);
  }

  private moveToward(goalX: number, goalY: number, speedFactor: number, dtSec: number): void {
    const mx = goalX - this.worldX;
    const my = goalY - this.groundY;
    const dist = Math.hypot(mx, my);
    if (dist < 4) {
      this.state = 'idle';
      this.playAnim('idle', true);
      return;
    }
    this.state = 'walk';
    this.playAnim('walk', true);
    const nx = mx / dist;
    const ny = my / dist;
    this.worldX += nx * this.def.walkSpeedX * speedFactor * dtSec;
    this.groundY += ny * this.def.walkSpeedY * speedFactor * dtSec;
  }

  private syncVisuals(walkMinY: number, walkMaxY: number, minX: number, maxX: number): void {
    this.worldX = Math.max(minX, Math.min(maxX, this.worldX));
    this.groundY = Math.max(walkMinY, Math.min(walkMaxY, this.groundY));
    const rx = Math.round(this.worldX);
    const ry = Math.round(this.groundY);
    this.shadow.setPosition(rx, ry + 1);
    const sc = Math.max(0.45, 1 - this.z / 110);
    this.shadow.setScale(sc, sc);
    this.shadow.setDepth(this.groundY - 1);

    this.sprite.setPosition(rx, Math.round(this.groundY - this.z));
    this.sprite.setFlipX(this.facing === -1);
    this.sprite.setDepth(this.groundY);
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
