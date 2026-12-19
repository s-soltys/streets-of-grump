import Phaser from 'phaser';
import { ITEM_DEFS, getWeaponTiming } from '../data/items';
import { FX_FRAMES, HELD_WEAPON_FRAMES, ITEM_FRAMES } from '../data/spriteFrames';
import { featureFlags } from '../systems/FeatureFlags';
import type { ProjectileKind, ProjectileOwner, WeaponType } from '../types/game';

export type { ProjectileKind, ProjectileOwner };

export interface ThrownWeaponOptions {
  weaponType: WeaponType;
  remainingUses: number;
  targetGroundY?: number;
}

export class ProjectileEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  private readonly shadowBaseScaleX: number;
  private readonly shadowBaseScaleY: number;
  public readonly owner: ProjectileOwner;
  public readonly kind: ProjectileKind;
  public readonly playerIndex: 0 | 1;
  public worldX: number;
  public groundY: number;
  public z: number;
  public vx: number;
  public damage: number;
  public facing: 1 | -1;
  public lifeMs: number;
  public active = true;
  public piercing: boolean;
  public hitIds = new Set<object>();

  /** Populated when `kind === 'thrown_weapon'` for bounce-back recovery or shatter FX. */
  public readonly weaponType?: WeaponType;
  public readonly remainingUses: number = 0;
  public readonly shatterOnImpact: boolean = false;
  public readonly slashColor?: number;
  private readonly initialGroundY: number;
  private readonly targetGroundY?: number;

  constructor(
    scene: Phaser.Scene,
    owner: ProjectileOwner,
    kind: ProjectileKind,
    playerIndex: 0 | 1,
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    damage: number,
    thrownOpts?: ThrownWeaponOptions
  ) {
    this.owner = owner;
    this.kind = kind;
    this.playerIndex = playerIndex;
    this.worldX = x;
    this.groundY = groundY;
    this.initialGroundY = groundY;
    this.z = z;
    this.facing = facing;
    this.damage = damage;
    this.piercing = kind === 'death_glare' || kind === 'chin_wave' || kind === 'corvid_swoop';

    let texture = 'fx';
    let frame: number = FX_FRAMES.star_burst[0];
    let speed = 330;
    let life = 900;
    let scaleX = 1;
    let scaleY = 1;
    let tint = 0xffffff;
    let initAngle = 0;

    if (kind === 'thrown_weapon' && thrownOpts) {
      const wDef = ITEM_DEFS[thrownOpts.weaponType];
      const timing = getWeaponTiming(thrownOpts.weaponType);
      this.weaponType = thrownOpts.weaponType;
      this.remainingUses = thrownOpts.remainingUses;
      this.shatterOnImpact = Boolean(wDef.weaponProfile?.shatterOnLastHit) || thrownOpts.remainingUses <= 1;
      this.slashColor = wDef.slashColor;
      this.targetGroundY = thrownOpts.targetGroundY;

      texture = 'held-weapons';
      frame = wDef.heldFrame ?? HELD_WEAPON_FRAMES[thrownOpts.weaponType];
      speed = timing.throwSpeedPx;
      life = 900;
      if (thrownOpts.weaponType === 'kunai') {
        // Point 45-deg blade horizontally forward
        initAngle = facing === 1 ? 45 : -45;
      }
    } else if (kind === 'star_blast') {
      frame = FX_FRAMES.star_burst[1];
      speed = 345;
      life = 860;
      tint = 0xffe46b;
    } else if (kind === 'death_glare') {
      frame = FX_FRAMES.death_glare[0];
      speed = 480;
      life = 520;
      scaleX = 1.45;
      scaleY = 0.72;
      tint = 0xff3b5c;
    } else if (kind === 'chin_wave') {
      frame = FX_FRAMES.rage_ring[1];
      speed = 295;
      life = 800;
      scaleX = 1.1;
      scaleY = 0.65;
      tint = 0xffa834;
    } else if (kind === 'retcon_bolt') {
      frame = FX_FRAMES.hit_heavy[1];
      speed = 205;
      life = 1550;
      scaleX = 0.62;
      scaleY = 0.62;
      tint = 0xc084fc;
    } else if (kind === 'kunai') {
      texture = 'items';
      frame = ITEM_FRAMES.kunai;
      speed = 450;
      life = 820;
    } else if (kind === 'corvid_swoop') {
      texture = 'corvid';
      frame = 2;
      speed = 415;
      life = 920;
      scaleX = 1.15;
      scaleY = 1.15;
      tint = 0xd8b4fe;
    }

    this.vx = facing * speed;
    this.lifeMs = life;

    const sw = kind === 'corvid_swoop' ? 30 : kind === 'thrown_weapon' ? 24 : 20;
    const sh = 6;
    if (scene.textures.exists('shadow-soft')) {
      this.shadow = scene.add.image(Math.round(x), Math.round(groundY + 2), 'shadow-soft');
      this.shadowBaseScaleX = sw / 64;
      this.shadowBaseScaleY = sh / 24;
      this.shadow.setAlpha(0.72);
    } else {
      this.shadow = scene.add.ellipse(Math.round(x), Math.round(groundY + 2), sw, sh, 0x05050a, 0.38);
      this.shadowBaseScaleX = 1;
      this.shadowBaseScaleY = 1;
    }
    const initSc = Math.max(0.55, 1 - z / 180);
    this.shadow.setScale(this.shadowBaseScaleX * initSc, this.shadowBaseScaleY * initSc);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY - z), texture, frame);
    this.sprite.setFlipX(facing === -1);
    this.sprite.setScale(scaleX, scaleY);
    if (initAngle !== 0) this.sprite.setAngle(initAngle);
    if (tint !== 0xffffff) {
      this.sprite.setTint(tint);
    }
    if (kind === 'corvid_swoop' && scene.anims.exists('corvid:fly')) {
      this.sprite.play('corvid:fly');
    }
    this.sprite.setDepth(groundY + 4);
  }

  public update(dtSec: number, dtMs: number): void {
    if (!this.active) return;
    this.lifeMs -= dtMs;
    this.worldX += this.vx * dtSec;

    // Subtle Z-lane tracking assist (+/-22px cap) for thrown weapons when Feature Flag enabled
    if (
      this.kind === 'thrown_weapon' &&
      this.targetGroundY !== undefined &&
      featureFlags.isEnabled('weaponThrowAssist')
    ) {
      const clampedTarget = Phaser.Math.Clamp(this.targetGroundY, this.initialGroundY - 22, this.initialGroundY + 22);
      const diffY = clampedTarget - this.groundY;
      if (Math.abs(diffY) > 1) {
        const step = Math.sign(diffY) * Math.min(Math.abs(diffY), 110 * dtSec);
        this.groundY += step;
      }
    }

    if (this.kind === 'thrown_weapon') {
      if (this.weaponType !== 'kunai') {
        this.sprite.angle += this.facing * 720 * dtSec;
      }
    } else if (this.kind === 'star_blast' || this.kind === 'retcon_bolt') {
      this.sprite.angle += this.facing * 420 * dtSec;
    }

    const sc = Math.max(0.55, 1 - this.z / 180);
    this.shadow.setPosition(Math.round(this.worldX), Math.round(this.groundY + 2));
    this.shadow.setScale(this.shadowBaseScaleX * sc, this.shadowBaseScaleY * sc);
    this.shadow.setDepth(this.groundY - 1);
    this.sprite.setPosition(Math.round(this.worldX), Math.round(this.groundY - this.z));
    this.sprite.setDepth(this.groundY + 4);
    if (this.lifeMs <= 0) {
      this.destroy();
    }
  }

  public destroy(): void {
    this.active = false;
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
