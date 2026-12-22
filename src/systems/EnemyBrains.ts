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
const GREEN = 0x4ade80;
const PINK = 0xf472b6;

// brainStep of the Necromancer
const STEED_CALLED = 1;
const IN_LOVE = 2;
const LOVE_MS = 1700;

// brainStep of the Samurai Abstinence Patrol
const TRUCE = 1;
const TRUCE_BROKEN = 2;
const SUPPORT_GAP_PX = 96;
const NO_FUN = ['NO DRINKING!', 'NO DANCING!', 'BED BY NINE!'];

const LESSON_MS = 1450;
const LESSON_LINES = 3;
const LESSONS: readonly (readonly string[])[] = [
  ['PRESS ATTACK TO ATTACK.', 'PRESS JUMP TO JUMP.', 'DO NOT PRESS BOTH YET.'],
  ['THIS IS THE FLOOR.', 'YOU ARE STANDING ON IT.', 'VERY GOOD.'],
  ['TO SKIP THIS TEXT...', '...READ ALL OF IT FIRST.', 'THEN WAIT.']
];

/** Next line of the current lesson. */
function teach(en: EnemyEntity, w: EnemyWorld): void {
  en.brainMs = LESSON_MS;
  w.say(en, LESSONS[en.brainCount % LESSONS.length][en.brainStep - 1], GOLD);
  fmSynth.sfx('banter_pop');
}

function breakTruce(en: EnemyEntity, partner: EnemyEntity | undefined, w: EnemyWorld, line: string): void {
  for (const samurai of [en, partner]) {
    if (!samurai) continue;
    samurai.brainStep = TRUCE_BROKEN;
    samurai.brainMs = 0;
    samurai.attackCooldownMs = 0;
  }
  w.say(en, line, RED);
}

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

  /** A scythe that gets stuck in the floor, a horse that does not, and one honest attempt at love. */
  necromancer: {
    think(en, target, w) {
      if (en.brainStep !== 0 || en.brainMs < (en.getBossPhase() >= 2 ? 6200 : 7400)) return false;
      const view = w.view();
      // It comes from the far side, so there is always time to jump or step out of its lane.
      en.brainCount = target.worldX > (view.minX + view.maxX) / 2 ? 1 : -1;
      en.brainLane = target.groundY;
      en.brainStep = STEED_CALLED;
      en.brainMs = 0;
      en.playRoar(900);
      w.say(en, 'BONES! HERE, BOY!', GREEN);
      w.popup('NEEEIGH!', en.brainCount === 1 ? view.minX + 44 : view.maxX - 44, en.brainLane - 40, GOLD);
      fmSynth.sfx('boss_warning');
      return true;
    },
    tick(en, w, dtMs) {
      if (en.state === 'dying') return;
      // Everybody should meet the horse early on.
      if (en.brainMs === 0 && en.brainStep === 0 && en.hp === en.maxHp) en.brainMs = 5200;
      en.brainMs += dtMs;
      if (!en.awake && en.hp <= en.maxHp * 0.35) {
        en.awake = true;
        en.brainStep = IN_LOVE;
        en.brainMs = 0;
        en.makeDizzy(LOVE_MS);
        w.banter('necro_love');
        w.say(en, '...LOVE?', PINK);
        return;
      }
      if (en.brainStep === STEED_CALLED && en.brainMs >= 850) {
        en.brainStep = 0;
        en.brainMs = 0;
        const view = w.view();
        const dir = en.brainCount === 1 ? 1 : -1;
        const herd = en.getBossPhase() >= 2 ? 2 : 1;
        for (let i = 0; i < herd; i++) {
          const x = (dir === 1 ? view.minX : view.maxX) - dir * (70 + i * 190);
          const lane = en.brainLane + i * (en.brainLane > 284 ? -34 : 34);
          w.shoot('steed', x, lane, dir, 14);
        }
        fmSynth.sfx('colossus_stomp');
      } else if (en.brainStep === IN_LOVE && en.brainMs >= LOVE_MS) {
        en.brainStep = 0;
        en.brainMs = 5400;
        en.playRoar(600);
        w.say(en, '...NO.', RED);
        fmSynth.sfx('boss_transform');
      }
    },
    onMiss(en, w) {
      en.makeDizzy(1300);
      w.say(en, 'STUCK!', CYAN);
    }
  },

  /** Two samurai against drinks, dancing and staying up late. One attacks while the other lectures. */
  abstinence: {
    think(en, target, w, _dtMs, arena) {
      if (en.brainStep === TRUCE) {
        en.rest(false);
        return true;
      }
      if (en.duoRole !== 'support' || Math.abs(en.worldX - target.worldX) < 58) return false;
      // Whoever does not lead waits on the other side, so the hero is always between the two.
      const leader = w.enemies().find((e) => e !== en && e.duoRole === 'primary');
      const side = leader && leader.worldX > target.worldX ? -1 : 1;
      const goal = target.worldX + side * SUPPORT_GAP_PX;
      const reachable = goal > arena[0] + 24 && goal < arena[1] - 24;
      // Next to a wall there is no other side, so he stays further back in another lane.
      const x = reachable ? goal : target.worldX - side * (SUPPORT_GAP_PX + 60);
      const lane = target.groundY + (target.groundY > 284 ? -30 : 30);
      en.walkTo(x, lane, 0.9);
      if (en.state === 'idle') en.facing = target.worldX >= en.worldX ? 1 : -1;
      return true;
    },
    tick(en, w, dtMs) {
      if (en.state === 'dying') return;
      const partner = w.enemies().find((e) => e !== en && e.def.brain === 'abstinence' && !e.dead && e.state !== 'dying');
      if (!partner) {
        if (!en.awake) return;
        en.awake = false;
        en.duoRole = 'solo';
        en.brainStep = TRUCE_BROKEN;
        en.attackCooldownMs = 0;
        en.playRoar(700);
        w.say(en, 'NOW I AM UP PAST NINE!', RED);
        return;
      }
      en.awake = true;
      if (en.def.type !== 'neverbone') return; // one of them keeps the clock

      en.brainMs += dtMs;
      if (en.brainStep === TRUCE) {
        if (en.brainMs >= 2600) breakTruce(en, partner, w, 'WE LIED. LYING IS ALLOWED.');
        return;
      }
      if (en.brainStep === 0 && en.hp + partner.hp <= (en.maxHp + partner.maxHp) / 2) {
        en.brainStep = partner.brainStep = TRUCE;
        en.brainMs = 0;
        w.say(en, 'TRUCE? HERBAL TEA?', CYAN);
        return;
      }
      if (en.duoRole === 'solo' || en.brainMs >= 4500) {
        en.brainMs = 0;
        const leads = en.duoRole !== 'primary';
        en.duoRole = leads ? 'primary' : 'support';
        partner.duoRole = leads ? 'support' : 'primary';
        en.flankSign = -1;
        partner.flankSign = 1;
      }
    },
    onHit(en, _victim, w) {
      if (w.comboCount() >= 2) w.breakCombo();
      w.say(en, NO_FUN[en.brainCount++ % NO_FUN.length], RED);
    },
    onHurt(en, w) {
      if (en.brainStep === TRUCE) {
        const partner = w.enemies().find((e) => e !== en && e.brainStep === TRUCE);
        breakTruce(en, partner, w, 'NO TOUCHING!');
        return;
      }
      en.brainLane += 1;
      if (en.brainLane % 6 === 1) w.say(en, 'NO TOUCHING!', PINK);
    }
  },

  /** Three lines of explanation that nobody can interrupt, then questions. That is when it hurts. */
  tutorial: {
    think(en, _target, w) {
      if (en.brainStep === 0) {
        if (en.brainMs > 0) return false;
        en.brainStep = 1;
        en.brainLane = 0;
        en.scriptedInvincibleFloor = (en.hp - 0.5) / en.maxHp;
        teach(en, w);
      }
      en.rest(false);
      return true;
    },
    tick(en, w, dtMs) {
      if (en.state === 'dying') return;
      en.brainMs -= dtMs;
      if (en.brainStep === 0 || en.brainMs > 0) return;
      en.brainStep += 1;
      if (en.brainStep <= LESSON_LINES) {
        teach(en, w);
      } else if (en.brainStep === LESSON_LINES + 1) {
        en.scriptedInvincibleFloor = 0;
        en.brainCount += 1;
        en.brainMs = 2600;
        en.makeDizzy(2600);
        w.say(en, 'ANY QUESTIONS?', CYAN);
      } else {
        en.brainStep = 0;
        en.brainMs = 7500;
      }
    },
    onHurt(en, w) {
      if (en.brainStep < 1 || en.brainStep > LESSON_LINES || en.brainLane >= 2) return;
      en.brainLane += 1;
      en.brainMs = LESSON_MS;
      w.say(en, en.brainLane === 1 ? 'NO HITTING IN CLASS!' : 'AS I WAS SAYING...', RED);
    }
  }
};
