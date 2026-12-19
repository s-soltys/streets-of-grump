import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { STAGE_DEPTHS } from '../config/display';
import { ITEM_DEFS, getWeaponTiming } from '../data/items';
import { FX_FRAMES } from '../data/spriteFrames';
import type { BikerEnemy } from '../entities/BikerEnemy';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { ProjectileEntity } from '../entities/Projectile';
import type { PropEntity } from '../entities/Prop';
import type { SeagullEntity } from '../entities/SeagullEntity';
import type { ItemType, WeaponType } from '../types/game';
import { featureFlags } from './FeatureFlags';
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
  onHitZoom?: (scale: number, durationMs: number) => void;
  onArmorBreak?: (enemy: EnemyEntity, playerIndex: 0 | 1) => void;
  onThrownWeaponBounce?: (weaponType: WeaponType, x: number, groundY: number, remainingUses: number) => void;
}

export class CombatSystem {
  private scene: Phaser.Scene;
  private cb: CombatCallbacks;

  constructor(scene: Phaser.Scene, cb: CombatCallbacks) {
    this.scene = scene;
    this.cb = cb;
  }

  public spawnFx(
    animName: string,
    x: number,
    y: number,
    flipX = false,
    tint?: number,
    depth?: number,
    scale = 1
  ): void {
    const key = `fx:${animName}`;
    const sprite = this.scene.add.sprite(Math.round(x), Math.round(y), 'fx', FX_FRAMES.hit_light[0]);
    sprite.setFlipX(flipX);
    if (scale !== 1) sprite.setScale(scale);
    sprite.setDepth(depth ?? STAGE_DEPTHS.POPUP - 4);
    if (tint !== undefined) sprite.setTint(tint);
    if (this.scene.anims.exists(key)) {
      sprite.play(key);
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sprite.destroy());
    } else {
      this.scene.time.delayedCall(180, () => sprite.destroy());
    }
  }

  /** Directional impact sparks & material shatter shards (gated by hitSparksAndTrails & piPerformanceMode). */
  public spawnImpactSparks(x: number, y: number, dir: 1 | -1, color: number, count = 5, burst = false): void {
    if (!featureFlags.isEnabled('hitSparksAndTrails')) return;
    const n = featureFlags.isEnabled('piPerformanceMode') ? Math.min(2, count) : count;
    for (let i = 0; i < n; i++) {
      const ang = burst
        ? (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.4
        : (dir === 1 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.25;
      const dist = (burst ? 24 : 28) + Math.random() * 24;
      const w = burst ? 4 : 7;
      const h = burst ? 4 : 2;
      const spark = this.scene.add.rectangle(Math.round(x), Math.round(y), w, h, i % 2 === 0 ? 0xffffff : color, 0.95);
      spark.setRotation(ang);
      spark.setDepth(STAGE_DEPTHS.POPUP - 2);
      this.scene.tweens.add({
        targets: spark,
        x: Math.round(x + Math.cos(ang) * dist),
        y: Math.round(y + Math.sin(ang) * dist + (burst ? 12 : 0)),
        alpha: 0,
        scaleX: 0.35,
        duration: burst ? 260 : 165,
        ease: 'Quad.easeOut',
        onComplete: () => spark.destroy()
      });
    }
  }

  private maybeHitZoom(scale: number, durationMs: number): void {
    if (featureFlags.isEnabled('dynamicHitZoom')) {
      this.cb.onHitZoom?.(scale, durationMs);
    }
  }

  private maybeDamageNumber(dmg: number, x: number, y: number, crit = false): void {
    if (!featureFlags.isEnabled('damageNumbers')) return;
    this.cb.onPopup(crit ? `${dmg}!` : `${dmg}`, x, y, crit ? 0xffe066 : 0xffffff);
  }

  public resolveFighterAttack(
    fighter: FighterEntity,
    enemies: EnemyEntity[],
    bikers: BikerEnemy[],
    props: PropEntity[],
    seagull: SeagullEntity | null
  ): boolean {
    const hb = fighter.activeHitbox;
    if (!hb || !fighter.isHitboxActiveNow()) return false;
    let connected = false;
    let hitLivingTarget = false;

    const weaponDef = fighter.equippedWeapon ? ITEM_DEFS[fighter.equippedWeapon] : null;
    const isWeaponAttack = Boolean(hb.isWeapon) || fighter.isWeaponAttackState();
    const weaponProfile = weaponDef?.weaponProfile;
    const weaponTiming = fighter.equippedWeapon ? getWeaponTiming(fighter.equippedWeapon) : null;

    // Legacy fallback: if caller didn't pre-bake weapon damage via hb.isWeapon, add weapon value once
    const legacyBonusDmg = isWeaponAttack && !hb.isWeapon && weaponDef ? weaponDef.value : 0;
    const isFinalShatter = Boolean(isWeaponAttack && weaponProfile?.shatterOnLastHit && fighter.weaponUses === 1);

    const canBreakBlock =
      Boolean(hb.canBreakBlock) ||
      fighter.state === 'jump_kick' ||
      fighter.state === 'weapon_jump' ||
      fighter.state === 'blitz' ||
      fighter.state === 'weapon_blitz' ||
      fighter.state === 'finisher' ||
      fighter.state === 'special_def' ||
      fighter.state === 'weapon_swing_3' ||
      (isWeaponAttack && (weaponProfile?.weaponClass === 'heavy' || fighter.state === 'weapon_swing_2'));

    // 1. Check enemies within variable EntitySizeProfile 2.5D hurtbox
    for (const enemy of enemies) {
      if (enemy.dead || enemy.state === 'dying' || fighter.hitTargets.has(enemy)) continue;
      const sp = enemy.sizeProfile;
      const dx = Math.abs(enemy.worldX - hb.x);
      const dy = Math.abs(enemy.groundY - hb.groundY);
      const hitReachX = hb.reachX * 0.5 + sp.hurtboxRadiusX;
      const hitDepthY = hb.depthY + Math.round(sp.hurtboxDepthY * 0.5);

      if (dx <= hitReachX && dy <= hitDepthY) {
        fighter.hitTargets.add(enemy);
        fighter.hitConnectedThisState = true;
        connected = true;
        hitLivingTarget = true;

        let dmg = hb.damage + legacyBonusDmg;
        if (isFinalShatter) dmg = Math.round(dmg * 1.5);
        if (enemy.state === 'guard' && weaponProfile?.guardBreakBonus) {
          dmg = Math.round(dmg * weaponProfile.guardBreakBonus);
        }

        const knockdown = hb.knockdown || isFinalShatter;
        const armorDmg = hb.armorDamage ?? (knockdown || hb.heavy ? 2 : 1);
        const res = enemy.takeDamage(dmg, hb.facing, knockdown, canBreakBlock, armorDmg);

        const fxX = (fighter.worldX + enemy.worldX) * 0.5 + hb.facing * 8;
        const fxY = enemy.groundY + sp.hitFxOffsetY;
        const popY = enemy.groundY - sp.popupOffsetY;

        if (res.blocked) {
          this.spawnFx('hit_light', fxX, fxY, hb.facing === -1, 0x99eeff, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hb.facing, 0x99eeff, 4);
          fmSynth.sfx('block_clang');
          this.cb.onPopup('BLOCK!', enemy.worldX, popY, 0x99eeff);
          this.cb.onHitstop(38);
          continue;
        }

        if (res.armored) {
          this.spawnFx('hit_light', fxX, fxY, hb.facing === -1, 0xf59e0b, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hb.facing, 0xf59e0b, 4);
          fmSynth.sfx('block_clang');
          if (featureFlags.isEnabled('combatReadabilityHints')) {
            this.cb.onPopup('ARMOR!', enemy.worldX, popY, 0xf59e0b);
          }
          this.maybeDamageNumber(dmg, fxX, fxY - 12);
          this.cb.onHitstop(40);
          this.cb.onEnemyHit(enemy, false, fighter.playerIndex);
          continue;
        }

        if (res.armorBroken) {
          this.spawnFx('hit_heavy', fxX, fxY, hb.facing === -1, 0xfacc15, enemy.groundY + 10, sp.hitFlashScale * 1.15);
          this.spawnImpactSparks(fxX, fxY, hb.facing, 0xfacc15, 7, true);
          fmSynth.sfx('weapon_cleave');
          if (featureFlags.isEnabled('combatReadabilityHints')) {
            this.cb.onPopup('ARMOR BREAK!', enemy.worldX, popY, 0xfacc15);
          }
          this.maybeDamageNumber(dmg, fxX, fxY - 14, true);
          this.cb.onHitstop(92);
          this.cb.onShake(3.8, 175);
          this.maybeHitZoom(1.035, 120);
          this.cb.onArmorBreak?.(enemy, fighter.playerIndex);
          this.cb.onComboHit(fighter.playerIndex);
          this.cb.onEnemyHit(enemy, false, fighter.playerIndex);
          continue;
        }

        const slashColor = weaponDef?.slashColor;
        if (isFinalShatter) {
          this.spawnFx('hit_heavy', fxX, fxY, hb.facing === -1, slashColor ?? 0xfacc15, enemy.groundY + 10, sp.hitFlashScale);
          this.spawnFx('debris_glass', fxX, fxY, hb.facing === -1, slashColor ?? 0xfacc15, enemy.groundY + 11);
          this.spawnImpactSparks(fxX, fxY, hb.facing, slashColor ?? 0xfacc15, 7, true);
          fmSynth.sfx('prop_glass_smash');
          this.cb.onPopup('SHATTER!', enemy.worldX, popY, 0xfacc15);
          this.cb.onHitstop(92);
          this.cb.onShake(3.6, 160);
          this.maybeHitZoom(1.035, 110);
        } else if (isWeaponAttack) {
          const step = hb.swingStep ?? (hb.knockdown ? 3 : 1);
          const isHeavyStep = step === 3 || hb.heavy;
          this.spawnFx(
            isHeavyStep ? 'hit_heavy' : 'hit_light',
            fxX,
            fxY,
            hb.facing === -1,
            slashColor,
            enemy.groundY + 8,
            sp.hitFlashScale
          );
          this.spawnImpactSparks(fxX, fxY, hb.facing, slashColor ?? 0xffffff, isHeavyStep ? 6 : 4);
          fmSynth.sfx(weaponProfile?.sfxHit ?? 'weapon_hit_metal');
          const hs =
            step === 3
              ? (weaponTiming?.hitstop3Ms ?? 86)
              : step === 2
                ? (weaponTiming?.hitstop2Ms ?? 58)
                : (weaponTiming?.hitstop1Ms ?? 50);
          this.cb.onHitstop(hs);
          this.cb.onShake(step === 3 ? 3.6 : step === 2 ? 2.1 : 1.5, step === 3 ? 160 : 85);
          if (step === 3) this.maybeHitZoom(1.032, 110);
        } else if (hb.heavy) {
          this.spawnFx('hit_heavy', fxX, fxY, hb.facing === -1, undefined, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hb.facing, 0xffcf44, 5);
          fmSynth.sfx('hit_heavy');
          this.cb.onHitstop(74);
          this.cb.onShake(2.8, 130);
        } else {
          this.spawnFx('hit_light', fxX, fxY, hb.facing === -1, undefined, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hb.facing, 0xffe49e, 3);
          fmSynth.sfx('hit_light');
          this.cb.onHitstop(42);
          this.cb.onShake(1.3, 65);
        }

        this.maybeDamageNumber(dmg, fxX, fxY - 12, isFinalShatter || hb.swingStep === 3);
        this.cb.onComboHit(fighter.playerIndex);

        if (res.killed) {
          const extraLife = sessionStore.addScore(fighter.playerIndex, enemy.def.scoreValue);
          if (extraLife) {
            fmSynth.sfx('pickup_food');
            this.cb.onPopup('1UP!', fighter.worldX, fighter.groundY - 96, 0xffe066);
          }
          if (enemy.def.isBoss) {
            this.maybeHitZoom(1.04, 150);
          }
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(enemy, res.killed, fighter.playerIndex);
      }
    }

    // 2. Check mounted bikers! (480x360 scaled)
    for (const bk of bikers) {
      if (bk.dead || bk.state !== 'charge' || fighter.hitTargets.has(bk)) continue;
      if (Math.abs(bk.worldX - hb.x) <= hb.reachX * 0.55 + 38 && Math.abs(bk.groundY - hb.groundY) <= hb.depthY + 12) {
        fighter.hitTargets.add(bk);
        fighter.hitConnectedThisState = true;
        connected = true;
        hitLivingTarget = true;
        if (bk.knockedOffRider()) {
          fmSynth.sfx(isWeaponAttack ? (weaponProfile?.sfxHit ?? 'weapon_hit_metal') : 'hit_heavy');
          this.spawnFx('hit_heavy', bk.worldX, bk.groundY - 38, hb.facing === -1, weaponDef?.slashColor);
          this.spawnImpactSparks(bk.worldX, bk.groundY - 38, hb.facing, 0xffcf44, 6, true);
          this.cb.onHitstop(86);
          this.cb.onShake(3.4, 160);
          this.maybeHitZoom(1.035, 115);
          sessionStore.addScore(fighter.playerIndex, 600);
          this.cb.onPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
          this.cb.onComboHit(fighter.playerIndex);
          this.cb.onBikerKnockOff(bk, fighter.playerIndex);
        }
      }
    }

    // 3. Check cheeky seagull! (480x360 scaled)
    if (seagull && !seagull.dead && seagull.state === 'swoop' && !fighter.hitTargets.has(seagull)) {
      if (Math.abs(seagull.worldX - hb.x) <= 54 && Math.abs(seagull.groundY - hb.groundY) <= 40) {
        fighter.hitTargets.add(seagull);
        seagull.scareAway();
        sessionStore.addScore(fighter.playerIndex, 500);
        this.spawnFx('hit_light', seagull.worldX, seagull.groundY - seagull.z);
        this.cb.onPopup('SHOO! +500', seagull.worldX, seagull.groundY - 72, 0x38bdf8);
      }
    }

    // 4. Check breakable street props (0 weapon durability cost on props!)
    for (const prop of props) {
      if (prop.broken || fighter.hitTargets.has(prop)) continue;
      const dx = Math.abs(prop.worldX - hb.x);
      const dy = Math.abs(prop.groundY - hb.groundY);
      if (dx <= hb.reachX * 0.6 + 26 && dy <= hb.depthY + 8) {
        fighter.hitTargets.add(prop);
        connected = true;
        const broke = prop.hit(hb.damage + legacyBonusDmg);
        const mat = prop.getMaterial();
        this.spawnFx(
          broke ? 'hit_heavy' : 'hit_light',
          prop.worldX,
          prop.groundY - 36,
          false,
          mat === 'crystal' ? 0x67e8f9 : undefined,
          prop.groundY + 6
        );
        if (broke) {
          const breakSfx =
            prop.propType === 'hazard_drum'
              ? 'explosion'
              : mat === 'glass' || mat === 'crystal'
                ? 'prop_glass_smash'
                : 'crate_break';
          fmSynth.sfx(breakSfx);
          const debrisAnim =
            mat === 'crystal' ? 'debris_crystal' : mat === 'glass' ? 'debris_glass' : 'debris_wood';
          if (prop.propType !== 'hazard_drum') {
            this.spawnFx(debrisAnim, prop.worldX, prop.groundY - 34, hb.facing === -1, undefined, prop.groundY + 7);
          }
          this.spawnImpactSparks(
            prop.worldX,
            prop.groundY - 34,
            hb.facing,
            mat === 'crystal' ? 0x67e8f9 : mat === 'glass' ? 0xe0f2fe : 0xd97706,
            6,
            true
          );
        } else {
          fmSynth.sfx('hit_light');
        }
        this.cb.onShake(broke ? 3.2 : 1.0, broke ? 180 : 50);
        if (broke) {
          sessionStore.addScore(fighter.playerIndex, 250);
          if (prop.propType === 'hazard_drum') {
            this.spawnFx('rage_ring', prop.worldX, prop.groundY - 26, false, 0xff5a26, prop.groundY + 12);
            this.cb.onExplosion(prop.worldX, prop.groundY, fighter.playerIndex);
          } else if (prop.drop) {
            this.cb.onDropPickup(prop.drop, prop.worldX, prop.groundY + 8);
          }
        }
      }
    }

    // Fair durability: max 1 use per swing against living targets (0 on props, max 1 on multi-cleave!)
    if (hitLivingTarget && isWeaponAttack && fighter.equippedWeapon && !fighter.swingDurabilityUsed) {
      fighter.swingDurabilityUsed = true;
      fighter.weaponUses -= 1;
      if (fighter.weaponUses <= 0) {
        const breakColor = weaponDef?.slashColor ?? 0xe2e8f0;
        this.spawnFx('smoke', fighter.worldX + fighter.facing * 22, fighter.groundY - 40);
        this.spawnImpactSparks(fighter.worldX + fighter.facing * 24, fighter.groundY - 40, fighter.facing, breakColor, 6, true);
        if (!isFinalShatter) {
          fmSynth.sfx('weapon_break');
        }
        fighter.dropWeapon(false);
      }
    }

    return connected;
  }

  /** Resolves a deliberately thrown weapon projectile against enemies, bikers, and seagull. */
  public resolveThrownWeaponProjectile(
    proj: ProjectileEntity,
    enemies: EnemyEntity[],
    bikers: BikerEnemy[],
    seagull: SeagullEntity | null
  ): boolean {
    if (!proj.active || proj.kind !== 'thrown_weapon' || !proj.weaponType) return false;
    const wDef = ITEM_DEFS[proj.weaponType];
    const isAmmoKunai = Boolean(wDef.weaponProfile?.ammoThrow);
    const slashColor = proj.slashColor ?? 0x48e0f0;

    const finishImpact = (impactX: number, impactGroundY: number) => {
      if (isAmmoKunai) {
        proj.destroy();
        return;
      }
      if (proj.shatterOnImpact || proj.remainingUses <= 1) {
        fmSynth.sfx(wDef.weaponProfile?.shatterOnLastHit ? 'prop_glass_smash' : 'weapon_break');
        this.spawnImpactSparks(impactX, impactGroundY - 38, proj.facing, slashColor, 7, true);
        this.cb.onPopup(wDef.weaponProfile?.shatterOnLastHit ? 'SHATTER!' : 'CRACK!', impactX, impactGroundY - 76, slashColor);
      } else {
        this.cb.onThrownWeaponBounce?.(
          proj.weaponType!,
          impactX - proj.facing * 22,
          impactGroundY + 4,
          proj.remainingUses - 1
        );
      }
      proj.destroy();
    };

    for (const enemy of enemies) {
      if (enemy.dead || enemy.state === 'dying' || proj.hitIds.has(enemy)) continue;
      const sp = enemy.sizeProfile;
      if (Math.abs(enemy.worldX - proj.worldX) <= sp.hurtboxRadiusX + 18 && Math.abs(enemy.groundY - proj.groundY) <= sp.hurtboxDepthY + 14) {
        proj.hitIds.add(enemy);
        const res = enemy.takeDamage(proj.damage, proj.facing, true, true, 2);
        const fxY = enemy.groundY + sp.hitFxOffsetY;
        const popY = enemy.groundY - sp.popupOffsetY;
        this.spawnFx('hit_heavy', enemy.worldX, fxY, proj.facing === -1, slashColor, enemy.groundY + 8, sp.hitFlashScale);
        this.spawnImpactSparks(enemy.worldX, fxY, proj.facing, slashColor, 6, true);
        fmSynth.sfx(wDef.weaponProfile?.sfxHit ?? 'weapon_hit_metal');
        this.cb.onHitstop(82);
        this.cb.onShake(3.4, 150);
        if (res.armorBroken) {
          if (featureFlags.isEnabled('combatReadabilityHints')) {
            this.cb.onPopup('ARMOR BREAK!', enemy.worldX, popY, 0xfacc15);
          }
          this.maybeHitZoom(1.035, 115);
          this.cb.onArmorBreak?.(enemy, proj.playerIndex);
        }
        this.maybeDamageNumber(proj.damage, enemy.worldX, fxY - 12, true);
        this.cb.onComboHit(proj.playerIndex);
        if (res.killed) {
          sessionStore.addScore(proj.playerIndex, enemy.def.scoreValue);
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(enemy, res.killed, proj.playerIndex);
        finishImpact(enemy.worldX, enemy.groundY);
        return true;
      }
    }

    for (const bk of bikers) {
      if (bk.dead || bk.state !== 'charge' || proj.hitIds.has(bk)) continue;
      if (Math.abs(bk.worldX - proj.worldX) <= 44 && Math.abs(bk.groundY - proj.groundY) <= 28) {
        proj.hitIds.add(bk);
        if (bk.knockedOffRider()) {
          fmSynth.sfx(wDef.weaponProfile?.sfxHit ?? 'weapon_hit_metal');
          this.spawnFx('hit_heavy', bk.worldX, bk.groundY - 38, proj.facing === -1, slashColor);
          this.spawnImpactSparks(bk.worldX, bk.groundY - 38, proj.facing, 0xffcf44, 6, true);
          this.cb.onHitstop(86);
          this.cb.onShake(3.4, 160);
          this.maybeHitZoom(1.035, 115);
          sessionStore.addScore(proj.playerIndex, 600);
          this.cb.onPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
          this.cb.onComboHit(proj.playerIndex);
          this.cb.onBikerKnockOff(bk, proj.playerIndex);
          finishImpact(bk.worldX, bk.groundY);
          return true;
        }
      }
    }

    if (seagull && !seagull.dead && seagull.state === 'swoop' && !proj.hitIds.has(seagull)) {
      if (Math.abs(seagull.worldX - proj.worldX) <= 44 && Math.abs(seagull.groundY - proj.groundY) <= 34) {
        proj.hitIds.add(seagull);
        seagull.scareAway();
        sessionStore.addScore(proj.playerIndex, 500);
        this.spawnFx('hit_light', seagull.worldX, seagull.groundY - seagull.z);
        this.cb.onPopup('SHOO! +500', seagull.worldX, seagull.groundY - 72, 0x38bdf8);
        finishImpact(seagull.worldX, seagull.groundY);
        return true;
      }
    }

    return false;
  }

  public resolveThrownBowling(enemies: EnemyEntity[]): void {
    for (const thrown of enemies) {
      if (thrown.dead || thrown.state !== 'thrown') continue;
      for (const other of enemies) {
        if (other === thrown || other.dead || other.state === 'dying' || other.state === 'thrown' || thrown.throwHitSet.has(other)) {
          continue;
        }
        const sp = other.sizeProfile;
        if (Math.abs(other.worldX - thrown.worldX) <= sp.hurtboxRadiusX + 20 && Math.abs(other.groundY - thrown.groundY) <= sp.hurtboxDepthY + 12) {
          thrown.throwHitSet.add(other);
          const dir: 1 | -1 = thrown.vx >= 0 ? 1 : -1;
          const res = other.takeDamage(22, dir, true, true, 2);
          const fxY = other.groundY + sp.hitFxOffsetY;
          this.spawnFx('hit_heavy', other.worldX, fxY, dir === -1, undefined, other.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(other.worldX, fxY, dir, 0xffcf44, 5);
          fmSynth.sfx('hit_heavy');
          this.cb.onShake(2.6, 120);
          if (res.armorBroken) {
            if (featureFlags.isEnabled('combatReadabilityHints')) {
              this.cb.onPopup('ARMOR BREAK!', other.worldX, other.groundY - sp.popupOffsetY, 0xfacc15);
            }
            this.cb.onArmorBreak?.(other, thrown.throwOwner);
          }
          this.cb.onComboHit(thrown.throwOwner);
          if (res.killed) sessionStore.addScore(thrown.throwOwner, other.def.scoreValue);
          this.cb.onEnemyHit(other, res.killed, thrown.throwOwner);
        }
      }
    }
  }
}
