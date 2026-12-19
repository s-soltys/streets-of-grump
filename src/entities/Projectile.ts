import Phaser from 'phaser';
import { FX_FRAMES } from '../data/spriteFrames';

export type ProjectileOwner = 'player' | 'enemy';
export type ProjectileKind = 'star_blast' | 'death_glare' | 'chin_wave' | 'retcon_bolt' | 'kunai' | 'corvid_swoop';

export class ProjectileEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Ellipse;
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

  constructor(
    scene: Phaser.Scene,
    owner: ProjectileOwner,
    kind: ProjectileKind,
    playerIndex: 0 | 1,
    x: number,
    groundY: number,
    z: number,
    facing: 1 | -1,
    damage: number
  ) {
    this.owner = owner;
    this.kind = kind;
    this.playerIndex = playerIndex;
    this.worldX = x;
    this.groundY = groundY;
    this.z = z;
    this.facing = facing;
    this.damage = damage;
    this.piercing = kind === 'death_glare' || kind === 'chin_wave' || kind === 'corvid_swoop';

    let texture = 'fx';
    let frame: number = FX_FRAMES.star_burst[0];
    let speed = 220;
    let life = 900;
    let scaleX = 1;
    let scaleY = 1;
    let tint = 0xffffff;

    if (kind === 'star_blast') {
      frame = FX_FRAMES.star_burst[1];
      speed = 230;
      life = 850;
      tint = 0xffe46b;
    } else if (kind === 'death_glare') {
      frame = FX_FRAMES.death_glare[0];
      speed = 320;
      life = 520;
      scaleX = 1.45;
      scaleY = 0.72;
      tint = 0xff3b5c;
    } else if (kind === 'chin_wave') {
      frame = FX_FRAMES.rage_ring[1];
      speed = 195;
      life = 780;
      scaleX = 1.1;
      scaleY = 0.65;
      tint = 0xffa834;
    } else if (kind === 'retcon_bolt') {
      frame = FX_FRAMES.hit_heavy[1];
      speed = 135;
      life = 1500;
      scaleX = 0.62;
      scaleY = 0.62;
      tint = 0xc084fc;
    } else if (kind === 'kunai') {
      texture = 'items';
      frame = 7;
      speed = 280;
      life = 800;
    } else if (kind === 'corvid_swoop') {
      texture = 'corvid';
      frame = 2;
      speed = 275;
      life = 920;
      scaleX = 1.15;
      scaleY = 1.15;
      tint = 0xd8b4fe;
    }

    this.vx = facing * speed;
    this.lifeMs = life;

    this.shadow = scene.add.ellipse(Math.round(x), Math.round(groundY + 1), kind === 'corvid_swoop' ? 18 : 12, 3, 0x05050a, 0.35);
    this.shadow.setDepth(groundY - 1);

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY - z), texture, frame);
    this.sprite.setFlipX(facing === -1);
    this.sprite.setScale(scaleX, scaleY);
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
    if (this.kind === 'star_blast' || this.kind === 'retcon_bolt') {
      this.sprite.angle += this.facing * 420 * dtSec;
    }
    this.shadow.setPosition(Math.round(this.worldX), Math.round(this.groundY + 1));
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
