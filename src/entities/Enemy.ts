import Phaser from 'phaser';
import { ENEMY_DEFS } from '../data/enemies';
import type { Difficulty, EnemyDef, EnemyType } from '../types/game';
import type { FighterEntity } from './Fighter';

export type EnemyState =
  | 'enter'
  | 'idle'
  | 'walk'
  | 'windup'
  | 'guard'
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
  public attackHitDone = false;
  public spellFired = false;
  public slamFired = false;
  public jkPhase2Triggered = false;
  public scriptedInvincibleFloor = 0;
  private afterimageAccum = 0;

  public throwOwner: 0 | 1 = 0;
  public throwHitSet = new Set<EnemyEntity>();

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

    this.maxHp = Math.round(this.def.maxHp * (difficulty === 'hard' ? 1.25 : 1.0));
    this.hp = this.maxHp;

    this.worldX = x;
    this.groundY = groundY;
    this.attackCooldownMs = 450 + Math.random() * 520;

    if (this.def.tintVariants && this.def.tintVariants.length > 0) {
      this.baseTint = this.def.tintVariants[Math.floor(Math.random() * this.def.tintVariants.length)];
    }

    this.shadow = scene.add.ellipse(Math.round(x), Math.round(groundY + 1), this.def.isBoss ? 36 : 24, 6, 0x05050a, 0.56);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY), this.def.textureKey, 0);
    this.sprite.setOrigin(0.5, this.def.footAnchorY / this.def.frameHeight);
    if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
    this.sprite.setDepth(groundY);
    this.playAnim('walk', true);
    this.stateTimerMs = 360;
  }

  public startSkyDrop(startZ = 165): void {
    this.z = startZ;
    this.vz = -80;
    this.state = 'slam';
    this.stateTimerMs = 950;
    this.slamFired = false;
    this.playAnim('attack2', false);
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

  public takeDamage(dmg: number, dirFrom: 1 | -1, knockdown: boolean, canBreakBlock = false): { killed: boolean; blocked: boolean } {
    if (this.dead || this.state === 'dying' || this.state === 'teleport') return { killed: false, blocked: false };
    if (this.state === 'knockdown' && this.knockedFlat) return { killed: false, blocked: false };

    // Shield/forearm block behavior on heavy enemies (break with jump-kick/blitz/throw/flank!)
    const hitFromFront = (dirFrom === 1 && this.facing === -1) || (dirFrom === -1 && this.facing === 1);
    if (this.def.canBlock && this.state === 'guard' && hitFromFront && !canBreakBlock) {
      this.hp = Math.max(1, this.hp - Math.round(dmg * 0.15));
      this.vx = dirFrom * 16;
      return { killed: false, blocked: true };
    }

    const floorHp = this.scriptedInvincibleFloor > 0 ? Math.ceil(this.maxHp * this.scriptedInvincibleFloor) : 0;
    this.hp = Math.max(floorHp, this.hp - dmg);
    this.hitFlashMs = 105;
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.attackHitDone = true;

    if (this.hp <= 0) {
      this.state = 'dying';
      this.deathTimerMs = this.def.isFinalBoss ? 1900 : this.def.isBoss ? 1400 : 720;
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 92;
      this.vz = this.def.isBoss ? 185 : 150;
      this.z = Math.max(this.z, 2);
      this.knockedFlat = false;
      this.playAnim('knockdown', false);
      return { killed: true, blocked: false };
    }

    if (this.def.isBoss && !knockdown && (this.state === 'charge' || this.state === 'slam')) {
      return { killed: false, blocked: false };
    }

    if (knockdown && !this.def.isBoss) {
      this.state = 'knockdown';
      this.stateTimerMs = 820;
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 96;
      this.vz = 152;
      this.z = Math.max(this.z, 2);
      this.knockedFlat = false;
      this.playAnim('knockdown', false);
    } else if (knockdown && this.def.isBoss) {
      this.state = 'hurt';
      this.stateTimerMs = 220;
      this.vx = dirFrom * 44;
      this.playAnim('hurt', false);
    } else {
      this.state = 'hurt';
      this.stateTimerMs = 240;
      this.vx = dirFrom * 32;
      this.playAnim('hurt', false);
    }
    return { killed: false, blocked: false };
  }

  public startGrappled(): void {
    this.state = 'grappled';
    this.vx = 0;
    this.vy = 0;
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
    this.vx = dir * 200;
    this.vz = 168;
    this.z = 12;
    this.hp = Math.max(0, this.hp - dmg);
    this.stateTimerMs = 920;
    this.knockedFlat = false;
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
      onCastProjectile: (enemy: EnemyEntity, spread?: boolean) => void;
      onBossSlam: (enemy: EnemyEntity, color: number) => void;
      onJkMeteor: (x: number, groundY: number) => void;
      onJkPhase2: (enemy: EnemyEntity) => void;
    }
  ): void {
    if (this.dead) return;

    if (this.hitFlashMs > 0) {
      this.hitFlashMs -= dtMs;
      if (this.hitFlashMs <= 0) {
        if (this.baseTint !== 0xffffff) this.sprite.setTint(this.baseTint);
        else this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    if (this.attackCooldownMs > 0) this.attackCooldownMs -= dtMs;

    // Trigger Empress J.K. Scowling Phase 2 transformation at 50% HP!
    if (this.def.role === 'boss_jk' && !this.jkPhase2Triggered && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.jkPhase2Triggered = true;
      callbacks.onJkPhase2(this);
    }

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
          this.sprite.setFrame(7);
          this.vx = 0;
        }
      }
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
        } else {
          this.state = 'knockdown';
          this.stateTimerMs = 520;
        }
        this.knockedFlat = true;
        this.sprite.setFrame(7);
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
          this.sprite.setFrame(7);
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

    if (this.state === 'hurt' || this.state === 'guard') {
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

    if (this.state === 'teleport') {
      this.stateTimerMs -= dtMs;
      this.sprite.setAlpha(Math.max(0.1, this.stateTimerMs / 350));
      if (this.stateTimerMs <= 0) {
        this.sprite.setAlpha(1);
        this.worldX = lockMinX + 48 + Math.random() * Math.max(40, lockMaxX - lockMinX - 96);
        this.groundY = walkMinY + 14 + Math.random() * (walkMaxY - walkMinY - 28);
        this.state = 'idle';
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 12, lockMaxX - 12);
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

    if (this.state === 'windup') {
      this.stateTimerMs -= dtMs;
      this.facing = dx >= 0 ? 1 : -1;
      if (Math.floor(this.stateTimerMs / 45) % 2 === 0) {
        this.sprite.setTint(this.def.role === 'boss_jk' ? 0xd884ff : 0xffaa33);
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
        const phase = this.getBossPhase();
        const roll = Math.random();

        if (this.def.role === 'boss_jk') {
          if (this.jkPhase2Triggered && roll < 0.34) {
            this.state = 'slam';
            this.stateTimerMs = 540;
            this.playAnim('attack2', false);
            callbacks.onJkMeteor(target.worldX, target.groundY);
          } else if (roll < 0.56) {
            this.state = 'attack2';
            this.stateTimerMs = 460;
            this.playAnim('attack2', false);
          } else if (roll < 0.78) {
            this.state = 'teleport';
            this.stateTimerMs = 340;
          } else {
            this.state = 'attack1';
            this.stateTimerMs = 380;
            this.playAnim('attack1', false);
          }
        } else if (this.def.role === 'boss_baki') {
          // Baki Hanma: blazing Cockroach Dash, Mach Punch, Spinning Whip Kick!
          if (roll < 0.4 && absX > 42) {
            this.state = 'charge';
            this.stateTimerMs = 500;
            this.vx = this.facing * (phase === 3 ? 210 : 188);
            this.playAnim('attack2', false);
          } else if (roll < 0.68) {
            this.state = 'attack2';
            this.stateTimerMs = 380;
            this.vx = this.facing * 60;
            this.playAnim('attack2', false);
          } else if (this.def.canBlock && roll < 0.8 && absX <= 56) {
            this.state = 'guard';
            this.stateTimerMs = 420;
            this.playAnim('guard', false);
          } else {
            this.state = 'attack1';
            this.stateTimerMs = 320;
            this.playAnim('attack1', false);
          }
        } else if (this.def.role === 'boss_yujiro') {
          // Yujiro Hanma: Demon Back earthquake slam, Ogre straight punch, intimidating rush!
          if (roll < 0.36) {
            this.state = 'slam';
            this.stateTimerMs = 640;
            this.playAnim('attack2', false);
          } else if (roll < 0.66 && absX > 48) {
            this.state = 'charge';
            this.stateTimerMs = 580;
            this.vx = this.facing * 158;
            this.playAnim('attack1', false);
          } else if (this.def.canBlock && roll < 0.78 && absX <= 62) {
            this.state = 'guard';
            this.stateTimerMs = 460;
            this.playAnim('guard', false);
          } else {
            this.state = 'attack1';
            this.stateTimerMs = 380;
            this.playAnim('attack1', false);
          }
        } else if (this.def.role === 'caster' && absX > 52) {
          this.state = 'attack2';
          this.stateTimerMs = 420;
          this.playAnim('attack2', false);
        } else if (this.def.role === 'boss_cone' || this.def.role === 'boss_sven') {
          if (phase >= 2 && roll < 0.42) {
            this.state = 'slam';
            this.stateTimerMs = 600;
            this.playAnim('attack2', false);
          } else if (roll < 0.68 && absX > 48) {
            this.state = 'charge';
            this.stateTimerMs = 640;
            this.vx = this.facing * (phase === 3 ? 168 : 142);
            this.playAnim('attack1', false);
          } else {
            this.state = 'attack1';
            this.stateTimerMs = 400;
            this.playAnim('attack1', false);
          }
        } else if (this.def.role === 'rusher' && absX > 46) {
          this.state = 'charge';
          this.stateTimerMs = 420;
          this.vx = this.facing * 138;
          this.playAnim('attack2', false);
        } else if (this.def.canBlock && roll < 0.25 && absX <= 54) {
          this.state = 'guard';
          this.stateTimerMs = 620;
          this.playAnim('guard', false);
        } else {
          this.state = 'attack1';
          this.stateTimerMs = 360;
          this.playAnim('attack1', false);
        }
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 12, lockMaxX - 12);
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
        this.attackCooldownMs = this.def.attackCooldownMs * (this.def.isBoss && this.getBossPhase() === 3 ? 0.72 : 1);
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    if (this.state === 'attack2') {
      this.stateTimerMs -= dtMs;
      if (this.def.role === 'boss_baki') {
        this.worldX += this.vx * dtSec;
        this.vx *= Math.pow(0.08, dtSec);
        if (!this.attackHitDone && this.stateTimerMs < 220) {
          this.attackHitDone = true;
          callbacks.onMeleeHit(this, this.def.attackDamage + 2, this.def.attackRangeX + 10, true);
        }
      } else if ((this.def.role === 'caster' || this.def.role === 'boss_jk') && !this.spellFired && this.stateTimerMs < 240) {
        this.spellFired = true;
        callbacks.onCastProjectile(this, this.def.role === 'boss_jk' && this.jkPhase2Triggered);
      }
      if (this.stateTimerMs <= 0) {
        this.state = 'idle';
        this.vx = 0;
        this.attackCooldownMs = this.def.attackCooldownMs;
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 10, lockMaxX - 10);
      return;
    }

    if (this.state === 'charge') {
      this.stateTimerMs -= dtMs;
      this.worldX += this.vx * dtSec;
      if (this.def.role === 'boss_baki' || this.def.role === 'boss_yujiro') {
        this.afterimageAccum += dtMs;
        if (this.afterimageAccum >= 52) {
          this.afterimageAccum = 0;
          const ghost = this.scene.add.sprite(this.sprite.x, this.sprite.y, this.def.textureKey, this.sprite.frame.name);
          ghost.setOrigin(0.5, this.def.footAnchorY / this.def.frameHeight);
          ghost.setFlipX(this.sprite.flipX);
          ghost.setTint(this.def.role === 'boss_yujiro' ? 0xef4444 : 0xf97316);
          ghost.setAlpha(0.45);
          ghost.setDepth(this.groundY - 0.5);
          this.scene.tweens.add({ targets: ghost, alpha: 0, duration: 190, onComplete: () => ghost.destroy() });
        }
      }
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
      // Handle dramatic sky-drop landing (used by Yujiro Hanma!)
      if (this.z > 0) {
        this.z += this.vz * dtSec;
        this.vz -= 680 * dtSec;
        if (this.z <= 0) {
          this.z = 0;
          this.vz = 0;
          if (!this.slamFired) {
            this.slamFired = true;
            callbacks.onBossSlam(this, this.def.role === 'boss_yujiro' ? 0xef4444 : 0xf97316);
          }
          this.stateTimerMs = Math.min(this.stateTimerMs, 280);
        }
      } else if (!this.slamFired && this.stateTimerMs < 280) {
        this.slamFired = true;
        if (this.def.role === 'boss_sven') callbacks.onBossSlam(this, 0x38bdf8);
        else if (this.def.role === 'boss_cone') callbacks.onBossSlam(this, 0xf97316);
        else if (this.def.role === 'boss_yujiro') callbacks.onBossSlam(this, 0xef4444);
      }
      if (this.stateTimerMs <= 0 && this.z <= 0) {
        this.state = 'idle';
        this.attackCooldownMs = this.def.role === 'boss_yujiro' ? 880 : 1100;
        this.playAnim('idle', true);
      }
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 14, lockMaxX - 14);
      return;
    }

    // Tactical flank slot pacing
    this.facing = dx >= 0 ? 1 : -1;
    if (!canTakeAttackSlot && !this.def.isBoss) {
      const waitSide = this.worldX >= target.worldX ? 1 : -1;
      this.moveToward(target.worldX + waitSide * 86, target.groundY + (waitSide === 1 ? 16 : -16), 0.62, dtSec);
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 12, lockMaxX - 12);
      return;
    }

    const inMelee = absX <= this.def.attackRangeX && absY <= 13;
    const inSpellRange = (this.def.role === 'caster' || this.def.role === 'boss_jk') && absX >= 56 && absX <= 185 && absY <= 22;
    const inChargeRange =
      (this.def.role === 'rusher' ||
        this.def.role === 'boss_cone' ||
        this.def.role === 'boss_sven' ||
        this.def.role === 'boss_baki' ||
        this.def.role === 'boss_yujiro') &&
      absX >= 54 &&
      absX <= 155 &&
      absY <= 16;

    if (this.attackCooldownMs <= 0 && (inMelee || inSpellRange || inChargeRange)) {
      this.state = 'windup';
      this.stateTimerMs = this.def.isBoss ? 240 : 190;
      this.playAnim('idle', true);
      this.syncVisuals(walkMinY, walkMaxY, lockMinX + 12, lockMaxX - 12);
      return;
    }

    const desiredOffset = this.def.role === 'caster' || this.def.role === 'boss_jk' ? 100 : this.def.attackRangeX - 6;
    const side = this.worldX >= target.worldX ? 1 : -1;
    this.moveToward(target.worldX + side * desiredOffset, target.groundY, 1.0, dtSec);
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
    this.worldX += (mx / dist) * this.def.walkSpeedX * speedFactor * dtSec;
    this.groundY += (my / dist) * this.def.walkSpeedY * speedFactor * dtSec;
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
    // Gentle hover bob for Empress J.K. Scowling!
    const hover = this.def.role === 'boss_jk' && this.state !== 'dying' && this.state !== 'knockdown'
      ? Math.round(Math.sin(this.scene.time.now * 0.006) * 3) + 4
      : 0;
    this.sprite.setPosition(rx, Math.round(this.groundY - this.z - hover));
    this.sprite.setFlipX(this.facing === -1);
    this.sprite.setDepth(this.groundY);
  }

  public destroy(): void {
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
