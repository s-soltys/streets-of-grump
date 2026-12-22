import type Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import type { EnemyEntity } from './Enemy';
import type { FighterEntity } from './Fighter';

const FOOT_Y = 68;
const CELL = 72;
const TROT = [0, 1, 2, 3];
const STAND = 4;
const EAT = 5;
const ROLL = 6;
const SHOUT = 7;

const TROT_SPEED = 205;
const FOLLOW_SPEED = 175;
const CHARGE_RANGE = 230;
const CHARGE_EVERY_MS = 6500;
const EAT_MS = 1900;

export interface JimothyWorld {
  enemies: readonly EnemyEntity[];
  leader: FighterEntity;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  onBowl(enemy: EnemyEntity, dir: 1 | -1): void;
  /** He leaves the other half. */
  onLeftovers(x: number, groundY: number): void;
}

type State = 'pop' | 'trot' | 'follow' | 'charge' | 'eat';

/**
 * Pitch P115: Jimothy, the raccoon with the very short spine who became famous in Seattle in summer 2026.
 * Nobody can hurt him and he is never the joke. He simply walks through people who stand in his way.
 *
 *   cameo      jumps out of a trash bin, bowls over everybody on his way out, leaves half a kebab
 *   companion  trots behind the hero, charges every few seconds, eats when it is quiet
 */
export class JimothyEntity {
  public dead = false;
  public worldX: number;
  public groundY: number;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly shadow: Phaser.GameObjects.Ellipse;
  private state: State;
  private ms = 0;
  private z = 0;
  private dir: 1 | -1 = 1;
  private chargeWaitMs = 2500;
  private quietMs = 0;
  private hasEaten = false;
  private readonly bowled = new Set<EnemyEntity>();

  constructor(scene: Phaser.Scene, private readonly mode: 'cameo' | 'companion', x: number, groundY: number) {
    this.worldX = x;
    this.groundY = groundY;
    this.state = mode === 'cameo' ? 'pop' : 'follow';
    this.shadow = scene.add.ellipse(x, groundY + 1, 44, 9, 0x05050a, 0.45);
    this.sprite = scene.add.sprite(x, groundY, 'jimothy', STAND).setOrigin(0.5, FOOT_Y / CELL);
    this.draw(mode === 'cameo' ? SHOUT : STAND);
  }

  public update(dtSec: number, dtMs: number, w: JimothyWorld): void {
    if (this.dead) return;
    this.ms += dtMs;
    switch (this.state) {
      case 'pop': {
        // One high jump out of the bin, a look around, then off he goes.
        this.z = Math.max(0, Math.sin(Math.min(1, this.ms / 420) * Math.PI) * 46);
        const target = this.nearest(w, 400);
        if (target) this.dir = target.worldX >= this.worldX ? 1 : -1;
        this.draw(this.ms < 420 ? ROLL : SHOUT);
        if (this.ms > 900) this.enter(target ? 'trot' : 'eat');
        return;
      }
      case 'trot':
        this.steerTo(this.nearest(w, 260, true)?.groundY ?? this.groundY, dtSec);
        this.worldX += this.dir * TROT_SPEED * dtSec;
        this.bowl(w);
        this.trot();
        if (this.worldX < w.minX - 60 || this.worldX > w.maxX + 60) this.destroy();
        return;
      case 'eat':
        this.draw(EAT, this.ms % 420 < 90 ? 1 : 0);
        if (this.mode === 'companion') {
          if (this.nearest(w, CHARGE_RANGE + 80) || Math.abs(w.leader.worldX - this.worldX) > 120) this.enter('follow');
        } else if (this.ms > EAT_MS) {
          if (!this.hasEaten) w.onLeftovers(this.worldX, this.groundY);
          this.hasEaten = true;
          this.enter('trot');
        }
        return;
      case 'follow':
        this.follow(w, dtSec, dtMs);
        return;
      case 'charge': {
        this.steerTo(this.nearest(w, 260, true)?.groundY ?? this.groundY, dtSec);
        this.worldX += this.dir * TROT_SPEED * 1.35 * dtSec;
        this.bowl(w);
        this.draw(ROLL);
        this.sprite.setAngle((this.dir * this.ms * 0.9) % 360).setOrigin(0.5, 0.52);
        this.sprite.y -= 24;
        if (this.ms > 900 || this.worldX < w.minX + 24 || this.worldX > w.maxX - 24) this.enter('follow');
      }
    }
  }

  private follow(w: JimothyWorld, dtSec: number, dtMs: number): void {
    const { leader } = w;
    this.chargeWaitMs -= dtMs;
    const target = this.nearest(w, CHARGE_RANGE);
    this.quietMs = target ? 0 : this.quietMs + dtMs;
    if (target && this.chargeWaitMs <= 0) {
      this.dir = target.worldX >= this.worldX ? 1 : -1;
      this.chargeWaitMs = CHARGE_EVERY_MS;
      this.enter('charge');
      fmSynth.sfx('weapon_throw');
      return;
    }
    // Beside the hero, a little further back, so he never covers anybody.
    const goalX = Math.max(w.minX + 30, leader.worldX - leader.facing * 62);
    const goalY = Math.max(w.minY, Math.min(w.maxY, leader.groundY - 12));
    const dx = goalX - this.worldX;
    const far = Math.abs(dx) > (this.sprite.frame.name === String(STAND) ? 34 : 6);
    if (Math.abs(dx) > 420) this.worldX = goalX - Math.sign(dx) * 420;
    if (far) {
      this.dir = dx > 0 ? 1 : -1;
      this.worldX += this.dir * Math.min(Math.abs(dx), FOLLOW_SPEED * (Math.abs(dx) > 140 ? 1.5 : 1) * dtSec);
      this.steerTo(goalY, dtSec);
      this.trot();
      return;
    }
    this.dir = leader.facing;
    this.draw(STAND);
    if (this.quietMs > 3000 && Math.abs(leader.vx) < 1) this.enter('eat');
  }

  private enter(state: State): void {
    this.state = state;
    this.ms = 0;
    this.z = 0;
    this.quietMs = 0;
    this.bowled.clear();
    this.sprite.setAngle(0).setOrigin(0.5, FOOT_Y / CELL);
  }

  private nearest(w: JimothyWorld, range: number, aheadOnly = false): EnemyEntity | undefined {
    let best: EnemyEntity | undefined;
    let bestDist = range;
    for (const en of w.enemies) {
      if (en.isUntouchable() || en.isBystander() || this.bowled.has(en)) continue;
      const dx = en.worldX - this.worldX;
      if (aheadOnly && dx * this.dir < 0) continue;
      const dist = Math.abs(dx) + Math.abs(en.groundY - this.groundY);
      if (dist >= bestDist) continue;
      bestDist = dist;
      best = en;
    }
    return best;
  }

  private bowl(w: JimothyWorld): void {
    for (const en of w.enemies) {
      if (this.bowled.has(en) || en.isUntouchable() || en.isBystander()) continue;
      if (en.state === 'knockdown' || en.state === 'thrown' || en.state === 'grappled') continue;
      if (Math.abs(en.worldX - this.worldX) > 34 || Math.abs(en.groundY - this.groundY) > 20) continue;
      this.bowled.add(en);
      w.onBowl(en, this.dir);
    }
  }

  private steerTo(y: number, dtSec: number): void {
    const dy = y - this.groundY;
    this.groundY += Math.sign(dy) * Math.min(Math.abs(dy), 70 * dtSec);
  }

  private trot(): void {
    const step = Math.floor(this.ms / 105) % TROT.length;
    this.draw(TROT[step]);
  }

  private draw(frame: number, nod = 0): void {
    const x = Math.round(this.worldX);
    if (Number(this.sprite.frame.name) !== frame) this.sprite.setFrame(frame);
    this.sprite.setFlipX(this.dir === -1).setPosition(x, Math.round(this.groundY - this.z + nod)).setDepth(this.groundY);
    this.shadow.setPosition(x, Math.round(this.groundY + 1)).setScale(1 - this.z / 110).setDepth(this.groundY - 1);
  }

  public destroy(): void {
    if (this.dead) return;
    this.dead = true;
    this.sprite.destroy();
    this.shadow.destroy();
  }
}
