import { fmSynth } from '../audio/fmSynth';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { EnemyBrainId, EnemyShotKind } from '../types/game';
import { CHIN_BRAIN } from './ChinMove';

/** What a brain may do to the world around its enemy. Implemented by StageScene. */
export interface EnemyWorld {
  enemies(): readonly EnemyEntity[];
  fighters(): readonly FighterEntity[];
  comboCount(): number;
  breakCombo(): void;
  /** Takes up to `amount` points and returns what was really there to take. */
  takeScore(fighter: FighterEntity, amount: number): number;
  slow(fighter: FighterEntity, ms: number): void;
  say(enemy: EnemyEntity, text: string, color?: number): void;
  popup(text: string, x: number, y: number, color: number): void;
  /** One of the heroes comments on it. */
  banter(key: string): void;
  /** A normal hit: can be blocked by wake-up frames and dodged at the last moment. */
  hit(fighter: FighterEntity, damage: number, dir: 1 | -1): boolean;
  /** Connects through jumps, dodges and wake-up frames, but leaves the last hit point. False while down. */
  hitForSure(fighter: FighterEntity, damage: number, dir: 1 | -1): boolean;
  shoot(kind: EnemyShotKind, x: number, groundY: number, dir: 1 | -1, damage: number): void;
  flash(ms: number, color: number): void;
  /** What everybody can currently see. */
  view(): { minX: number; maxX: number };
}

export interface EnemyBrain {
  /** While a rooted boss comes up through the floor. */
  rise?(en: EnemyEntity): void;
  /** Every frame, whatever it is doing. */
  tick?(en: EnemyEntity, w: EnemyWorld, dtMs: number): void;
  /** Free to act. Return true to keep the normal AI out of it. */
  think?(en: EnemyEntity, target: FighterEntity, w: EnemyWorld, dtMs: number, arena: readonly [number, number]): boolean;
  /** During a charge, after it moved. */
  charging?(en: EnemyEntity, target: FighterEntity, w: EnemyWorld, arena: readonly [number, number]): void;
  onHit?(en: EnemyEntity, victim: FighterEntity, w: EnemyWorld): void;
  onMiss?(en: EnemyEntity, w: EnemyWorld): void;
  onHurt?(en: EnemyEntity, w: EnemyWorld): void;
  speed?(w: EnemyWorld): number;
}

const RED = 0xff5252;
const GOLD = 0xffcf44;
const CYAN = 0x48e0f0;

/** Turns around at the arena walls. Returns true on the frame it bounces. */
function bounceAtWalls(en: EnemyEntity, arena: readonly [number, number]): boolean {
  const past = en.facing === 1 ? en.worldX >= arena[1] - 34 : en.worldX <= arena[0] + 34;
  if (!past) return false;
  en.facing = en.facing === 1 ? -1 : 1;
  en.vx = Math.abs(en.vx) * en.facing;
  en.attackHitDone = false;
  fmSynth.sfx('wall_bounce');
  return true;
}

export const ENEMY_BRAINS: Readonly<Record<EnemyBrainId, EnemyBrain>> = {
  /** The pram stops for nobody, his friends included. */
  ram: {
    charging(en, _target, w) {
      for (const other of w.enemies()) {
        if (other === en || other.def.isBoss || other.isUntouchable()) continue;
        if (other.state === 'knockdown' || other.state === 'thrown' || other.state === 'grappled') continue;
        if (Math.abs(other.worldX - en.worldX) > 34 || Math.abs(other.groundY - en.groundY) > 20) continue;
        other.takeDamage(Math.min(6, other.hp - 1), en.facing, true, true);
        w.say(other, 'STRIKE!', GOLD);
      }
    }
  },

  /** 60 euros, payable immediately. */
  fine: {
    onHit(en, victim, w) {
      const paid = w.takeScore(victim, 600);
      w.say(en, paid > 0 ? `FINE: -${paid}` : 'NO MONEY? TYPICAL.', RED);
    }
  },

  /** The more noise you make, the faster she gets. */
  quiet_hours: {
    speed: (w) => 1 + Math.min(16, w.comboCount()) * 0.07,
    tick(en, w, dtMs) {
      en.brainMs = Math.max(0, en.brainMs - dtMs);
      if (w.comboCount() < 4) return;
      en.attackCooldownMs -= dtMs * 0.6;
      if (en.brainMs > 0) return;
      en.brainMs = 2600;
      w.say(en, 'IT IS 22:01!', RED);
    }
  },

  /** Not here right now. Comes back at the worst moment. */
  sleeper: {
    think(en, _target, w, dtMs) {
      if (en.awake) return false;
      if (en.hp / en.maxHp < (en.def.tuning?.wakeAtHpRatio ?? 0.999)) {
        en.awake = true;
        en.attackCooldownMs = 250;
        w.say(en, en.def.bystander ? "WHO'S ASKIN'?!" : 'BACK! WHAT DID I MISS?', RED);
        fmSynth.sfx('boss_transform');
        return false;
      }
      en.rest(Boolean(en.def.bystander));
      en.brainMs -= dtMs;
      if (en.brainMs <= 0) {
        en.brainMs = 1700;
        w.say(en, en.def.bystander ? 'Zzz...' : 'AFK', CYAN);
      }
      return true;
    }
  },

  /** Hits once, then leaves with your points. */
  thief: {
    think(en, target, w, _dtMs, arena) {
      if (en.brainCount === 0) return false;
      const goal = en.worldX >= target.worldX ? arena[1] : arena[0];
      en.walkTo(goal, en.groundY, 1.7);
      if (Math.abs(goal - en.worldX) < 30) {
        w.say(en, 'REDISTRIBUTED!', GOLD);
        en.vanish();
      }
      return true;
    },
    onHit(en, victim, w) {
      en.brainCount = w.takeScore(victim, 800);
      if (en.brainCount > 0) w.say(en, `YOINK! -${en.brainCount}`, GOLD);
      else w.say(en, 'COMRADE!', GOLD);
    }
  },

  /** Leave the chicken alone. */
  cucco: {
    think(en, _target, w, dtMs, arena) {
      en.brainMs -= dtMs;
      if (en.brainCount >= 3) {
        if (en.brainMs > 0) return true;
        en.brainMs = 170;
        en.brainCount += 1;
        const prey = w.fighters()[en.brainCount % w.fighters().length];
        const dir = en.brainCount % 2 === 0 ? 1 : -1;
        const view = w.view();
        w.shoot('chicken', dir === 1 ? view.minX - 20 : view.maxX + 20, prey.groundY + (en.brainCount % 5) * 9 - 18, dir, 5);
        if (en.brainCount % 4 === 0) fmSynth.sfx('seagull');
        if (en.brainCount > 24) en.vanish();
        return true;
      }
      if (en.brainMs <= 0) {
        en.brainMs = 900 + Math.random() * 1400;
        en.wanderX = Math.min(arena[1] - 40, Math.max(arena[0] + 40, en.worldX + (Math.random() - 0.5) * 220));
      }
      en.walkTo(en.wanderX, en.groundY, 0.8);
      return true;
    },
    onHurt(en, w) {
      en.hp = en.maxHp;
      if (en.brainCount >= 3) return;
      en.brainCount += 1;
      en.brainMs = 500;
      if (en.brainCount < 3) {
        w.say(en, en.brainCount === 1 ? 'BAWK?' : 'BAWK!!', RED);
        return;
      }
      w.say(en, 'YOU SHOULD NOT HAVE DONE THAT', RED);
      fmSynth.sfx('seagull');
    }
  },

  epilogue: CHIN_BRAIN,

  buzzkill: {
    onHit(en, _victim, w) {
      if (w.comboCount() < 2) return;
      w.breakCombo();
      w.say(en, 'COMBO? NOT ANY MORE.', RED);
    }
  },

  slowmo: {
    onHit(en, victim, w) {
      w.slow(victim, 2200);
      w.say(en, 'TICK... TOCK...', GOLD);
    }
  },

  /** Drops out of the story every few seconds. */
  phase: {
    tick(en, _w, dtMs) {
      const free = en.state === 'walk' || en.state === 'idle';
      en.brainMs -= dtMs;
      if (en.intangible && (en.brainMs <= 0 || !free)) {
        en.intangible = false;
        en.brainMs = 1700;
      } else if (!en.intangible && en.brainMs <= 0 && free) {
        en.intangible = true;
        en.brainMs = 1100;
      }
      if (en.state !== 'dying') en.sprite.setAlpha(en.intangible ? 0.35 : 0.92);
    }
  },

  /** No plan. Runs wall to wall until he falls over his own feet. */
  leeroy: {
    charging(en, _target, w, arena) {
      if (en.brainCount === 0) {
        en.brainCount = 1;
        w.say(en, 'LEEROOOOOOY...', GOLD);
      }
      if (!bounceAtWalls(en, arena)) return;
      en.brainCount += 1;
      if (en.brainCount === 2) w.say(en, '...JENKIIINS!', GOLD);
      if (en.brainCount < 4) return;
      en.brainCount = 0;
      en.makeDizzy(2500);
      w.say(en, 'OW.', CYAN);
    }
  },

  /** Ball around the arena, and the smile. Look away. */
  pinball: {
    think(en, _target, w, dtMs) {
      en.brainMs -= dtMs;
      if (en.brainMs > -6500) return false;
      en.brainMs = 0;
      en.brainCount = 1;
      en.playRoar(1150);
      w.say(en, 'SMILE! DO NOT LOOK!', RED);
      return true;
    },
    tick(en, w) {
      if (en.brainCount !== 1 || en.state !== 'roar' || en.stateTimerMs > 500) return;
      en.brainCount = 0;
      w.flash(160, 0xffffff);
      for (const f of w.fighters()) {
        if ((en.worldX - f.worldX) * f.facing <= 0 || f.invulnMs > 0 || f.z > 0) continue;
        f.setState('hurt', 1000);
        f.playAnim('hurt', false);
        w.say(en, 'THE TEETH!', RED);
      }
    },
    charging(en, target, _w, arena) {
      en.groundY += Math.sign(target.groundY - en.groundY) * 0.6;
      bounceAtWalls(en, arena);
    }
  },

  /** Seven feet of sword, all of it stuck in the floor when he misses. */
  longsword: {
    think(en, _target, w) {
      if (en.brainCount === 0 && en.hp <= en.maxHp * 0.35) {
        en.brainCount = 1;
        en.brainMs = 2400;
        en.playRoar(2500);
        w.say(en, 'ULTIMATE ATTACK', RED);
        w.flash(500, 0xffe4a8);
        fmSynth.sfx('boss_transform');
        return true;
      }
      return false;
    },
    tick(en, w, dtMs) {
      if (en.brainCount !== 1) return;
      en.brainMs -= dtMs;
      if (en.brainMs > 0) return;
      en.brainCount = 2;
      w.flash(420, 0xffffff);
      fmSynth.sfx('explosion');
      for (const f of w.fighters()) f.takeDamage(12, f.worldX >= en.worldX ? 1 : -1, false);
      w.say(en, '12 DAMAGE!', GOLD);
    },
    onMiss(en, w) {
      en.makeDizzy(1300);
      w.say(en, 'STUCK!', CYAN);
    }
  }
};
