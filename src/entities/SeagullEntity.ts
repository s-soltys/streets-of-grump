import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { STAGE_DEPTHS } from '../config/display';

/**
 * Cheeky Glasgow Stage 1-2 food-stealing seagull set-piece (480x360 calibrated).
 * Swoops toward unattended food pickups — punch or throw a weapon at it for +500 bonus points!
 */
export class SeagullEntity {
  public readonly sprite: Phaser.GameObjects.Sprite;
  public worldX: number;
  public groundY: number;
  public z = 120;
  public targetX: number;
  public targetY: number;
  public state: 'swoop' | 'flee' | 'done' = 'swoop';
  public dead = false;
  private dir: 1 | -1;

  constructor(scene: Phaser.Scene, startX: number, targetX: number, targetY: number) {
    this.worldX = startX;
    this.targetX = targetX;
    this.targetY = targetY;
    this.groundY = targetY;
    this.dir = targetX >= startX ? 1 : -1;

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
    // Returns true if it successfully steals the food!
    if (this.dead) return false;
    if (this.state === 'swoop') {
      const dx = this.targetX - this.worldX;
      this.worldX += Math.sign(dx || 1) * 142 * dtSec;
      this.z = Math.max(12, this.z - 64 * dtSec);
      this.sprite.setPosition(Math.round(this.worldX), Math.round(this.groundY - this.z));
      if (Math.abs(dx) < 16 && this.z <= 22) {
        this.state = 'flee';
        return true;
      }
    } else {
      this.worldX += this.dir * 240 * dtSec;
      this.z += 135 * dtSec;
      this.sprite.setPosition(Math.round(this.worldX), Math.round(this.groundY - this.z));
      if (this.z > 240) {
        this.dead = true;
        this.sprite.destroy();
      }
    }
    return false;
  }

  public destroy(): void {
    this.dead = true;
    this.sprite.destroy();
  }
}
