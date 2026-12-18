import Phaser from 'phaser';
import { FIGHTER_MAP } from '../data/characters';
import { ITEM_DEFS } from '../data/items';
import { HERO_SHEET } from '../data/spriteFrames';
import { WEAPON_SOCKETS } from '../data/weaponSockets';
import { sessionStore } from '../systems/SessionStore';
import type { FighterDef, FighterId, WeaponType } from '../types/game';
import type { EnemyEntity } from './Enemy';

export type FighterState =
  | 'idle'
  | 'walk'
  | 'jab1'
  | 'jab2'
  | 'finisher'
  | 'jump'
  | 'jump_kick'
  | 'blitz'
  | 'special_def'
  | 'special_off'
  | 'grapple'
  | 'throw'
  | 'hurt'
  | 'knockdown'
  | 'pickup'
  | 'victory'
  | 'ko'
  | 'weapon_swing';

export interface AttackHitbox {
  id: number;
  x: number;
  groundY: number;
  z: number;
  reachX: number;
  depthY: number;
  damage: number;
  knockdown: boolean;
  heavy: boolean;
  facing: 1 | -1;
}

export class FighterEntity {
  public readonly scene: Phaser.Scene;
  public readonly playerIndex: 0 | 1;
  public def: FighterDef;
  public fighterId: FighterId;

  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Ellipse;
  public weaponSprite: Phaser.GameObjects.Sprite | null = null;

  public worldX: number;
  public groundY: number;
  public z = 0;
  public vz = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = 1;

  public state: FighterState = 'idle';
  public stateTimerMs = 0;
  public comboQueued = false;
  public invulnMs = 0;
  public hitFlashMs = 0;
  public swapCooldownMs = 0;
  public attackHitId = 0;
  public activeHitbox: AttackHitbox | null = null;
  public hitTargets = new Set<object>();

  public grappleTarget: EnemyEntity | null = null;
  public grappleKnees = 0;

  public equippedWeapon: WeaponType | null = null;
  public weaponUses = 0;
  public onDropWeapon?: (type: WeaponType, x: number, groundY: number) => void;

  public respawnBlinkMs = 0;
  private knockedDownFlat = false;
  private specialProjectileFired = false;
  private swingProgress = 0;

  constructor(scene: Phaser.Scene, playerIndex: 0 | 1, fighterId: FighterId, x: number, groundY: number) {
    this.scene = scene;
    this.playerIndex = playerIndex;
    this.fighterId = fighterId;
    this.def = FIGHTER_MAP[fighterId];
    this.worldX = x;
    this.groundY = groundY;

    this.shadow = scene.add.ellipse(Math.round(x), Math.round(groundY + 1), 26, 6, 0x05050a, 0.56);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY), this.def.textureKey, 0);
    // 80x80 high-detail AI sprite sheet anchored cleanly at feet (y=76)
    this.sprite.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
    this.sprite.setDepth(groundY);
    this.playAnim('idle', true);
  }

  public get hp(): number {
    return sessionStore.getMember(this.playerIndex, this.fighterId).hp;
  }

  public set hp(value: number) {
    const member = sessionStore.getMember(this.playerIndex, this.fighterId);
    member.hp = Math.max(0, Math.min(member.maxHp, Math.round(value)));
    if (member.hp <= 0) member.ko = true;
  }

  public get maxHp(): number {
    return sessionStore.getMember(this.playerIndex, this.fighterId).maxHp;
  }

  public playAnim(suffix: string, ignoreIfPlaying = true): void {
    const key = `${this.def.textureKey}:${suffix}`;
    if (this.scene.anims.exists(key)) {
      this.sprite.play(key, ignoreIfPlaying);
    }
  }

  public setState(next: FighterState, durationMs: number): void {
    this.state = next;
    this.stateTimerMs = durationMs;
    this.activeHitbox = null;
    this.hitTargets.clear();
    this.comboQueued = false;
    this.specialProjectileFired = false;
    if (next === 'weapon_swing') {
      this.swingProgress = 0;
    }
    if (next !== 'grapple' && next !== 'throw' && this.grappleTarget) {
      this.releaseGrapple();
    }
  }

  public releaseGrapple(): void {
    if (this.grappleTarget) {
      this.grappleTarget.releaseFromGrapple();
      this.grappleTarget = null;
    }
    this.grappleKnees = 0;
  }

  public swapTo(nextId: FighterId): void {
    this.releaseGrapple();
    this.fighterId = nextId;
    this.def = FIGHTER_MAP[nextId];
    const pState = sessionStore.state.players[this.playerIndex];
    pState.activeFighter = nextId;
    const member = sessionStore.getMember(this.playerIndex, nextId);
    member.pendingRegen = Math.round(member.maxHp * 0.25);

    this.sprite.setTexture(this.def.textureKey, 0);
    this.invulnMs = Math.max(this.invulnMs, 540);
    this.swapCooldownMs = 1500;
    this.z = Math.max(0, this.z);
    this.setState('special_def', 260);
    this.playAnim('special_def', false);
    this.triggerHitbox(42, 22, this.def.damage.tagBurst, true, true);
  }

  public equipWeapon(type: WeaponType): void {
    const def = ITEM_DEFS[type];
    this.equippedWeapon = type;
    this.weaponUses = def.durability ?? 6;
    const heldIdx = def.heldFrame ?? 0;
    if (!this.weaponSprite) {
      this.weaponSprite = this.scene.add.sprite(this.worldX, this.groundY - 26, 'held-weapons', heldIdx);
      // Grip handle in held-weapons.png is STRICTLY at pixel (8, 32) in 40x40!
      this.weaponSprite.setOrigin(8 / 40, 32 / 40);
    } else {
      this.weaponSprite.setFrame(heldIdx);
      this.weaponSprite.setVisible(true);
    }
  }

  public dropWeapon(scatter = false): void {
    if (scatter && this.equippedWeapon && this.weaponUses > 0 && this.onDropWeapon) {
      this.onDropWeapon(this.equippedWeapon, this.worldX - this.facing * 12, this.groundY + 4);
    }
    this.equippedWeapon = null;
    this.weaponUses = 0;
    if (this.weaponSprite) this.weaponSprite.setVisible(false);
  }

  public triggerHitbox(reachX: number, depthY: number, damage: number, knockdown: boolean, heavy: boolean): void {
    this.attackHitId += 1;
    this.hitTargets.clear();
    this.activeHitbox = {
      id: this.attackHitId,
      x: this.worldX + this.facing * (reachX * 0.55),
      groundY: this.groundY,
      z: this.z + 26,
      reachX,
      depthY,
      damage,
      knockdown,
      heavy,
      facing: this.facing
    };
  }

  public takeDamage(dmg: number, dirFrom: 1 | -1, knockdown: boolean): boolean {
    if (this.invulnMs > 0 || this.state === 'ko' || this.state === 'knockdown' || this.state === 'victory') {
      return false;
    }
    if (this.state === 'special_def') return false;

    this.releaseGrapple();
    this.hp -= dmg;
    this.hitFlashMs = 110;
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);

    if (knockdown && this.equippedWeapon) {
      this.dropWeapon(true);
    }

    if (this.hp <= 0) {
      this.setState('ko', 1100);
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 95;
      this.vz = 175;
      this.z = Math.max(this.z, 2);
      this.knockedDownFlat = false;
      this.playAnim('knockdown', false);
      return true;
    }

    if (knockdown) {
      this.setState('knockdown', 860);
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 88;
      this.vz = 155;
      this.z = Math.max(this.z, 2);
      this.knockedDownFlat = false;
      this.invulnMs = 920;
      this.playAnim('knockdown', false);
    } else {
      this.setState('hurt', 220);
      this.vx = dirFrom * 42;
      this.playAnim('hurt', false);
    }
    return true;
  }

  public shouldFireSpecialProjectile(): boolean {
    if (this.state === 'special_off' && !this.specialProjectileFired && this.stateTimerMs < 240) {
      this.specialProjectileFired = true;
      return true;
    }
    return false;
  }

  public updateVisuals(dtSec: number, dtMs: number, walkMinY: number, walkMaxY: number, minX: number, maxX: number): void {
    // Bench teammate regen
    const pState = sessionStore.state.players[this.playerIndex];
    for (const member of pState.team) {
      if (member.id !== this.fighterId && !member.ko && member.hp < member.maxHp && member.pendingRegen > 0) {
        const step = Math.min(1.6 * dtSec, member.pendingRegen, member.maxHp - member.hp);
        member.hp += step;
        member.pendingRegen -= step;
      }
    }

    if (this.invulnMs > 0) this.invulnMs -= dtMs;
    if (this.swapCooldownMs > 0) this.swapCooldownMs -= dtMs;
    if (this.respawnBlinkMs > 0) this.respawnBlinkMs -= dtMs;

    if (this.hitFlashMs > 0) {
      this.hitFlashMs -= dtMs;
      if (this.hitFlashMs <= 0) {
        this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    if (this.state === 'weapon_swing') {
      this.swingProgress = Math.min(1, this.swingProgress + dtMs / 200);
    }

    if (this.state === 'blitz') {
      this.worldX += this.vx * dtSec;
    } else if (this.state === 'hurt' || this.state === 'knockdown' || this.state === 'ko') {
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.08, dtSec);
    } else if (this.state === 'jump' || this.state === 'jump_kick') {
      this.worldX += this.vx * dtSec;
      this.groundY += this.vy * dtSec;
    }

    if (this.z > 0 || this.vz > 0) {
      this.z += this.vz * dtSec;
      this.vz -= 690 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
        if (this.state === 'jump' || this.state === 'jump_kick') {
          this.vx = 0;
          this.vy = 0;
          this.setState('idle', 0);
          this.playAnim('idle', true);
        } else if ((this.state === 'knockdown' || this.state === 'ko') && !this.knockedDownFlat) {
          this.knockedDownFlat = true;
          this.sprite.setFrame(7);
          this.vx = 0;
        }
      }
    }

    this.worldX = Math.max(minX, Math.min(maxX, this.worldX));
    this.groundY = Math.max(walkMinY, Math.min(walkMaxY, this.groundY));

    const rx = Math.round(this.worldX);
    const ry = Math.round(this.groundY);
    this.shadow.setPosition(rx, ry + 1);
    const shadowScale = Math.max(0.45, 1 - this.z / 110);
    this.shadow.setScale(shadowScale, shadowScale);
    this.shadow.setDepth(this.groundY - 1);

    // Subtle integer bob on attacks for crisp arcade lunge
    const lungeX =
      this.state === 'jab1' || this.state === 'jab2' || this.state === 'finisher' || this.state === 'weapon_swing'
        ? this.facing * 2
        : 0;
    this.sprite.setPosition(rx + lungeX, Math.round(this.groundY - this.z));
    this.sprite.setFlipX(this.facing === -1);
    this.sprite.setDepth(this.groundY);

    if (this.invulnMs > 0 && this.state !== 'special_def' && this.state !== 'hurt') {
      this.sprite.setAlpha(Math.floor(this.invulnMs / 55) % 2 === 0 ? 0.55 : 1);
    } else if (this.respawnBlinkMs > 0) {
      this.sprite.setAlpha(Math.floor(this.respawnBlinkMs / 50) % 2 === 0 ? 0.45 : 1);
    } else {
      this.sprite.setAlpha(1);
    }

    // ---- FIXED FIST-SOCKET WEAPON ANCHORING (Zero floating!) ----
    if (
      this.weaponSprite &&
      this.equippedWeapon &&
      this.state !== 'knockdown' &&
      this.state !== 'ko' &&
      this.state !== 'throw' &&
      this.state !== 'special_def' &&
      this.state !== 'special_off'
    ) {
      const sockets = WEAPON_SOCKETS[this.fighterId];
      let sock = sockets.idle;
      let angleDeg = -28; // natural upright shoulder carry angle

      if (this.state === 'walk') {
        sock = sockets.walk;
        const bob = Math.sin(this.scene.time.now * 0.015) * 2;
        angleDeg = -24 + bob * 3;
      } else if (this.state === 'weapon_swing') {
        sock = this.swingProgress < 0.35 ? sockets.jab : sockets.cross;
        // Crisp windup -> horizontal cleave followthrough
        angleDeg = this.swingProgress < 0.3 ? -68 : -10 + this.swingProgress * 92;
      } else if (this.state === 'jab1' || this.state === 'jab2') {
        sock = sockets.jab;
        angleDeg = 42;
      } else if (this.state === 'jump' || this.state === 'jump_kick') {
        sock = sockets.idle;
        angleDeg = -45;
      }

      const wx = rx + lungeX + this.facing * sock.x;
      const wy = Math.round(this.groundY - this.z - sock.y);
      this.weaponSprite.setVisible(true);
      this.weaponSprite.setOrigin(this.facing === 1 ? 8 / 40 : 32 / 40, 32 / 40);
      this.weaponSprite.setFlipX(this.facing === -1);
      this.weaponSprite.setPosition(wx, wy);
      this.weaponSprite.setAngle(this.facing * angleDeg);
      this.weaponSprite.setDepth(this.groundY + 0.5);
    } else if (this.weaponSprite) {
      this.weaponSprite.setVisible(false);
    }
  }

  public destroy(): void {
    this.releaseGrapple();
    this.sprite.destroy();
    this.shadow.destroy();
    this.weaponSprite?.destroy();
  }
}
