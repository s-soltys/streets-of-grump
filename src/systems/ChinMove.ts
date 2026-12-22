import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { EnemyBrain, EnemyWorld } from './EnemyBrains';

const PARTS = 'chin-parts';
const TIP = 0;
const SKIN = 1;
const DECK = 2;
const SKIN_STAINED = 3;
/** The pieces of skin are 44 px long and overlap, so the bends stay closed. */
const LINK_GAP = 24;
/** Long enough to get up, cross the whole screen and land a proper combo. */
const STUCK_MS = 4400;
/** From the front of the chin back to the middle of its picture. */
const TIP_HALF = 21;
/** The chin's front is held this high over the lane it hits. */
const JAB_HEIGHT = 46;
const JAB_REACH = 270;
/** Out, hold, back. */
const JAB_MS = [260, 110, 280] as const;
const CHIN_DAMAGE = 16;
const GOLD = 0xffcf44;
const CYAN = 0x48e0f0;

type Phase = 'rest' | 'aim' | 'jab' | 'windup' | 'reach' | 'stuck' | 'retract';

/**
 * The last boss: one giant head in a hole in the deck, and all she fights with is her chin. She opens with
 * the unavoidable one, then punches down a lane with it twice, then the unavoidable one again. That one follows
 * people until it has touched everybody, so jumping, dodging and wake-up frames do not help. In return it never
 * takes the last hit point and then sits stuck in the deck.
 */
class ChinMove {
  private phase: Phase = 'rest';
  private ms = 900;
  private turn = 0;
  private jabsLeft = 0;
  private lane = 0;
  private waited = false;
  private explained = false;
  private speed = 0;
  private tipX = 0;
  private tipY = 0;
  private tipDepth = 0;
  private touched = new Set<FighterEntity>();
  private readonly deck: Phaser.GameObjects.Image;
  private readonly tip: Phaser.GameObjects.Image;
  private readonly links: Phaser.GameObjects.Image[] = [];

  constructor(private readonly en: EnemyEntity) {
    const { scene } = en;
    // However fast she is beaten up: everybody gets to see the chin at least once.
    en.scriptedInvincibleFloor = 0.5;
    this.deck = scene.add.image(0, 0, PARTS, DECK).setVisible(false);
    this.tip = scene.add.image(0, 0, PARTS, TIP).setVisible(false);
    en.sprite.once(Phaser.GameObjects.Events.DESTROY, () => {
      for (const part of [this.deck, this.tip, ...this.links]) part.destroy();
    });
  }

  /** The hole she looks out of. */
  public placeDeck(): void {
    const { en } = this;
    this.deck.setPosition(Math.round(en.worldX), Math.round(en.groundY - 8)).setDepth(en.groundY + 0.5).setVisible(true);
    this.deck.setAlpha(en.sprite.alpha);
  }

  public update(w: EnemyWorld, dtMs: number): void {
    const { en } = this;
    this.placeDeck();
    if (en.dead || en.state === 'dying') {
      this.hideChin();
      return;
    }
    // Nobody walks past her.
    for (const f of w.fighters()) f.worldX = Math.min(f.worldX, en.worldX - 84);

    this.ms -= dtMs;
    switch (this.phase) {
      case 'rest':
        if (this.ms <= 0 && en.state === 'idle' && this.prey(w)) this.startAttack(w);
        return;
      case 'aim':
        if (en.state !== 'idle') return this.rest(700); // punched out of it
        en.playAnim('windup', true);
        if (this.ms > 0) return;
        this.phase = 'jab';
        this.ms = JAB_MS[0] + JAB_MS[1] + JAB_MS[2];
        this.touched.clear();
        fmSynth.sfx('weapon_cleave');
        return;
      case 'jab':
        if (en.state !== 'idle') {
          this.hideChin();
          return this.rest(700);
        }
        en.playAnim('attack1', true);
        this.jab(w);
        return;
      case 'windup':
        this.brace('windup');
        if (this.ms <= 0) this.launch(w);
        return;
      case 'reach':
        this.brace('attack1');
        this.reach(w, dtMs);
        return;
      case 'stuck':
        this.drawChin(Math.floor(this.ms / 60) % 2);
        if (this.ms > 0) return;
        this.phase = 'retract';
        this.speed = 900;
        return;
      case 'retract': {
        const [ax, ay] = this.root();
        const done = this.moveTip(ax, ay, (this.speed * dtMs) / 1000);
        if (!done) return this.drawChin(0);
        this.hideChin();
        this.rest(this.angry() ? 700 : 1100);
      }
    }
  }

  private angry(): boolean {
    return this.en.hp <= this.en.maxHp * 0.5;
  }

  private rest(ms: number): void {
    this.phase = 'rest';
    this.ms = ms;
  }

  /** Whoever is still standing and has not met the chin yet, nearest to its tip first. */
  private prey(w: EnemyWorld): FighterEntity | undefined {
    const alive = w.fighters().filter((f) => f.hp > 0 && f.state !== 'ko' && f.state !== 'victory' && !this.touched.has(f));
    return alive.sort((a, b) => Math.abs(a.worldX - this.tipX) - Math.abs(b.worldX - this.tipX))[0];
  }

  private startAttack(w: EnemyWorld): void {
    this.turn += 1;
    if (this.turn % 3 !== 1) {
      this.jabsLeft = this.angry() ? 3 : 2;
      this.aim(w, 560);
      return;
    }
    this.phase = 'windup';
    this.ms = 1050;
    w.say(this.en, 'UNAVOIDABLE CHIN MOVE!', GOLD);
    fmSynth.sfx('boss_warning');
    if (!this.explained) w.banter('epilogue_chin');
    this.explained = true;
  }

  /** Chin up. The lane is fixed now, so there is time to step out of it. */
  private aim(w: EnemyWorld, ms: number): void {
    const target = this.prey(w);
    if (!target) return this.rest(600);
    this.phase = 'aim';
    this.ms = ms;
    this.lane = Phaser.Math.Clamp(target.groundY, 242, 340);
  }

  private jab(w: EnemyWorld): void {
    const { en } = this;
    const [ax, ay] = this.root();
    const [out, hold, back] = JAB_MS;
    const t = out + hold + back - this.ms;
    const reach = t < out ? Phaser.Math.Easing.Quadratic.Out(t / out) : t < out + hold ? 1 : Math.max(0, 1 - (t - out - hold) / back);
    // Into the lane first, then straight along it.
    const aside = Math.min(1, reach * 3);
    this.tipX = ax + en.facing * JAB_REACH * reach;
    this.tipY = Phaser.Math.Linear(ay, this.lane - JAB_HEIGHT, aside);
    this.tipDepth = Phaser.Math.Linear(en.groundY + 1, this.lane + 2, aside);
    this.drawChin(0);
    if (t < out + hold) {
      for (const f of w.fighters()) {
        if (this.touched.has(f) || f.z > 30 || Math.abs(f.groundY - (this.tipY + JAB_HEIGHT)) > 17) continue;
        if (Math.abs(f.worldX - this.tipX) > 30) continue;
        this.touched.add(f);
        w.hit(f, en.def.attackDamage, en.facing);
      }
    }
    if (this.ms > 0) return;
    this.hideChin();
    this.touched.clear();
    this.jabsLeft -= 1;
    if (this.jabsLeft > 0) this.aim(w, this.angry() ? 300 : 400);
    else this.rest(this.angry() ? 900 : 1300);
  }

  /** Nothing interrupts the chin. */
  private brace(anim: string): void {
    this.en.superArmor = 99;
    this.en.playAnim(anim, true);
  }

  /** Left edge of the chin's front in the pose she is in. */
  private root(): [number, number] {
    return [this.en.worldX + this.en.facing * (this.en.state === 'hurt' ? 34 : 60), this.en.groundY - 47];
  }

  private launch(w: EnemyWorld): void {
    this.phase = 'reach';
    this.speed = 300;
    this.waited = false;
    this.touched.clear();
    [this.tipX, this.tipY] = this.root();
    this.tipDepth = this.en.groundY + 1;
    fmSynth.sfx('boss_slam');
    if (!this.prey(w)) this.phase = 'retract';
  }

  private reach(w: EnemyWorld, dtMs: number): void {
    const { en } = this;
    const target = this.prey(w);
    if (!target) return this.getStuck(w);
    // It only gets faster, so running does not help either.
    this.speed += dtMs * 1.1;
    this.tipDepth = target.groundY + 2;
    const there = this.moveTip(target.worldX + 10, target.groundY - 46 - target.z, (this.speed * dtMs) / 1000);
    this.drawChin(0);
    if (!there) return;
    const tried = target.z > 6 || target.invulnMs > 0;
    if (w.hitForSure(target, CHIN_DAMAGE, en.facing)) {
      this.touched.add(target);
      if (tried) w.popup('NICE TRY.', target.worldX, target.groundY - 104, GOLD);
    } else if (!this.waited) {
      // Down or in the middle of a super move. The chin has time.
      this.waited = true;
      w.popup('IT CAN WAIT.', target.worldX, target.groundY - 104, GOLD);
    }
  }

  private getStuck(w: EnemyWorld): void {
    // Flat on the deck and behind the heroes, also when it hit somebody right in front of her.
    this.tipX = Math.max(w.view().minX + 34, Math.min(this.tipX - 26, this.root()[0] - 130));
    this.tipDepth -= 4;
    this.tipY = this.tipDepth - 22;
    this.phase = 'stuck';
    this.ms = STUCK_MS;
    this.touched.clear();
    this.en.scriptedInvincibleFloor = 0;
    this.en.onGroundImpact?.(this.tipX, this.tipDepth, true);
    this.en.makeDizzy(STUCK_MS);
    // Over the deck in front of her, so it does not cover what she just shouted.
    w.popup('CHIN STUCK! HIT HER!', this.en.worldX + this.en.facing * 215, this.en.groundY - 160, CYAN);
    fmSynth.sfx('colossus_stomp');
  }

  private moveTip(x: number, y: number, step: number): boolean {
    const dx = x - this.tipX;
    const dy = y - this.tipY;
    const dist = Math.hypot(dx, dy);
    if (dist <= Math.max(6, step)) {
      this.tipX = x;
      this.tipY = y;
      return true;
    }
    this.tipX += (dx / dist) * step;
    this.tipY += (dy / dist) * step;
    return false;
  }

  /** Her own skin, stretched from the jaw to the front of the chin. It hangs a little and wobbles while it moves. */
  private drawChin(shake: number): void {
    const { en } = this;
    const [ax, ay] = this.root();
    const dx = this.tipX - ax;
    const dy = this.tipY - ay;
    const dist = Math.hypot(dx, dy);
    const flip = en.facing === -1;
    const sag = Math.min(16, dist * 0.06);
    const wobble = this.phase === 'stuck' ? 0 : 3;
    const curve = (t: number): number => Math.sin(t * Math.PI) * (sag + Math.sin(t * 9 - this.ms * 0.02) * wobble);
    const turn = (angle: number): number => (flip ? Phaser.Math.Angle.Wrap(angle - Math.PI) : angle);
    const length = Math.max(0, dist - TIP_HALF * 2);
    const count = length > 0 ? Math.ceil(length / LINK_GAP) + 1 : 0;
    while (this.links.length < count) {
      this.links.push(en.scene.add.image(0, 0, PARTS, this.links.length % 4 === 1 ? SKIN_STAINED : SKIN));
    }
    this.links.forEach((link, i) => {
      link.setVisible(i < count);
      if (i >= count) return;
      const t = Math.min(length, i * LINK_GAP) / dist;
      const slope = Math.atan2(dy + (curve(t + 0.02) - curve(t - 0.02)) / 0.04, dx);
      link.setPosition(Math.round(ax + dx * t), Math.round(ay + dy * t + curve(t) + (i % 2 ? shake : -shake)));
      link.setRotation(turn(slope)).setFlipX(flip).setScale(1, 0.78 + 0.16 * t);
      link.setDepth(Phaser.Math.Linear(en.groundY + 0.6, this.tipDepth, t) + i * 0.001);
    });
    const angle = Math.atan2(dy, dx);
    this.tip
      .setVisible(true)
      .setFlipX(flip)
      .setRotation(turn(angle))
      .setPosition(Math.round(this.tipX - Math.cos(angle) * TIP_HALF), Math.round(this.tipY - Math.sin(angle) * TIP_HALF + shake))
      .setDepth(this.tipDepth + 0.1);
  }

  private hideChin(): void {
    this.tip.setVisible(false);
    for (const link of this.links) link.setVisible(false);
  }
}

const moves = new WeakMap<EnemyEntity, ChinMove>();

function moveOf(en: EnemyEntity): ChinMove {
  let move = moves.get(en);
  if (!move) moves.set(en, (move = new ChinMove(en)));
  return move;
}

export const CHIN_BRAIN: EnemyBrain = {
  rise: (en) => moveOf(en).placeDeck(),
  tick: (en, w, dtMs) => moveOf(en).update(w, dtMs),
  think: () => true
};
