import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { STAGE_DEPTHS } from '../config/display';
import type { PickupEntity } from './Pickup';

/**
 * Cheeky Glasgow Stage 1-2 food-stealing seagull set-piece (480x360 calibrated).
 * Swoops toward an exact unattended food pickup — punch or throw a weapon at it for +500 bonus points!
 */
export class SeagullEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  private readonly shadowBaseScaleX: number;
  private readonly shadowBaseScaleY: number;
  public readonly targetPickup: PickupEntity | null;
  public worldX: number;
  public groundY: number;
  public z = 120;
  public targetX: number;
  public targetY: number;
  public state: 'swoop' | 'flee' | 'done' = 'swoop';
  public dead = false;
  private dir: 1 | -1;

  constructor(
    scene: Phaser.Scene,
    startX: number,
    targetX: number,
    targetY: number,
    targetPickup: PickupEntity | null = null
  ) {
    this.worldX = startX;
    this.targetX = targetX;
    this.targetY = targetY;
    this.groundY = targetY;
    this.targetPickup = targetPickup;
    this.dir = targetX >= startX ? 1 : -1;

    const sw = 28;
    const sh = 7;
    if (scene.textures.exists('shadow-soft')) {
      this.shadow = scene.add.image(Math.round(startX), Math.round(targetY + 2), 'shadow-soft');
      this.shadowBaseScaleX = sw / 64;
      this.shadowBaseScaleY = sh / 24;
      this.shadow.setAlpha(0.68);
    } else {
      this.shadow = scene.add.ellipse(Math.round(startX), Math.round(targetY + 2), sw, sh, 0x05050a, 0.4);
      this.shadowBaseScaleX = 1;
      this.shadowBaseScaleY = 1;
    }
    this.shadow.setDepth(targetY - 1);

    this.sprite = scene.add.sprite(Math.round(startX), Math.round(targetY - this.z), 'seagull', 0);
    this.sprite.setFlipX(this.dir === -1);
    this.sprite.setDepth(STAGE_DEPTHS.SEAGULL);
    if (scene.anims.exists('seagull:flap')) {
      this.sprite.play('seagull:flap');
    }
    fmSynth.sfx('seagull');
  }

  public scareAway(): void {
    if (this.state !== 'swoop') return;
    this.state = 'flee';
    fmSynth.sfx('seagull');
  }

  public update(dtSec: number): boolean {
    // Returns true if it successfully steals the targeted food!
    if (this.dead) return false;
    if (this.state === 'swoop') {
      if (this.targetPickup && this.targetPickup.collected) {
        this.state = 'flee';
      } else {
        const dx = this.targetX - this.worldX;
        this.worldX += Math.sign(dx || 1) * 142 * dtSec;
        this.z = Math.max(12, this.z - 64 * dtSec);
        if (Math.abs(dx) < 16 && this.z <= 22) {
          this.state = 'flee';
          this.syncVisuals();
          return true;
        }
      }
    } else {
      this.worldX += this.dir * 240 * dtSec;
      this.z += 135 * dtSec;
      if (this.z > 240) {
        this.destroy();
        return false;
      }
    }
    this.syncVisuals();
    return false;
  }

  private syncVisuals(): void {
    const rx = Math.round(this.worldX);
    this.sprite.setPosition(rx, Math.round(this.groundY - this.z));
    const sc = Math.max(0.35, 1 - this.z / 200);
    this.shadow.setPosition(rx, Math.round(this.groundY + 2));
    this.shadow.setScale(this.shadowBaseScaleX * sc, this.shadowBaseScaleY * sc);
    this.shadow.setAlpha(Math.max(0.12, 0.72 * sc));
  }

  public destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
