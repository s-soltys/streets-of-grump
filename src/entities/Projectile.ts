import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { ENEMY_SHOTS, isEnemyShot, type EnemyShotDef } from '../data/enemyShots';
import { ITEM_DEFS, getWeaponTiming } from '../data/items';
import { FX_FRAMES, FX_WEAPON_FRAMES, HELD_WEAPON_FRAMES, ITEM_FRAMES } from '../data/spriteFrames';
import type { ProjectileKind, ProjectileOwner, WeaponSfxKey, WeaponType } from '../types/game';

export type { ProjectileKind, ProjectileOwner };

export interface ThrownWeaponOptions {
  weaponType?: WeaponType;
  remainingUses?: number;
  targetGroundY?: number;
  speed?: number;
  pierceCount?: number;
  bossDamageMult?: number;
  armorDamage?: number;
  canBreakBlock?: boolean;
  aoeRadiusX?: number;
  aoeRadiusY?: number;
  projectileFrame?: number;
  slashColor?: number;
  sfxHit?: WeaponSfxKey;
  vz?: number;
  gravityZ?: number;
  isRangedWeapon?: boolean;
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
  public vz = 0;
  public gravityZ = 0;
  public bounces = 0;
  public pendingDetonation = false;
  public damage: number;
  public facing: 1 | -1;
  public lifeMs: number;
  public active = true;
  public piercing: boolean;
  public maxPierce = 1;
  public bossDamageMult = 1;
  public armorDamage = 2;
  public canBreakBlock = true;
  public aoeRadiusX = 0;
  public aoeRadiusY = 0;
  public isRangedWeapon = false;
  public sfxHit?: WeaponSfxKey;
  public hitIds = new Set<object>();

  /** Populated when `kind === 'thrown_weapon'` or ranged weapon shots. */
  public readonly weaponType?: WeaponType;
  public readonly remainingUses: number = 0;
  public readonly shatterOnImpact: boolean = false;
  public readonly slashColor?: number;
  private readonly initialGroundY: number;
  private readonly targetGroundY?: number;
  private readonly useSpinSprite: boolean = false;
  private trailAccumMs = 0;
  /** Set for anything enemies throw. */
  public readonly shot?: EnemyShotDef;
  /** Drift across the lanes. */
  public vy = 0;
  private readonly launchLifeMs: number;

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
    this.piercing =
      kind === 'death_glare' || kind === 'chin_wave' || kind === 'corvid_swoop' || kind === 'star_comet' || kind === 'bin_lid';
    this.weaponType = thrownOpts?.weaponType;
    this.targetGroundY = thrownOpts?.targetGroundY;
    this.slashColor = thrownOpts?.slashColor;
    this.sfxHit = thrownOpts?.sfxHit;
    this.isRangedWeapon = Boolean(
      thrownOpts?.isRangedWeapon ||
        kind === 'bolt_laser' ||
        kind === 'bolt_smg' ||
        kind === 'bolt_arcane' ||
        kind === 'grenade_lob'
    );

    const hasFxWeapons = scene.textures.exists('fx-weapons');
    let texture = 'fx';
    let frame: number = FX_FRAMES.star_burst[0];
    let speed = 330;
    let life = 900;
    let scaleX = 1;
    let scaleY = 1;
    let tint = 0xffffff;
    let initAngle = 0;

    if (isEnemyShot(kind)) {
      this.shot = ENEMY_SHOTS[kind];
      this.slashColor = this.shot.trail;
      texture = this.shot.sheet ?? 'enemy-shots';
      frame = this.shot.frames[0];
      speed = thrownOpts?.speed ?? this.shot.speed;
      life = this.shot.lifeMs;
    } else if (kind === 'thrown_weapon' && thrownOpts?.weaponType) {
      const wDef = ITEM_DEFS[thrownOpts.weaponType];
      const timing = getWeaponTiming(thrownOpts.weaponType);
      this.remainingUses = thrownOpts.remainingUses ?? 1;
      this.shatterOnImpact = Boolean(wDef.weaponProfile?.shatterOnLastHit) || this.remainingUses <= 1;
      this.slashColor = thrownOpts.slashColor ?? wDef.slashColor;

      texture = 'held-weapons';
      frame = wDef.heldFrame ?? HELD_WEAPON_FRAMES[thrownOpts.weaponType];
      speed = thrownOpts.speed ?? timing.throwSpeedPx;
      life = 900;
      if (thrownOpts.weaponType === 'kunai' || thrownOpts.weaponType === 'kunai_pack') {
        initAngle = facing === 1 ? 45 : -45;
      }
    } else if (kind === 'bolt_laser') {
      texture = hasFxWeapons ? 'fx-weapons' : 'fx';
      frame = hasFxWeapons ? (thrownOpts?.projectileFrame ?? FX_WEAPON_FRAMES.bolt_laser) : FX_FRAMES.star_burst[1];
      speed = thrownOpts?.speed ?? 540;
      life = 820;
      this.maxPierce = thrownOpts?.pierceCount ?? 1;
      this.bossDamageMult = thrownOpts?.bossDamageMult ?? 0.65;
      this.armorDamage = thrownOpts?.armorDamage ?? 0;
      this.canBreakBlock = thrownOpts?.canBreakBlock ?? false;
      this.slashColor = thrownOpts?.slashColor ?? 0x38bdf8;
      this.sfxHit = thrownOpts?.sfxHit ?? 'hit_light';
    } else if (kind === 'bolt_smg') {
      texture = hasFxWeapons ? 'fx-weapons' : 'fx';
      frame = hasFxWeapons ? (thrownOpts?.projectileFrame ?? FX_WEAPON_FRAMES.bolt_smg) : FX_FRAMES.hit_light[0];
      speed = thrownOpts?.speed ?? 620;
      life = 700;
      this.maxPierce = thrownOpts?.pierceCount ?? 1;
      this.bossDamageMult = thrownOpts?.bossDamageMult ?? 0.65;
      this.armorDamage = thrownOpts?.armorDamage ?? 0;
      this.canBreakBlock = thrownOpts?.canBreakBlock ?? false;
      this.slashColor = thrownOpts?.slashColor ?? 0xf43f5e;
      this.sfxHit = thrownOpts?.sfxHit ?? 'hit_light';
    } else if (kind === 'bolt_arcane') {
      texture = hasFxWeapons ? 'fx-weapons' : 'fx';
      frame = hasFxWeapons ? (thrownOpts?.projectileFrame ?? FX_WEAPON_FRAMES.bolt_arcane) : FX_FRAMES.hit_heavy[1];
      speed = thrownOpts?.speed ?? 520;
      life = 880;
      this.maxPierce = thrownOpts?.pierceCount ?? 2;
      this.bossDamageMult = thrownOpts?.bossDamageMult ?? 0.65;
      this.armorDamage = thrownOpts?.armorDamage ?? 1;
      this.canBreakBlock = thrownOpts?.canBreakBlock ?? true;
      this.slashColor = thrownOpts?.slashColor ?? 0xa855f7;
      this.sfxHit = thrownOpts?.sfxHit ?? 'hit_heavy';
    } else if (kind === 'grenade_lob') {
      texture = hasFxWeapons ? 'fx-weapons' : 'items';
      frame = hasFxWeapons ? (thrownOpts?.projectileFrame ?? FX_WEAPON_FRAMES.fizz_bomb_0) : ITEM_FRAMES.irnbru_bombs;
      speed = thrownOpts?.speed ?? 250;
      life = 2200;
      this.vz = thrownOpts?.vz ?? 265;
      this.gravityZ = thrownOpts?.gravityZ ?? 760;
      this.aoeRadiusX = thrownOpts?.aoeRadiusX ?? 54;
      this.aoeRadiusY = thrownOpts?.aoeRadiusY ?? 32;
      this.bossDamageMult = thrownOpts?.bossDamageMult ?? 0.8;
      this.armorDamage = thrownOpts?.armorDamage ?? 2;
      this.canBreakBlock = thrownOpts?.canBreakBlock ?? true;
      this.slashColor = thrownOpts?.slashColor ?? 0xf97316;
      this.sfxHit = thrownOpts?.sfxHit ?? 'prop_glass_smash';
    } else if (kind === 'star_blast') {
      frame = FX_FRAMES.star_burst[1];
      speed = thrownOpts?.speed ?? 380;
      life = 860;
      tint = 0xffe46b;
    } else if (kind === 'star_comet') {
      frame = FX_FRAMES.star_burst[1];
      speed = thrownOpts?.speed ?? 440;
      life = 920;
      scaleX = 1.25;
      scaleY = 0.88;
      tint = 0xffcf44;
      this.bossDamageMult = thrownOpts?.bossDamageMult ?? 0.72;
      this.armorDamage = thrownOpts?.armorDamage ?? 2;
      this.canBreakBlock = thrownOpts?.canBreakBlock ?? true;
      this.slashColor = thrownOpts?.slashColor ?? 0xffcf44;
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
    } else if (kind === 'bin_lid') {
      texture = 'bin-lid';
      frame = 0;
      speed = 330;
      life = 1040;
    } else if (kind === 'retcon_bolt') {
      frame = FX_FRAMES.hit_heavy[1];
      speed = 205;
      life = 1550;
      scaleX = 0.62;
      scaleY = 0.62;
      tint = 0xc084fc;
    } else if (kind === 'kunai') {
      if (this.isRangedWeapon && hasFxWeapons) {
        texture = 'fx-weapons';
        frame = thrownOpts?.projectileFrame ?? FX_WEAPON_FRAMES.shuriken_spin;
        this.useSpinSprite = true;
      } else {
        texture = 'items';
        frame = ITEM_FRAMES.kunai;
      }
      speed = thrownOpts?.speed ?? 450;
      life = 820;
      this.maxPierce = thrownOpts?.pierceCount ?? 1;
      this.bossDamageMult = thrownOpts?.bossDamageMult ?? 0.8;
      this.armorDamage = thrownOpts?.armorDamage ?? 1;
      this.canBreakBlock = thrownOpts?.canBreakBlock ?? false;
      this.slashColor = thrownOpts?.slashColor ?? 0xe2e8f0;
      this.sfxHit = thrownOpts?.sfxHit ?? 'weapon_hit_blade';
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
    this.launchLifeMs = life;

    const sw = this.shot?.tramples ? 84 : kind === 'corvid_swoop' ? 30 : kind === 'thrown_weapon' ? 24 : kind === 'grenade_lob' ? 18 : 16;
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
    const initSc = Math.max(0.48, 1 - z / 180);
    this.shadow.setScale(this.shadowBaseScaleX * initSc, this.shadowBaseScaleY * initSc);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY - z), texture, frame);
    this.sprite.setFlipX(facing === -1);
    this.sprite.setScale(scaleX, scaleY);
    if (this.shot?.tramples) this.sprite.setOrigin(0.5, 1);
    if (initAngle !== 0) this.sprite.setAngle(initAngle);
    if (tint !== 0xffffff) {
      this.sprite.setTint(tint);
    }
    if (kind === 'bin_lid' && scene.anims.exists('bin-lid:spin')) {
      this.sprite.play('bin-lid:spin');
    } else if (kind === 'corvid_swoop' && scene.anims.exists('corvid:fly')) {
      this.sprite.play('corvid:fly');
    } else if (kind === 'grenade_lob' && texture === 'fx-weapons' && scene.anims.exists('fx-weapons:fizz_bomb')) {
      this.sprite.play('fx-weapons:fizz_bomb');
    }
    this.sprite.setDepth(groundY + 4);
  }

  public update(dtSec: number, dtMs: number): void {
    if (!this.active) return;
    this.lifeMs -= dtMs;
    this.worldX += this.vx * dtSec;
    this.groundY += this.vy * dtSec;
    if (this.shot) this.flyShot(this.shot, dtSec, dtMs);
    if (this.kind === 'bin_lid' && this.bounces === 0 && this.lifeMs < this.launchLifeMs / 2) {
      // The lid comes back and may hit everybody a second time.
      this.bounces = 1;
      this.vx = -this.vx;
      this.hitIds.clear();
    }

    // Parabolic ballistic bounce physics for Irn-Bru Fizz-Grenades (vx:250, vz:265, g:760 -> 1 orange fizz bounce -> AoE!)
    if (this.kind === 'grenade_lob' && this.gravityZ > 0) {
      this.z += this.vz * dtSec;
      this.vz -= this.gravityZ * dtSec;
      this.sprite.angle += this.facing * 520 * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        if (this.bounces === 0) {
          this.bounces = 1;
          this.vz = 152;
          this.vx *= 0.65;
          fmSynth.sfx('grenade_bounce');
          // Fizzy orange bounce foam puff
          const sc = this.sprite.scene;
          if (sc.textures.exists('fx-weapons')) {
            const foam = sc.add
              .sprite(Math.round(this.worldX), Math.round(this.groundY - 4), 'fx-weapons', FX_WEAPON_FRAMES.fizz_splash_0)
              .setScale(0.55)
              .setDepth(this.groundY + 5);
            sc.tweens.add({
              targets: foam,
              scaleX: 0.9,
              scaleY: 0.9,
              alpha: 0,
              duration: 180,
              ease: 'Quad.easeOut',
              onComplete: () => foam.destroy()
            });
          }
        } else {
          this.pendingDetonation = true;
        }
      }
    }

    // Subtle Z-lane tracking assist (+/-22px cap) for thrown weapons & thrown kunai packs when Feature Flag enabled
    if (
      (this.kind === 'thrown_weapon' || (this.kind === 'kunai' && this.isRangedWeapon)) &&
      this.targetGroundY !== undefined &&
      true
    ) {
      const clampedTarget = Phaser.Math.Clamp(this.targetGroundY, this.initialGroundY - 22, this.initialGroundY + 22);
      const diffY = clampedTarget - this.groundY;
      if (Math.abs(diffY) > 1) {
        const step = Math.sign(diffY) * Math.min(Math.abs(diffY), 110 * dtSec);
        this.groundY += step;
      }
    }

    if (this.kind === 'thrown_weapon') {
      if (this.weaponType !== 'kunai' && this.weaponType !== 'kunai_pack') {
        this.sprite.angle += this.facing * 720 * dtSec;
      }
    } else if (this.useSpinSprite) {
      this.sprite.angle += this.facing * 980 * dtSec;
    } else if (this.kind === 'star_comet') {
      this.sprite.angle += this.facing * 560 * dtSec;
    } else if (this.kind === 'star_blast' || this.kind === 'retcon_bolt') {
      this.sprite.angle += this.facing * 420 * dtSec;
    }

    const sc = Math.max(0.48, 1 - this.z / 180);
    this.shadow.setPosition(Math.round(this.worldX), Math.round(this.groundY + 2));
    this.shadow.setScale(this.shadowBaseScaleX * sc, this.shadowBaseScaleY * sc);
    this.shadow.setDepth(this.groundY - 1);
    this.sprite.setPosition(Math.round(this.worldX), Math.round(this.groundY - this.z));
    this.sprite.setDepth(this.groundY + 4);

    // Productized P34: luminous_streak additive motion trail
    if (this.sprite.scene) {
      this.trailAccumMs += dtMs;
      if (this.trailAccumMs >= 26) {
        this.trailAccumMs = 0;
        const trailScene = this.sprite.scene;
        const col = this.slashColor ?? 0x48e0f0;
        const tx = Math.round(this.worldX - this.facing * 8);
        const ty = Math.round(this.groundY - this.z);
        const dash = trailScene.add
          .rectangle(tx, ty, this.kind === 'grenade_lob' ? 6 : 14, 3, col, 0.65)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(this.groundY + 3.2);
        trailScene.tweens.add({
          targets: dash,
          scaleX: 0.2,
          alpha: 0,
          duration: 110,
          onComplete: () => dash.destroy()
        });
      }
    }

    if (this.lifeMs <= 0) {
      if (this.kind === 'grenade_lob') {
        this.pendingDetonation = true;
      } else {
        this.destroy();
      }
    }
  }

  private flyShot(shot: EnemyShotDef, dtSec: number, dtMs: number): void {
    const age = this.launchLifeMs - this.lifeMs;
    if (shot.returns) {
      const speed = this.facing * shot.speed;
      const before = this.vx;
      this.vx = speed * Math.cos((age / this.launchLifeMs) * Math.PI);
      if (Math.sign(before) !== Math.sign(this.vx)) this.hitIds.clear();
    }
    if (shot.spinDeg) this.sprite.angle += this.facing * shot.spinDeg * dtSec;
    if (shot.frames.length > 1 && Math.floor(age / 90) !== Math.floor((age - dtMs) / 90)) {
      this.sprite.setFrame(shot.frames[Math.floor(age / 90) % shot.frames.length]);
    }
  }

  public destroy(): void {
    this.active = false;
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
