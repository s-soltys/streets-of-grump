import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { ITEM_DEFS } from '../data/items';
import { FX_FRAMES } from '../data/spriteFrames';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { PropEntity } from '../entities/Prop';
import type { ItemType } from '../types/game';
import { sessionStore } from './SessionStore';

export interface CombatCallbacks {
  onHitstop: (ms: number) => void;
  onShake: (intensity: number, durationMs: number) => void;
  onEnemyHit: (enemy: EnemyEntity, killed: boolean, playerIndex: 0 | 1) => void;
  onDropPickup: (item: ItemType, x: number, groundY: number) => void;
  onPopup: (text: string, x: number, y: number, color: number) => void;
}

export class CombatSystem {
  private scene: Phaser.Scene;
  private cb: CombatCallbacks;

  constructor(scene: Phaser.Scene, cb: CombatCallbacks) {
    this.scene = scene;
    this.cb = cb;
  }

  public spawnFx(animName: string, x: number, y: number, flipX = false, tint?: number, depth?: number): void {
    const key = `fx:${animName}`;
    const sprite = this.scene.add.sprite(Math.round(x), Math.round(y), 'fx', FX_FRAMES.hit_light[0]);
    sprite.setFlipX(flipX);
    sprite.setDepth(depth ?? 260);
    if (tint !== undefined) {
      sprite.setTint(tint);
    }
    if (this.scene.anims.exists(key)) {
      sprite.play(key);
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sprite.destroy());
    } else {
      this.scene.time.delayedCall(180, () => sprite.destroy());
    }
  }

  public resolveFighterAttack(
    fighter: FighterEntity,
    enemies: EnemyEntity[],
    props: PropEntity[]
  ): boolean {
    const hb = fighter.activeHitbox;
    if (!hb) return false;
    let connected = false;

    const weaponDef = fighter.equippedWeapon ? ITEM_DEFS[fighter.equippedWeapon] : null;
    const bonusDmg = fighter.state === 'weapon_swing' && weaponDef ? weaponDef.value : 0;

    // 1. Check enemies within 2.5D depth lane
    for (const enemy of enemies) {
      if (enemy.dead || enemy.state === 'dying' || fighter.hitTargets.has(enemy)) continue;
      const dx = Math.abs(enemy.worldX - hb.x);
      const dy = Math.abs(enemy.groundY - hb.groundY);
      const hitReachX = hb.reachX * 0.55 + (enemy.def.isBoss ? 18 : 13);

      if (dx <= hitReachX && dy <= hb.depthY) {
        fighter.hitTargets.add(enemy);
        connected = true;
        const dmg = hb.damage + bonusDmg;
        const killed = enemy.takeDamage(dmg, hb.facing, hb.knockdown);
        const fxX = (fighter.worldX + enemy.worldX) * 0.5 + hb.facing * 4;
        const fxY = enemy.groundY - 26;

        if (hb.heavy) {
          this.spawnFx('hit_heavy', fxX, fxY, hb.facing === -1, undefined, enemy.groundY + 8);
          fmSynth.sfx('hit_heavy');
          this.cb.onHitstop(82);
          this.cb.onShake(2.6, 130);
        } else {
          this.spawnFx('hit_light', fxX, fxY, hb.facing === -1, undefined, enemy.groundY + 8);
          fmSynth.sfx('hit_light');
          this.cb.onHitstop(44);
          this.cb.onShake(1.2, 65);
        }

        if (killed) {
          const extraLife = sessionStore.addScore(fighter.playerIndex, enemy.def.scoreValue);
          if (extraLife) {
            fmSynth.sfx('pickup_food');
            this.cb.onPopup('1UP!', fighter.worldX, fighter.groundY - 48, 0xffe066);
          }
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(enemy, killed, fighter.playerIndex);
      }
    }

    // 2. Check breakable street props
    for (const prop of props) {
      if (prop.broken || fighter.hitTargets.has(prop)) continue;
      const dx = Math.abs(prop.worldX - hb.x);
      const dy = Math.abs(prop.groundY - hb.groundY);
      if (dx <= hb.reachX * 0.65 + 16 && dy <= hb.depthY + 4) {
        fighter.hitTargets.add(prop);
        connected = true;
        const broke = prop.hit(hb.damage + bonusDmg);
        this.spawnFx(broke ? 'hit_heavy' : 'hit_light', prop.worldX, prop.groundY - 24, false, undefined, prop.groundY + 6);
        fmSynth.sfx(broke ? 'crate_break' : 'hit_light');
        this.cb.onShake(broke ? 2.4 : 1.0, broke ? 120 : 50);
        if (broke) {
          sessionStore.addScore(fighter.playerIndex, 200);
          if (prop.drop) {
            this.cb.onDropPickup(prop.drop, prop.worldX, prop.groundY + 6);
          }
        }
      }
    }

    // Weapon durability decrement once per swing that connects
    if (connected && fighter.state === 'weapon_swing' && fighter.equippedWeapon) {
      fighter.weaponUses -= 1;
      if (fighter.weaponUses <= 0) {
        this.spawnFx('smoke', fighter.worldX + fighter.facing * 14, fighter.groundY - 22);
        fighter.dropWeapon();
      }
    }

    return connected;
  }

  public resolveThrownBowling(enemies: EnemyEntity[]): void {
    for (const thrown of enemies) {
      if (thrown.dead || thrown.state !== 'thrown') continue;
      for (const other of enemies) {
        if (
          other === thrown ||
          other.dead ||
          other.state === 'dying' ||
          other.state === 'thrown' ||
          thrown.throwHitSet.has(other)
        ) {
          continue;
        }
        const dx = Math.abs(other.worldX - thrown.worldX);
        const dy = Math.abs(other.groundY - thrown.groundY);
        if (dx <= 26 && dy <= 18) {
          thrown.throwHitSet.add(other);
          const dir: 1 | -1 = thrown.vx >= 0 ? 1 : -1;
          const killed = other.takeDamage(20, dir, true);
          this.spawnFx('hit_heavy', other.worldX, other.groundY - 22, dir === -1, undefined, other.groundY + 8);
          fmSynth.sfx('hit_heavy');
          this.cb.onShake(2.2, 110);
          if (killed) {
            sessionStore.addScore(thrown.throwOwner, other.def.scoreValue);
          }
          this.cb.onEnemyHit(other, killed, thrown.throwOwner);
        }
      }
    }
  }
}
