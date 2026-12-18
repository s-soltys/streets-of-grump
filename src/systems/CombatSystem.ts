import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { ITEM_DEFS } from '../data/items';
import { FX_FRAMES } from '../data/spriteFrames';
import type { BikerEnemy } from '../entities/BikerEnemy';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { PropEntity } from '../entities/Prop';
import type { SeagullEntity } from '../entities/SeagullEntity';
import type { ItemType } from '../types/game';
import { sessionStore } from './SessionStore';

export interface CombatCallbacks {
  onHitstop: (ms: number) => void;
  onShake: (intensity: number, durationMs: number) => void;
  onEnemyHit: (enemy: EnemyEntity, killed: boolean, playerIndex: 0 | 1) => void;
  onDropPickup: (item: ItemType, x: number, groundY: number) => void;
  onPopup: (text: string, x: number, y: number, color: number) => void;
  onBikerKnockOff: (biker: BikerEnemy, playerIndex: 0 | 1) => void;
  onComboHit: (playerIndex: 0 | 1) => void;
  onExplosion: (x: number, groundY: number, playerIndex: 0 | 1) => void;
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
    if (tint !== undefined) sprite.setTint(tint);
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
    bikers: BikerEnemy[],
    props: PropEntity[],
    seagull: SeagullEntity | null
  ): boolean {
    const hb = fighter.activeHitbox;
    if (!hb) return false;
    let connected = false;

    const weaponDef = fighter.equippedWeapon ? ITEM_DEFS[fighter.equippedWeapon] : null;
    const isWeaponSwing = fighter.state === 'weapon_swing';
    const bonusDmg = isWeaponSwing && weaponDef ? weaponDef.value : 0;
    const canBreakBlock =
      fighter.state === 'jump_kick' ||
      fighter.state === 'blitz' ||
      fighter.state === 'finisher' ||
      fighter.state === 'special_def' ||
      isWeaponSwing;

    // 1. Check enemies within 2.5D depth lane
    for (const enemy of enemies) {
      if (enemy.dead || enemy.state === 'dying' || fighter.hitTargets.has(enemy)) continue;
      const dx = Math.abs(enemy.worldX - hb.x);
      const dy = Math.abs(enemy.groundY - hb.groundY);
      const hitReachX = hb.reachX * 0.55 + (enemy.def.isBoss ? 20 : 14);

      if (dx <= hitReachX && dy <= hb.depthY) {
        fighter.hitTargets.add(enemy);
        connected = true;
        const dmg = hb.damage + bonusDmg;
        const res = enemy.takeDamage(dmg, hb.facing, hb.knockdown, canBreakBlock);
        const fxX = (fighter.worldX + enemy.worldX) * 0.5 + hb.facing * 4;
        const fxY = enemy.groundY - 28;

        if (res.blocked) {
          this.spawnFx('hit_light', fxX, fxY, hb.facing === -1, 0x99eeff, enemy.groundY + 8);
          fmSynth.sfx('block_clang');
          this.cb.onPopup('BLOCK!', enemy.worldX, enemy.groundY - 56, 0x99eeff);
          this.cb.onHitstop(38);
          continue;
        }

        if (hb.heavy || isWeaponSwing) {
          this.spawnFx('hit_heavy', fxX, fxY, hb.facing === -1, isWeaponSwing ? weaponDef?.slashColor : undefined, enemy.groundY + 8);
          fmSynth.sfx(isWeaponSwing && (fighter.equippedWeapon === 'hero_sword' || fighter.equippedWeapon === 'buster_blade') ? 'sword_slash' : 'hit_heavy');
          this.cb.onHitstop(76);
          this.cb.onShake(2.6, 130);
        } else {
          this.spawnFx('hit_light', fxX, fxY, hb.facing === -1, undefined, enemy.groundY + 8);
          fmSynth.sfx('hit_light');
          this.cb.onHitstop(42);
          this.cb.onShake(1.2, 65);
        }

        this.cb.onComboHit(fighter.playerIndex);

        if (res.killed) {
          const extraLife = sessionStore.addScore(fighter.playerIndex, enemy.def.scoreValue);
          if (extraLife) {
            fmSynth.sfx('pickup_food');
            this.cb.onPopup('1UP!', fighter.worldX, fighter.groundY - 56, 0xffe066);
          }
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(enemy, res.killed, fighter.playerIndex);
      }
    }

    // 2. Check mounted bikers!
    for (const bk of bikers) {
      if (bk.dead || bk.state !== 'charge' || fighter.hitTargets.has(bk)) continue;
      if (Math.abs(bk.worldX - hb.x) <= hb.reachX * 0.6 + 26 && Math.abs(bk.groundY - hb.groundY) <= hb.depthY + 8) {
        fighter.hitTargets.add(bk);
        connected = true;
        if (bk.knockedOffRider()) {
          fmSynth.sfx('hit_heavy');
          this.spawnFx('hit_heavy', bk.worldX, bk.groundY - 24, hb.facing === -1);
          this.cb.onHitstop(86);
          this.cb.onShake(3.2, 160);
          sessionStore.addScore(fighter.playerIndex, 600);
          this.cb.onPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 54, 0xffcf44);
          this.cb.onComboHit(fighter.playerIndex);
          this.cb.onBikerKnockOff(bk, fighter.playerIndex);
        }
      }
    }

    // 3. Check cheeky seagull!
    if (seagull && !seagull.dead && seagull.state === 'swoop' && !fighter.hitTargets.has(seagull)) {
      if (Math.abs(seagull.worldX - hb.x) <= 36 && Math.abs(seagull.groundY - hb.groundY) <= 28) {
        fighter.hitTargets.add(seagull);
        seagull.scareAway();
        sessionStore.addScore(fighter.playerIndex, 500);
        this.spawnFx('hit_light', seagull.worldX, seagull.groundY - seagull.z);
        this.cb.onPopup('SHOO! +500', seagull.worldX, seagull.groundY - 48, 0x38bdf8);
      }
    }

    // 4. Check breakable street props (including EXPLOSIVE red hazard drums!)
    for (const prop of props) {
      if (prop.broken || fighter.hitTargets.has(prop)) continue;
      const dx = Math.abs(prop.worldX - hb.x);
      const dy = Math.abs(prop.groundY - hb.groundY);
      if (dx <= hb.reachX * 0.65 + 16 && dy <= hb.depthY + 4) {
        fighter.hitTargets.add(prop);
        connected = true;
        const broke = prop.hit(hb.damage + bonusDmg);
        this.spawnFx(broke ? 'hit_heavy' : 'hit_light', prop.worldX, prop.groundY - 24, false, undefined, prop.groundY + 6);
        fmSynth.sfx(broke ? (prop.propType === 'hazard_drum' ? 'explosion' : 'crate_break') : 'hit_light');
        this.cb.onShake(broke ? 3.2 : 1.0, broke ? 180 : 50);
        if (broke) {
          sessionStore.addScore(fighter.playerIndex, 250);
          if (prop.propType === 'hazard_drum') {
            this.spawnFx('rage_ring', prop.worldX, prop.groundY - 18, false, 0xff5a26, prop.groundY + 12);
            this.cb.onExplosion(prop.worldX, prop.groundY, fighter.playerIndex);
          } else if (prop.drop) {
            this.cb.onDropPickup(prop.drop, prop.worldX, prop.groundY + 6);
          }
        }
      }
    }

    if (connected && isWeaponSwing && fighter.equippedWeapon) {
      fighter.weaponUses -= 1;
      if (fighter.weaponUses <= 0) {
        this.spawnFx('smoke', fighter.worldX + fighter.facing * 14, fighter.groundY - 26);
        fighter.dropWeapon(false);
      }
    }
    return connected;
  }

  public resolveThrownBowling(enemies: EnemyEntity[]): void {
    for (const thrown of enemies) {
      if (thrown.dead || thrown.state !== 'thrown') continue;
      for (const other of enemies) {
        if (other === thrown || other.dead || other.state === 'dying' || other.state === 'thrown' || thrown.throwHitSet.has(other)) continue;
        if (Math.abs(other.worldX - thrown.worldX) <= 28 && Math.abs(other.groundY - thrown.groundY) <= 18) {
          thrown.throwHitSet.add(other);
          const dir: 1 | -1 = thrown.vx >= 0 ? 1 : -1;
          const res = other.takeDamage(22, dir, true, true);
          this.spawnFx('hit_heavy', other.worldX, other.groundY - 24, dir === -1, undefined, other.groundY + 8);
          fmSynth.sfx('hit_heavy');
          this.cb.onShake(2.4, 120);
          this.cb.onComboHit(thrown.throwOwner);
          if (res.killed) sessionStore.addScore(thrown.throwOwner, other.def.scoreValue);
          this.cb.onEnemyHit(other, res.killed, thrown.throwOwner);
        }
      }
    }
  }
}
