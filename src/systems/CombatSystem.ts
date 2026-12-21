import { emitParticle } from './CombatParticles';
import { settingsStore } from './SettingsStore';
import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FONT_SMALL, STAGE_DEPTHS } from '../config/display';
import { ITEM_DEFS, getWeaponTiming } from '../data/items';
import { FX_FRAMES, FX_WEAPON_FRAMES } from '../data/spriteFrames';
import type { BikerEnemy } from '../entities/BikerEnemy';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { ProjectileEntity } from '../entities/Projectile';
import type { PropEntity } from '../entities/Prop';
import type { SeagullEntity } from '../entities/SeagullEntity';
import type { ItemType, WeaponType } from '../types/game';
import { sessionStore } from './SessionStore';
import { visualFlags } from './VisualFlags';

export interface CombatCallbacks {
  onHitstop: (ms: number) => void;
  onShake: (intensity: number, durationMs: number) => void;
  onEnemyHit: (enemy: EnemyEntity, killed: boolean, playerIndex: 0 | 1) => void;
  onDropPickup: (item: ItemType, x: number, groundY: number) => void;
  onPopup: (text: string, x: number, y: number, color: number) => void;
  onBikerKnockOff: (biker: BikerEnemy, playerIndex: 0 | 1) => void;
  onComboHit: (playerIndex: 0 | 1, grantSuperMeter?: boolean) => void;
  onExplosion: (x: number, groundY: number, playerIndex: 0 | 1) => void;
  onHitZoom?: (scale: number, durationMs: number) => void;
  onCameraKick?: (dir: 1 | -1) => void;
  onArmorBreak?: (enemy: EnemyEntity, playerIndex: 0 | 1) => void;
  onThrownWeaponBounce?: (
    weaponType: WeaponType,
    x: number,
    groundY: number,
    remainingUses: number,
    bounceDir?: 1 | -1
  ) => void;
  onHitVictim?: (enemy: EnemyEntity) => void;
  onWallJuggle?: (enemy: EnemyEntity, playerIndex: 0 | 1) => void;
  onPlayerHitEvent?: (playerIndex: 0 | 1, kind: 'lightHit' | 'heavyHit' | 'specialEvent') => void;
  onSuperMeterDelta?: (playerIndex: 0 | 1, delta: number) => void;
  onConeTossHit?: (x: number, y: number, playerIndex: 0 | 1) => void;
}

const SINGLE_FRAME_FX: Record<string, number> = {
  slash_arc: FX_FRAMES.slash_arc[0],
  debris_wood: FX_FRAMES.debris_wood[0],
  debris_glass: FX_FRAMES.debris_glass[0],
  debris_crystal: FX_FRAMES.debris_crystal[0],
  dust_puff: FX_FRAMES.dust_puff[0],
  shock_ring: FX_FRAMES.shock_ring[0]
};

export class CombatSystem {
  private scene: Phaser.Scene;
  private cb: CombatCallbacks;
  private activeSparks = 0;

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
    const isDebris = animName === 'debris_wood' || animName === 'debris_glass' || animName === 'debris_crystal';
    if (isDebris && emitParticle(this.scene, 'fragmentFlight', x, y, depth ?? STAGE_DEPTHS.POPUP - 4,
      flipX ? -1 : 1, scale, tint ?? (animName === 'debris_wood' ? 0xefab67 : 0xb5f8ff))) return;

    const singleFrame = SINGLE_FRAME_FX[animName];
    if (singleFrame !== undefined) {
      const sprite = this.scene.add.sprite(Math.round(x), Math.round(y), 'fx', singleFrame);
      sprite.setFlipX(flipX);
      sprite.setDepth(depth ?? STAGE_DEPTHS.POPUP - 4);
      if (tint !== undefined) sprite.setTint(tint);

      if (isDebris) {
        sprite.setScale(0.72 * scale);
        this.scene.tweens.add({
          targets: sprite,
          scaleX: 1.35 * scale,
          scaleY: 1.35 * scale,
          y: Math.round(y + 14),
          alpha: 0,
          duration: 260,
          ease: 'Quad.easeOut',
          onComplete: () => sprite.destroy()
        });
      } else if (animName === 'shock_ring') {
        sprite.setScale(0.45 * scale, 0.35 * scale);
        sprite.setAlpha(0.95);
        this.scene.tweens.add({
          targets: sprite,
          scaleX: 1.9 * scale,
          scaleY: 1.3 * scale,
          alpha: 0,
          duration: 240,
          ease: 'Quad.easeOut',
          onComplete: () => sprite.destroy()
        });
      } else if (animName === 'dust_puff') {
        sprite.setScale(0.75 * scale, 0.8 * scale);
        sprite.setAlpha(0.85);
        this.scene.tweens.add({
          targets: sprite,
          scaleX: 1.4 * scale,
          scaleY: 1.15 * scale,
          y: Math.round(y - 4),
          alpha: 0,
          duration: 210,
          ease: 'Quad.easeOut',
          onComplete: () => sprite.destroy()
        });
      } else {
        sprite.setScale(scale);
        this.scene.tweens.add({
          targets: sprite,
          scaleX: 1.18 * scale,
          scaleY: 1.18 * scale,
          alpha: 0,
          duration: 130,
          ease: 'Quad.easeOut',
          onComplete: () => sprite.destroy()
        });
      }
      return;
    }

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

  /** Directional impact sparks & material shatter shards (gated by hitSparksAndTrails & capped for Pi perf). */
  public spawnImpactSparks(x: number, y: number, dir: 1 | -1, color: number, count = 5, burst = false): void {
    if (emitParticle(this.scene, 'sparkTrails', x, y, STAGE_DEPTHS.POPUP - 2, dir, burst ? 1.1 : 0.9)) return;
    const piPerf = false;
    const maxConcurrent = piPerf ? 6 : 16;
    const available = Math.max(0, maxConcurrent - this.activeSparks);
    if (available <= 0) return;

    const n = Math.min(available, piPerf ? Math.min(2, count) : count);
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
      this.activeSparks += 1;
      this.scene.tweens.add({
        targets: spark,
        x: Math.round(x + Math.cos(ang) * dist),
        y: Math.round(y + Math.sin(ang) * dist + (burst ? 12 : 0)),
        alpha: 0,
        scaleX: 0.35,
        duration: burst ? 260 : 165,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.activeSparks = Math.max(0, this.activeSparks - 1);
          spark.destroy();
        }
      });
    }
  }

  /** Pixel-snapped retro arcade cross-flare aligned with the crisp UI style (productized P04). */
  public spawnImpactBurst(x: number, y: number, dir: 1 | -1, color: number, heavy: boolean): void {
    const rx = Math.round(x + dir * (heavy ? 5 : 3));
    const ry = Math.round(y);
    if (emitParticle(this.scene, 'contactLight', rx, ry, STAGE_DEPTHS.POPUP - 1, dir, heavy ? 1 : 0.78)) return;
    const arm = heavy ? 22 : 14;
    const thick = heavy ? 4 : 3;
    const diag = heavy ? 11 : 7;
    const gfx = this.scene.add.graphics();
    gfx.setPosition(rx, ry);
    gfx.setDepth(STAGE_DEPTHS.POPUP - 1);

    // 1px dark-ink backing matching HudScene panels (#05060e)
    gfx.fillStyle(0x05060e, 0.92);
    gfx.fillRect(-arm - 1, -thick / 2 - 1, arm * 2 + 2, thick + 2);
    gfx.fillRect(-thick / 2 - 1, -arm - 1, thick + 2, arm * 2 + 2);
    gfx.fillRect(-diag - 1, -diag - 1, diag * 2 + 2, diag * 2 + 2);

    // Outer UI-accent cross bars biased slightly along strike direction
    gfx.fillStyle(color, 0.96);
    gfx.fillRect(-arm + (dir === 1 ? 2 : -4), -Math.floor(thick / 2), arm * 2 + (dir === 1 ? 4 : 2), thick);
    gfx.fillRect(-Math.floor(thick / 2), -arm, thick, arm * 2);

    // Stepped pixel diamond core
    const dInner = heavy ? 8 : 5;
    gfx.fillRect(-dInner, -dInner, dInner * 2, dInner * 2);
    gfx.fillStyle(0xffffff, 0.98);
    gfx.fillRect(-dInner + 2, -dInner + 2, (dInner - 2) * 2, (dInner - 2) * 2);
    gfx.fillRect(-arm + 4, -1, arm * 2 - 8, 2);
    gfx.fillRect(-1, -arm + 4, 2, arm * 2 - 8);

    // Corner pixel ticks
    const tickOff = heavy ? 15 : 10;
    gfx.fillStyle(0xffcf44, 0.95);
    gfx.fillRect(-tickOff, -tickOff, 3, 3);
    gfx.fillRect(tickOff - 2, -tickOff, 3, 3);
    gfx.fillRect(-tickOff, tickOff - 2, 3, 3);
    gfx.fillRect(tickOff - 2, tickOff - 2, 3, 3);

    gfx.setScale(0.65);
    this.scene.tweens.add({
      targets: gfx,
      scaleX: heavy ? 1.18 : 1.08,
      scaleY: heavy ? 1.18 : 1.08,
      alpha: 0,
      duration: heavy ? 155 : 125,
      ease: 'Quad.easeOut',
      onComplete: () => gfx.destroy()
    });
  }

  private maybeHitZoom(scale: number, durationMs: number): void {
    if (true) {
      this.cb.onHitZoom?.(scale, durationMs);
    }
  }

  /** Crisp shadow_pop damage numbers with parabolic drift (productized P01). */
  public showDamageNumber(dmg: number, x: number, y: number, crit = false): void {
    if (!true) return;
    const jitterX = Math.round((Math.random() * 2 - 1) * 7);
    const label = crit ? `${dmg}!` : `${dmg}`;
    const px = Math.round(x + jitterX);
    const py = Math.round(y);
    const fgColor = crit ? 0xffe066 : 0xf4f8ff;
    const driftX = (Math.random() < 0.5 ? -1 : 1) * (crit ? 14 : 9);
    const container = this.scene.add.container(px, py).setDepth(STAGE_DEPTHS.POPUP - 1);
    const shadow = this.scene.add.bitmapText(1, 1, FONT_SMALL, label, 8).setOrigin(0.5).setTint(0x05060e).setAlpha(0.92);
    const fg = this.scene.add.bitmapText(0, 0, FONT_SMALL, label, 8).setOrigin(0.5).setTint(fgColor);
    container.add([shadow, fg]);
    container.setScale(crit ? 1.45 : 1.2);
    this.scene.tweens.add({
      targets: container,
      scaleX: 1,
      scaleY: 1,
      duration: 120,
      ease: 'Back.easeOut'
    });
    this.scene.tweens.add({
      targets: container,
      x: px + driftX,
      y: py - (crit ? 26 : 22),
      duration: 210,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!container.active) return;
        this.scene.tweens.add({
          targets: container,
          y: py - (crit ? 22 : 18),
          alpha: 0,
          duration: 290,
          ease: 'Quad.easeIn',
          onComplete: () => container.destroy()
        });
      }
    });
  }

  public awardScoreAndCheck1Up(playerIndex: 0 | 1, amount: number, popupX: number, popupY: number): void {
    const extraLife = sessionStore.addScore(playerIndex, amount);
    if (extraLife) {
      fmSynth.sfx('oneup_fanfare');
      this.cb.onPopup('1UP!', popupX, popupY, 0xffe066);
    }
  }

  public hitProp(prop: PropEntity, dmg: number, facing: 1 | -1, playerIndex: 0 | 1): void {
    const broke = prop.hit(dmg);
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
        this.spawnFx(debrisAnim, prop.worldX, prop.groundY - 34, facing === -1, undefined, prop.groundY + 7);
      }
      this.spawnImpactSparks(
        prop.worldX,
        prop.groundY - 34,
        facing,
        mat === 'crystal' ? 0x67e8f9 : mat === 'glass' ? 0xe0f2fe : 0xd97706,
        6,
        true
      );
      // Productized P33: material_burst prop shards
      const shardCount = 7;
      const shardCol =
        mat === 'crystal' ? 0xc084fc : mat === 'glass' ? 0x48e0f0 : mat === 'metal' ? 0xffcf44 : 0xd97706;
      const shardW = mat === 'wood' ? 6 : 4;
      const lift = 22;
      for (let s = 0; s < shardCount; s++) {
        const sx = Math.round(prop.worldX + (Math.random() - 0.5) * 14);
        const sy = Math.round(prop.groundY - 30);
        const sh = this.scene.add
          .rectangle(sx, sy, shardW, 2, s % 2 === 0 ? shardCol : 0xffffff, 0.95)
          .setDepth(prop.groundY + 7);
        const dx = facing * (12 + Math.random() * 26) + (Math.random() - 0.5) * 20;
        this.scene.tweens.add({
          targets: sh,
          x: Math.round(sx + dx),
          y: Math.round(sy - lift - Math.random() * 14),
          angle: (Math.random() - 0.5) * 260,
          alpha: 0,
          duration: 280 + Math.random() * 90,
          ease: 'Quad.easeOut',
          onComplete: () => sh.destroy()
        });
      }
      this.awardScoreAndCheck1Up(playerIndex, 250, prop.worldX, prop.groundY - 82);
      if (prop.propType === 'hazard_drum') {
        this.spawnFx('rage_ring', prop.worldX, prop.groundY - 26, false, 0xff5a26, prop.groundY + 12);
        this.cb.onExplosion(prop.worldX, prop.groundY, playerIndex);
      } else if (prop.drop) {
        this.cb.onDropPickup(prop.drop, prop.worldX, prop.groundY + 8);
      }
    } else {
      fmSynth.sfx('hit_light');
    }
    this.cb.onShake(broke ? 3.2 : 1.0, broke ? 180 : 50);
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
    let shatterFxPlayed = false;

    const weaponDef = fighter.equippedWeapon ? ITEM_DEFS[fighter.equippedWeapon] : null;
    const isWeaponAttack = Boolean(hb.isWeapon) || fighter.isWeaponAttackState();
    const isSpecialAttack =
      fighter.state === 'special_def' ||
      fighter.state === 'special_off' ||
      fighter.state === 'super_special';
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
      fighter.state === 'super_special' ||
      fighter.state === 'weapon_swing_3' ||
      (isWeaponAttack &&
        (weaponProfile?.weaponClass === 'heavy' ||
          Boolean(weaponProfile?.guardBreakBonus) ||
          fighter.state === 'weapon_swing_2'));

    // 1. Check enemies within variable EntitySizeProfile 2.5D hurtbox
    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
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

        const hitDir: 1 | -1 = hb.x === fighter.worldX ? (enemy.worldX >= fighter.worldX ? 1 : -1) : hb.facing;
        const knockdown = hb.knockdown || isFinalShatter;
        const armorDmg = hb.armorDamage ?? (knockdown || hb.heavy ? 2 : 1);
        const res = enemy.takeDamage(dmg, hitDir, knockdown, canBreakBlock, armorDmg);
        this.cb.onHitVictim?.(enemy);

        const fxX = (fighter.worldX + enemy.worldX) * 0.5 + hitDir * 8;
        const fxY = enemy.groundY + sp.hitFxOffsetY;
        const popY = enemy.groundY - sp.popupOffsetY;

        if (res.blocked) {
          this.spawnFx('hit_light', fxX, fxY, hitDir === -1, 0x99eeff, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hitDir, 0x99eeff, 4);
          this.spawnGuardClash(fxX, fxY, hitDir, false, enemy.groundY + 9);
          fmSynth.sfx('block_clang');
          this.cb.onPopup('BLOCK!', enemy.worldX, popY, 0x99eeff);
          this.cb.onHitstop(38);
          continue;
        }

        if (res.armored) {
          this.spawnFx('hit_light', fxX, fxY, hitDir === -1, 0xf59e0b, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hitDir, 0xf59e0b, 4);
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.cb.onPopup('ARMOR!', enemy.worldX, popY, 0xf59e0b);
          }
          this.showDamageNumber(dmg, fxX, fxY - 12);
          this.cb.onHitstop(42);
          this.cb.onEnemyHit(enemy, false, fighter.playerIndex);
          continue;
        }

        if (res.poiseCounter) {
          this.spawnFx('hit_light', fxX, fxY, hitDir === -1, 0xfacc15, enemy.groundY + 9, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hitDir, 0xf59e0b, 6, true);
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.cb.onPopup('POISE!', enemy.worldX, popY, 0xfacc15);
          }
          this.showDamageNumber(dmg, fxX, fxY - 12);
          this.cb.onComboHit(fighter.playerIndex, !isSpecialAttack);
          this.cb.onHitstop(48);
          this.cb.onShake(2.0, 95);
          this.cb.onEnemyHit(enemy, false, fighter.playerIndex);
          continue;
        }

        if (res.armorBroken) {
          this.spawnFx('hit_heavy', fxX, fxY, hitDir === -1, 0xfacc15, enemy.groundY + 10, sp.hitFlashScale * 1.15);
          this.spawnImpactSparks(fxX, fxY, hitDir, 0xfacc15, 7, true);
          this.spawnImpactBurst(fxX, fxY, hitDir, 0xfacc15, true);
          this.spawnGuardClash(fxX, fxY, hitDir, true, enemy.groundY + 11);
          fmSynth.sfx('armor_break');
          if (true) {
            this.cb.onPopup('ARMOR BREAK!', enemy.worldX, popY, 0xfacc15);
          }
          if (enemy.def.type === 'conehead') {
            this.cb.onConeTossHit?.(enemy.worldX, popY - 14, fighter.playerIndex);
          }
          this.showDamageNumber(dmg, fxX, fxY - 14, true);
          this.cb.onHitstop(92);
          this.cb.onShake(3.8, 175);
          this.cb.onCameraKick?.(hitDir);
          this.maybeHitZoom(1.028, 120);
          this.cb.onArmorBreak?.(enemy, fighter.playerIndex);
          if (!isSpecialAttack) {
            this.cb.onPlayerHitEvent?.(fighter.playerIndex, 'specialEvent');
          }
          this.cb.onComboHit(fighter.playerIndex, !isSpecialAttack);
          this.cb.onEnemyHit(enemy, false, fighter.playerIndex);
          continue;
        }

        const slashColor = weaponDef?.slashColor;
        if (res.wallJuggle) {
          this.spawnFx('hit_heavy', fxX, fxY, hitDir === -1, 0x48e0f0, enemy.groundY + 10, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hitDir, 0x48e0f0, 6, true);
          this.spawnImpactBurst(fxX, fxY, hitDir, 0x48e0f0, true);
          fmSynth.sfx('combo_rank');
          this.awardScoreAndCheck1Up(fighter.playerIndex, 300, enemy.worldX, popY - 14);
          this.cb.onPopup('WALL JUGGLE! +300', enemy.worldX, popY, 0x48e0f0);
          this.cb.onHitstop(64);
          this.cb.onShake(2.6, 115);
          this.cb.onWallJuggle?.(enemy, fighter.playerIndex);
          if (!isSpecialAttack) {
            this.cb.onPlayerHitEvent?.(fighter.playerIndex, 'specialEvent');
          }
        } else if (isFinalShatter) {
          shatterFxPlayed = true;
          this.spawnFx('hit_heavy', fxX, fxY, hitDir === -1, slashColor ?? 0xfacc15, enemy.groundY + 10, sp.hitFlashScale);
          this.spawnFx('debris_glass', fxX, fxY, hitDir === -1, slashColor ?? 0xfacc15, enemy.groundY + 11);
          this.spawnImpactSparks(fxX, fxY, hitDir, slashColor ?? 0xfacc15, 7, true);
          this.spawnImpactBurst(fxX, fxY, hitDir, slashColor ?? 0xfacc15, true);
          fmSynth.sfx('prop_glass_smash');
          this.cb.onPopup('SHATTER!', enemy.worldX, popY, 0xfacc15);
          this.cb.onHitstop(86);
          this.cb.onShake(3.6, 160);
          this.cb.onCameraKick?.(hitDir);
          this.maybeHitZoom(1.028, 110);
          if (!isSpecialAttack) {
            this.cb.onPlayerHitEvent?.(fighter.playerIndex, 'heavyHit');
          }
        } else if (isWeaponAttack) {
          const step = hb.swingStep ?? (hb.knockdown ? 3 : 1);
          const isHeavyStep = step === 3 || hb.heavy;
          this.spawnFx(
            isHeavyStep ? 'hit_heavy' : 'hit_light',
            fxX,
            fxY,
            hitDir === -1,
            slashColor,
            enemy.groundY + 8,
            sp.hitFlashScale
          );
          this.spawnImpactSparks(fxX, fxY, hitDir, slashColor ?? 0xffffff, isHeavyStep ? 6 : 4);
          const bloomMode = visualFlags.get('weaponImpactBloom');
          if (bloomMode === 'blade_flare') {
            const fl = this.scene.add
              .rectangle(Math.round(fxX), Math.round(fxY), 38, 4, slashColor ?? 0x48e0f0, 0.92)
              .setAngle(hitDir * -18)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(enemy.groundY + 11);
            const core = this.scene.add
              .rectangle(Math.round(fxX), Math.round(fxY), 28, 2, 0xffffff, 0.98)
              .setAngle(hitDir * -18)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(enemy.groundY + 11.1);
            this.scene.tweens.add({
              targets: [fl, core],
              scaleX: 1.5,
              scaleY: 0.2,
              alpha: 0,
              duration: 135,
              onComplete: () => {
                fl.destroy();
                core.destroy();
              }
            });
          } else if (bloomMode === 'steel_sparks') {
            for (let s = 0; s < 5; s++) {
              const spk = this.scene.add
                .rectangle(Math.round(fxX), Math.round(fxY), 4, 2, s % 2 === 0 ? 0xffffff : 0xffcf44, 0.96)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setDepth(enemy.groundY + 11);
              const dx = hitDir * (14 + s * 7);
              this.scene.tweens.add({
                targets: spk,
                x: Math.round(fxX + dx),
                y: Math.round(enemy.groundY + 1),
                alpha: 0,
                duration: 240 + s * 20,
                ease: 'Quad.easeIn',
                onComplete: () => spk.destroy()
              });
            }
          }
          if (isHeavyStep || res.killed) {
            this.spawnImpactBurst(fxX, fxY, hitDir, slashColor ?? 0xffcf44, isHeavyStep || res.killed);
          }
          fmSynth.sfx(weaponProfile?.sfxHit ?? 'weapon_hit_metal');
          const hs =
            step === 3
              ? (weaponTiming?.hitstop3Ms ?? 74)
              : step === 2
                ? (weaponTiming?.hitstop2Ms ?? 58)
                : (weaponTiming?.hitstop1Ms ?? 50);
          this.cb.onHitstop(hs);
          this.cb.onShake(step === 3 ? 3.4 : step === 2 ? 2.1 : 1.5, step === 3 ? 155 : 85);
          if (step === 3) this.cb.onCameraKick?.(hitDir);
          // Strict spectacle-only hit-zoom (#163 Sec 3A #2): heavy weapon_swing_3 killing blows only!
          if (step === 3 && weaponProfile?.weaponClass === 'heavy' && res.killed) {
            this.maybeHitZoom(1.024, 110);
          }
          if (!isSpecialAttack) {
            this.cb.onPlayerHitEvent?.(fighter.playerIndex, isHeavyStep ? 'heavyHit' : 'lightHit');
          }
        } else if (hb.heavy) {
          this.spawnFx('hit_heavy', fxX, fxY, hitDir === -1, undefined, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hitDir, 0xffcf44, 5);
          this.spawnImpactBurst(fxX, fxY, hitDir, 0xffcf44, true);
          fmSynth.sfx('hit_heavy');
          this.cb.onHitstop(74);
          this.cb.onShake(2.8, 130);
          this.cb.onCameraKick?.(hitDir);
          if (fighter.state === 'back_attack' && fighter.backAttackScoreCooldownMs <= 0) {
            fighter.backAttackScoreCooldownMs = 450;
            this.awardScoreAndCheck1Up(fighter.playerIndex, 100, enemy.worldX, popY - 12);
            if (true) {
              this.cb.onPopup('BACK HIT! +100', enemy.worldX, popY, 0xffcf44);
            }
          }
          if (!isSpecialAttack) {
            this.cb.onPlayerHitEvent?.(fighter.playerIndex, 'heavyHit');
          }
        } else {
          this.spawnFx('hit_light', fxX, fxY, hitDir === -1, undefined, enemy.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(fxX, fxY, hitDir, 0xffe49e, 3);
          fmSynth.sfx('hit_light');
          this.cb.onHitstop(42);
          this.cb.onShake(1.3, 65);
          if (!isSpecialAttack) {
            this.cb.onPlayerHitEvent?.(fighter.playerIndex, 'lightHit');
          }
        }

        this.showDamageNumber(dmg, fxX, fxY - 12, isFinalShatter || hb.swingStep === 3 || Boolean(res.wallJuggle));
        this.cb.onComboHit(fighter.playerIndex, !isSpecialAttack);

        if (res.killed) {
          const cutMode = visualFlags.get('finisherZoomCut');
          if (cutMode !== 'off' && (hb.heavy || hb.swingStep === 3 || fighter.state === 'finisher')) {
            if (cutMode === 'snap_zoom') {
              this.maybeHitZoom(1.035, 110);
              const veil = this.scene.add
                .rectangle(240, 180, 480, 360, 0x05060e, 0.18)
                .setScrollFactor(0)
                .setDepth(STAGE_DEPTHS.ROAD_FX + 1.3);
              this.scene.tweens.add({ targets: veil, alpha: 0, duration: 110, onComplete: () => veil.destroy() });
            } else if (cutMode === 'ko_freeze_cut') {
              const slash = this.scene.add
                .rectangle(Math.round(enemy.worldX), Math.round(fxY), 84, 3, 0xffcf44, 0.96)
                .setAngle(hitDir * -32)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setDepth(enemy.groundY + 14);
              const inner = this.scene.add
                .rectangle(Math.round(enemy.worldX), Math.round(fxY), 68, 1.5, 0xffffff, 1)
                .setAngle(hitDir * -32)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setDepth(enemy.groundY + 14.1);
              this.scene.tweens.add({
                targets: [slash, inner],
                scaleX: 1.4,
                alpha: 0,
                duration: 120,
                onComplete: () => {
                  slash.destroy();
                  inner.destroy();
                }
              });
            }
          }
          this.awardScoreAndCheck1Up(fighter.playerIndex, enemy.def.scoreValue, fighter.worldX, fighter.groundY - 96);
          if (enemy.def.isBoss) {
            this.maybeHitZoom(1.04, 150);
          }
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(enemy, res.killed, fighter.playerIndex);
      }
    }

    // 2. Check mounted bikers! (480x360 scaled)
    for (let i = 0; i < bikers.length; i++) {
      const bk = bikers[i];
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
          this.maybeHitZoom(1.028, 115);
          this.awardScoreAndCheck1Up(fighter.playerIndex, 600, fighter.worldX, fighter.groundY - 96);
          this.cb.onPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
          if (!isSpecialAttack) {
            this.cb.onPlayerHitEvent?.(fighter.playerIndex, 'specialEvent');
          }
          this.cb.onComboHit(fighter.playerIndex, !isSpecialAttack);
          this.cb.onBikerKnockOff(bk, fighter.playerIndex);
        }
      }
    }

    // 3. Check cheeky seagull! (height-fair melee check + W1-2 Easter Egg: bonus cassette + NOT MY HAGGIS! +500)
    if (
      seagull &&
      !seagull.dead &&
      seagull.state === 'swoop' &&
      !fighter.hitTargets.has(seagull) &&
      (seagull.z <= 85 || fighter.z > 8)
    ) {
      if (Math.abs(seagull.worldX - hb.x) <= 54 && Math.abs(seagull.groundY - hb.groundY) <= 40) {
        fighter.hitTargets.add(seagull);
        seagull.scareAway();
        this.awardScoreAndCheck1Up(fighter.playerIndex, 500, fighter.worldX, fighter.groundY - 96);
        this.spawnFx('hit_light', seagull.worldX, seagull.groundY - seagull.z);
        this.cb.onPopup('NOT MY HAGGIS! +500', seagull.worldX, seagull.groundY - 72, 0x38bdf8);
        this.cb.onDropPickup('cassette', seagull.worldX, seagull.groundY);
      }
    }

    // 4. Check breakable street props (0 weapon durability cost on props!)
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      if (prop.broken || fighter.hitTargets.has(prop)) continue;
      const dx = Math.abs(prop.worldX - hb.x);
      const dy = Math.abs(prop.groundY - hb.groundY);
      if (dx <= hb.reachX * 0.6 + 26 && dy <= hb.depthY + 8) {
        fighter.hitTargets.add(prop);
        connected = true;
        this.hitProp(prop, hb.damage + legacyBonusDmg, hb.facing, fighter.playerIndex);
      }
    }

    // Fair durability: max 1 use per swing against living targets (0 on props, max 1 on multi-cleave!)
    if (hitLivingTarget && isWeaponAttack && fighter.equippedWeapon && !fighter.swingDurabilityUsed) {
      fighter.swingDurabilityUsed = true;
      fighter.weaponUses -= 1;
      if (fighter.weaponUses <= 0) {
        const breakColor = weaponDef?.slashColor ?? 0xe2e8f0;
        const bx = fighter.worldX + fighter.facing * 24;
        const by = fighter.groundY - 40;
        this.spawnFx('smoke', bx, by);
        this.spawnImpactSparks(bx, by, fighter.facing, breakColor, 6, true);
        if (isFinalShatter && !shatterFxPlayed) {
          this.spawnFx('debris_glass', bx, by, fighter.facing === -1, breakColor, fighter.groundY + 11);
          fmSynth.sfx('prop_glass_smash');
          this.cb.onPopup('SHATTER!', bx, by - 28, 0xfacc15);
        } else if (!isFinalShatter) {
          fmSynth.sfx('weapon_break');
        }
        fighter.dropWeapon(false);
      }
    }

    return connected;
  }

  /** Optional Streets of Rage 2 2P Co-op friendly-fire toggle (opt-in Feature Flag, exempts radial escape saves). */
  public resolveCoopFriendlyFire(attacker: FighterEntity, partner: FighterEntity): boolean {
    if (!settingsStore.get().friendlyFire) return false;
    const hb = attacker.activeHitbox;
    if (!hb || !attacker.isHitboxActiveNow() || attacker.hitTargets.has(partner)) return false;
    if (attacker.state === 'special_def' || attacker.state === 'super_special') return false;
    if (partner.state === 'ko' || partner.state === 'knockdown' || partner.invulnMs > 0) return false;

    const dx = Math.abs(partner.worldX - hb.x);
    const dy = Math.abs(partner.groundY - hb.groundY);
    if (dx <= hb.reachX * 0.45 + 16 && dy <= hb.depthY) {
      attacker.hitTargets.add(partner);
      const friendlyDmg = Math.max(2, Math.round(hb.damage * 0.3));
      if (partner.takeDamage(friendlyDmg, hb.facing, hb.knockdown)) {
        this.spawnFx('hit_light', partner.worldX, partner.groundY - 40, hb.facing === -1, 0xffcf44);
        fmSynth.sfx('hit_light');
        this.cb.onPopup('WATCH IT!', partner.worldX, partner.groundY - 86, 0xffcf44);
        return true;
      }
    }
    return false;
  }

  /** Detonates an Irn-Bru Fizz-Grenade (54x32 AoE knockdown, armorDmg:2, canBreakBlock, triggers hazard_drums). */
  private detonateFizzGrenade(
    proj: ProjectileEntity,
    enemies: EnemyEntity[],
    bikers: BikerEnemy[],
    props?: PropEntity[]
  ): void {
    const gx = proj.worldX;
    const gy = proj.groundY;
    const rx = proj.aoeRadiusX || 54;
    const ry = proj.aoeRadiusY || 32;

    fmSynth.sfx('prop_glass_smash');
    fmSynth.sfx('explosion');
    this.cb.onShake(3.4, 170);

    if (this.scene.textures.exists('fx-weapons')) {
      const splash = this.scene.add
        .sprite(Math.round(gx), Math.round(gy - 18), 'fx-weapons', FX_WEAPON_FRAMES.fizz_splash_0)
        .setScale(1.38)
        .setDepth(gy + 10);
      if (this.scene.anims.exists('fx-weapons:fizz_splash')) {
        splash.play('fx-weapons:fizz_splash');
        splash.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => splash.destroy());
      } else {
        this.scene.tweens.add({
          targets: splash,
          scaleX: 1.7,
          scaleY: 1.7,
          alpha: 0,
          duration: 210,
          onComplete: () => splash.destroy()
        });
      }
    }
    this.spawnFx('shock_ring', gx, gy - 8, false, 0xf97316, gy + 8, 1.15);
    this.spawnImpactSparks(gx, gy - 18, proj.facing, 0xf97316, 8, true);
    this.cb.onPopup('FIZZ BOOM!', gx, gy - 68, 0xf97316);

    let hitAny = false;
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.dead || en.state === 'dying') continue;
      const sp = en.sizeProfile;
      if (
        Math.abs(en.worldX - gx) <= rx + sp.hurtboxRadiusX * 0.5 &&
        Math.abs(en.groundY - gy) <= ry + sp.hurtboxDepthY * 0.4
      ) {
        hitAny = true;
        const dir: 1 | -1 = en.worldX >= gx ? 1 : -1;
        const effDmg = Math.max(1, Math.round(proj.damage * (en.def.isBoss ? proj.bossDamageMult : 1.0)));
        const res = en.takeDamage(effDmg, dir, true, true, proj.armorDamage);
        this.cb.onHitVictim?.(en);
        const fxY = en.groundY + sp.hitFxOffsetY;
        const popY = en.groundY - sp.popupOffsetY;
        this.spawnFx('hit_heavy', en.worldX, fxY, dir === -1, 0xf97316, en.groundY + 9, sp.hitFlashScale);
        this.showDamageNumber(effDmg, en.worldX, fxY - 12, true);
        if (res.armorBroken) {
          this.spawnGuardClash(en.worldX, fxY, dir, true, en.groundY + 10);
          fmSynth.sfx('armor_break');
          if (true) {
            this.cb.onPopup('ARMOR BREAK!', en.worldX, popY, 0xfacc15);
          }
          this.maybeHitZoom(1.028, 115);
          this.cb.onArmorBreak?.(en, proj.playerIndex);
        } else if (res.poiseCounter && true) {
          this.cb.onPopup('POISE!', en.worldX, popY, 0xfacc15);
        }
        this.cb.onSuperMeterDelta?.(proj.playerIndex, 3);
        this.cb.onComboHit(proj.playerIndex, false);
        if (res.killed) {
          this.awardScoreAndCheck1Up(proj.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
          if (en.def.isBoss) this.maybeHitZoom(1.04, 150);
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(en, res.killed, proj.playerIndex);
      }
    }

    for (let i = 0; i < bikers.length; i++) {
      const bk = bikers[i];
      if (bk.dead || bk.state !== 'charge') continue;
      if (Math.abs(bk.worldX - gx) <= rx + 24 && Math.abs(bk.groundY - gy) <= ry + 12) {
        if (bk.knockedOffRider()) {
          hitAny = true;
          this.spawnFx('hit_heavy', bk.worldX, bk.groundY - 38, proj.facing === -1, 0xf97316);
          this.maybeHitZoom(1.028, 115);
          this.awardScoreAndCheck1Up(proj.playerIndex, 600, bk.worldX, bk.groundY - 92);
          this.cb.onPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
          this.cb.onComboHit(proj.playerIndex, false);
          this.cb.onBikerKnockOff(bk, proj.playerIndex);
        }
      }
    }

    if (props) {
      for (let i = 0; i < props.length; i++) {
        const prop = props[i];
        if (prop.broken) continue;
        if (Math.abs(prop.worldX - gx) <= rx + 18 && Math.abs(prop.groundY - gy) <= ry + 12) {
          this.hitProp(prop, proj.damage, proj.facing, proj.playerIndex);
        }
      }
    }

    if (hitAny) {
      this.cb.onHitstop(52);
    }
    proj.destroy();
  }

  /**
   * Resolves Wave 6B shooting & multi-throw weapon projectiles (`bolt_laser`, `bolt_smg`,
   * `bolt_arcane`, `grenade_lob`, and ranged `kunai`) with anti-cheese boss scaling & 0.35x meter gain.
   */
  public resolveRangedProjectile(
    proj: ProjectileEntity,
    enemies: EnemyEntity[],
    bikers: BikerEnemy[],
    seagull: SeagullEntity | null,
    props?: PropEntity[]
  ): boolean {
    if (!proj.active) return false;

    // 1. Parabolic Irn-Bru Fizz-Grenade: detonate on 2nd bounce or direct contact!
    if (proj.kind === 'grenade_lob') {
      if (proj.pendingDetonation) {
        this.detonateFizzGrenade(proj, enemies, bikers, props);
        return true;
      }
      if (proj.z <= 64) {
        for (let i = 0; i < enemies.length; i++) {
          const en = enemies[i];
          if (en.dead || en.state === 'dying') continue;
          const sp = en.sizeProfile;
          if (
            Math.abs(en.worldX - proj.worldX) <= sp.hurtboxRadiusX + 16 &&
            Math.abs(en.groundY - proj.groundY) <= Math.max(18, sp.hurtboxDepthY + 2)
          ) {
            this.detonateFizzGrenade(proj, enemies, bikers, props);
            return true;
          }
        }
        for (let i = 0; i < bikers.length; i++) {
          const bk = bikers[i];
          if (bk.dead || bk.state !== 'charge') continue;
          if (Math.abs(bk.worldX - proj.worldX) <= 38 && Math.abs(bk.groundY - proj.groundY) <= 22) {
            this.detonateFizzGrenade(proj, enemies, bikers, props);
            return true;
          }
        }
        if (props) {
          for (let i = 0; i < props.length; i++) {
            const prop = props[i];
            if (prop.broken) continue;
            if (Math.abs(prop.worldX - proj.worldX) <= 24 && Math.abs(prop.groundY - proj.groundY) <= 20) {
              this.detonateFizzGrenade(proj, enemies, bikers, props);
              return true;
            }
          }
        }
      }
      return false;
    }

    const color = proj.slashColor ?? 0x38bdf8;
    const isKunai = proj.kind === 'kunai';

    // 2. Enemies (+/-18px Z-hitband, anti-cheese boss scaling, Poise Counter & block respect!)
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.dead || en.state === 'dying' || proj.hitIds.has(en)) continue;
      const sp = en.sizeProfile;
      if (
        Math.abs(en.worldX - proj.worldX) <= sp.hurtboxRadiusX + 14 &&
        Math.abs(en.groundY - proj.groundY) <= Math.max(18, sp.hurtboxDepthY + 4)
      ) {
        proj.hitIds.add(en);
        const effDmg = Math.max(1, Math.round(proj.damage * (en.def.isBoss ? proj.bossDamageMult : 1.0)));
        const res = en.takeDamage(effDmg, proj.facing, false, proj.canBreakBlock, proj.armorDamage);
        this.cb.onHitVictim?.(en);

        const fxY = en.groundY + sp.hitFxOffsetY;
        const popY = en.groundY - sp.popupOffsetY;

        if (res.blocked) {
          this.spawnFx('hit_light', proj.worldX, fxY, proj.facing === -1, 0x99eeff, en.groundY + 8, 0.85);
          this.spawnImpactSparks(proj.worldX, fxY, proj.facing, 0x99eeff, 3);
          this.spawnGuardClash(proj.worldX, fxY, proj.facing, false, en.groundY + 9);
          fmSynth.sfx('block_clang');
          this.cb.onPopup('BLOCK!', en.worldX, popY, 0x99eeff);
          proj.destroy();
          return true;
        }

        this.spawnFx(
          proj.kind === 'bolt_arcane' || isKunai ? 'hit_heavy' : 'hit_light',
          proj.worldX,
          fxY,
          proj.facing === -1,
          color,
          en.groundY + 8,
          Math.min(1.1, sp.hitFlashScale)
        );
        this.spawnImpactSparks(proj.worldX, fxY, proj.facing, color, isKunai ? 4 : 3);

        if (res.armorBroken) {
          this.spawnGuardClash(proj.worldX, fxY, proj.facing, true, en.groundY + 9);
          fmSynth.sfx('armor_break');
          if (true) {
            this.cb.onPopup('ARMOR BREAK!', en.worldX, popY, 0xfacc15);
          }
          this.maybeHitZoom(1.028, 115);
          this.cb.onArmorBreak?.(en, proj.playerIndex);
        } else if (res.armored) {
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.cb.onPopup('ARMOR!', en.worldX, popY, 0xf59e0b);
          }
        } else if (res.poiseCounter) {
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.cb.onPopup('POISE!', en.worldX, popY, 0xfacc15);
          }
        } else {
          fmSynth.sfx(proj.sfxHit ?? (isKunai ? 'weapon_hit_blade' : 'hit_light'));
        }

        // Crisp subtle feedback without stalling rapid fire + anti-cheese 0.35x super meter gain
        this.cb.onHitstop(isKunai ? 32 : proj.kind === 'bolt_smg' ? 16 : 22);
        this.cb.onShake(isKunai ? 1.5 : 0.9, 65);
        this.showDamageNumber(effDmg, en.worldX, fxY - 10, false);
        this.cb.onSuperMeterDelta?.(proj.playerIndex, 2);
        this.cb.onComboHit(proj.playerIndex, false);

        if (res.killed) {
          this.awardScoreAndCheck1Up(proj.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
          if (en.def.isBoss) this.maybeHitZoom(1.04, 150);
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(en, res.killed, proj.playerIndex);

        if (!proj.piercing && proj.hitIds.size >= proj.maxPierce) {
          proj.destroy();
          return true;
        }
      }
    }

    // 3. Mounted bikers
    for (let i = 0; i < bikers.length; i++) {
      const bk = bikers[i];
      if (bk.dead || bk.state !== 'charge' || proj.hitIds.has(bk)) continue;
      if (Math.abs(bk.worldX - proj.worldX) <= 40 && Math.abs(bk.groundY - proj.groundY) <= 24) {
        proj.hitIds.add(bk);
        if (bk.knockedOffRider()) {
          fmSynth.sfx(proj.sfxHit ?? 'hit_heavy');
          this.spawnFx('hit_heavy', bk.worldX, bk.groundY - 38, proj.facing === -1, color);
          this.spawnImpactSparks(bk.worldX, bk.groundY - 38, proj.facing, 0xffcf44, 5, true);
          this.cb.onHitstop(52);
          this.cb.onShake(2.6, 130);
          this.maybeHitZoom(1.028, 115);
          this.awardScoreAndCheck1Up(proj.playerIndex, 600, bk.worldX, bk.groundY - 92);
          this.cb.onPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
          this.cb.onSuperMeterDelta?.(proj.playerIndex, 4);
          this.cb.onComboHit(proj.playerIndex, false);
          this.cb.onBikerKnockOff(bk, proj.playerIndex);
          if (!proj.piercing && proj.hitIds.size >= proj.maxPierce) {
            proj.destroy();
            return true;
          }
        }
      }
    }

    // 4. Seagull (W1-2 Easter Egg!)
    if (seagull && !seagull.dead && seagull.state === 'swoop' && !proj.hitIds.has(seagull)) {
      if (Math.abs(seagull.worldX - proj.worldX) <= 42 && Math.abs(seagull.groundY - proj.groundY) <= 32) {
        proj.hitIds.add(seagull);
        seagull.scareAway();
        this.awardScoreAndCheck1Up(proj.playerIndex, 500, seagull.worldX, seagull.groundY - 82);
        this.spawnFx('hit_light', seagull.worldX, seagull.groundY - seagull.z);
        this.cb.onPopup('NOT MY HAGGIS! +500', seagull.worldX, seagull.groundY - 72, 0x38bdf8);
        this.cb.onDropPickup('cassette', seagull.worldX, seagull.groundY);
        proj.destroy();
        return true;
      }
    }

    // 5. Breakable props & hazard drums
    if (props) {
      for (let i = 0; i < props.length; i++) {
        const prop = props[i];
        if (prop.broken || proj.hitIds.has(prop)) continue;
        if (Math.abs(prop.worldX - proj.worldX) <= 26 && Math.abs(prop.groundY - proj.groundY) <= 22) {
          proj.hitIds.add(prop);
          this.hitProp(prop, proj.damage, proj.facing, proj.playerIndex);
          if (!proj.piercing && proj.hitIds.size >= proj.maxPierce) {
            proj.destroy();
            return true;
          }
        }
      }
    }

    return false;
  }

  /** Resolves a deliberately thrown weapon projectile against enemies, bikers, seagull, and breakable props. */
  public resolveThrownWeaponProjectile(
    proj: ProjectileEntity,
    enemies: EnemyEntity[],
    bikers: BikerEnemy[],
    seagull: SeagullEntity | null,
    props?: PropEntity[]
  ): boolean {
    if (!proj.active || proj.kind !== 'thrown_weapon' || !proj.weaponType) return false;
    const wDef = ITEM_DEFS[proj.weaponType];
    const isAmmoKunai = Boolean(wDef.weaponProfile?.ammoThrow);
    const isGlassShatter = Boolean(wDef.weaponProfile?.shatterOnLastHit);
    const isRangedGunHurl = wDef.gripArchetype === 'ranged_gun';
    const slashColor = proj.slashColor ?? 0x48e0f0;
    const bounceDir: 1 | -1 = proj.facing === 1 ? -1 : 1;

    const finishImpact = (impactX: number, impactGroundY: number) => {
      if (isAmmoKunai || isRangedGunHurl) {
        if (isRangedGunHurl) {
          fmSynth.sfx('weapon_break');
          this.spawnImpactSparks(impactX, impactGroundY - 38, proj.facing, slashColor, 6, true);
        }
        proj.destroy();
        return;
      }
      if (proj.shatterOnImpact || proj.remainingUses <= 1) {
        fmSynth.sfx(isGlassShatter ? 'prop_glass_smash' : 'weapon_break');
        if (isGlassShatter) {
          this.spawnFx('debris_glass', impactX, impactGroundY - 36, proj.facing === -1, slashColor, impactGroundY + 11);
        }
        this.spawnImpactSparks(impactX, impactGroundY - 38, proj.facing, slashColor, 7, true);
        this.cb.onPopup(isGlassShatter ? 'SHATTER!' : 'CRACK!', impactX, impactGroundY - 76, slashColor);
      } else {
        this.cb.onThrownWeaponBounce?.(
          proj.weaponType!,
          impactX - proj.facing * 22,
          impactGroundY + 4,
          proj.remainingUses - 1,
          bounceDir
        );
      }
      proj.destroy();
    };

    for (let i = 0; i < enemies.length; i++) {
      const enemy = enemies[i];
      if (enemy.dead || enemy.state === 'dying' || proj.hitIds.has(enemy)) continue;
      const sp = enemy.sizeProfile;
      if (Math.abs(enemy.worldX - proj.worldX) <= sp.hurtboxRadiusX + 18 && Math.abs(enemy.groundY - proj.groundY) <= sp.hurtboxDepthY + 14) {
        proj.hitIds.add(enemy);
        const effDmg = isGlassShatter ? Math.round(proj.damage * 1.5) : proj.damage;
        const res = enemy.takeDamage(effDmg, proj.facing, true, true, 2);
        this.cb.onHitVictim?.(enemy);
        const fxY = enemy.groundY + sp.hitFxOffsetY;
        const popY = enemy.groundY - sp.popupOffsetY;
        this.spawnFx('hit_heavy', enemy.worldX, fxY, proj.facing === -1, slashColor, enemy.groundY + 8, sp.hitFlashScale);
        this.spawnImpactSparks(enemy.worldX, fxY, proj.facing, slashColor, 6, true);
        if (proj.weaponType === 'cone_bat') {
          this.cb.onConeTossHit?.(enemy.worldX, popY - 14, proj.playerIndex);
        }
        if (res.armorBroken) {
          this.spawnGuardClash(enemy.worldX, fxY, proj.facing, true, enemy.groundY + 9);
          fmSynth.sfx('armor_break');
          if (true) {
            this.cb.onPopup('ARMOR BREAK!', enemy.worldX, popY, 0xfacc15);
          }
          this.maybeHitZoom(1.028, 115);
          this.cb.onArmorBreak?.(enemy, proj.playerIndex);
          this.cb.onPlayerHitEvent?.(proj.playerIndex, 'specialEvent');
        } else if (res.armored) {
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.cb.onPopup('ARMOR!', enemy.worldX, popY, 0xf59e0b);
          }
        } else {
          fmSynth.sfx(wDef.weaponProfile?.sfxHit ?? 'weapon_hit_metal');
          this.cb.onPlayerHitEvent?.(proj.playerIndex, 'heavyHit');
        }
        this.cb.onHitstop(isGlassShatter ? 84 : 76);
        this.cb.onShake(isGlassShatter ? 3.6 : 3.2, 150);
        this.showDamageNumber(effDmg, enemy.worldX, fxY - 12, true);
        this.cb.onComboHit(proj.playerIndex);
        if (res.killed) {
          this.awardScoreAndCheck1Up(proj.playerIndex, enemy.def.scoreValue, enemy.worldX, enemy.groundY - 96);
          if (enemy.def.isBoss) this.maybeHitZoom(1.04, 150);
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(enemy, res.killed, proj.playerIndex);
        finishImpact(enemy.worldX, enemy.groundY);
        return true;
      }
    }

    for (let i = 0; i < bikers.length; i++) {
      const bk = bikers[i];
      if (bk.dead || bk.state !== 'charge' || proj.hitIds.has(bk)) continue;
      if (Math.abs(bk.worldX - proj.worldX) <= 44 && Math.abs(bk.groundY - proj.groundY) <= 28) {
        proj.hitIds.add(bk);
        if (bk.knockedOffRider()) {
          fmSynth.sfx(wDef.weaponProfile?.sfxHit ?? 'weapon_hit_metal');
          this.spawnFx('hit_heavy', bk.worldX, bk.groundY - 38, proj.facing === -1, slashColor);
          this.spawnImpactSparks(bk.worldX, bk.groundY - 38, proj.facing, 0xffcf44, 6, true);
          this.cb.onHitstop(82);
          this.cb.onShake(3.4, 160);
          this.maybeHitZoom(1.028, 115);
          this.awardScoreAndCheck1Up(proj.playerIndex, 600, bk.worldX, bk.groundY - 92);
          this.cb.onPopup('DISMOUNT! +600', bk.worldX, bk.groundY - 82, 0xffcf44);
          this.cb.onPlayerHitEvent?.(proj.playerIndex, 'specialEvent');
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
        this.awardScoreAndCheck1Up(proj.playerIndex, 500, seagull.worldX, seagull.groundY - 82);
        this.spawnFx('hit_light', seagull.worldX, seagull.groundY - seagull.z);
        this.cb.onPopup('NOT MY HAGGIS! +500', seagull.worldX, seagull.groundY - 72, 0x38bdf8);
        this.cb.onDropPickup('cassette', seagull.worldX, seagull.groundY);
        finishImpact(seagull.worldX, seagull.groundY);
        return true;
      }
    }

    // Thrown weapons can smash crates, clay pots, pedestals & detonate hazard drums from range!
    if (props) {
      for (let i = 0; i < props.length; i++) {
        const prop = props[i];
        if (prop.broken || proj.hitIds.has(prop)) continue;
        if (Math.abs(prop.worldX - proj.worldX) <= 30 && Math.abs(prop.groundY - proj.groundY) <= 24) {
          proj.hitIds.add(prop);
          this.hitProp(prop, proj.damage, proj.facing, proj.playerIndex);
          finishImpact(prop.worldX, prop.groundY);
          return true;
        }
      }
    }

    return false;
  }

  public resolveThrownBowling(enemies: EnemyEntity[]): void {
    for (let i = 0; i < enemies.length; i++) {
      const thrown = enemies[i];
      if (thrown.dead || thrown.state !== 'thrown') continue;
      for (let j = 0; j < enemies.length; j++) {
        const other = enemies[j];
        if (other === thrown || other.dead || other.state === 'dying' || other.state === 'thrown' || thrown.throwHitSet.has(other)) {
          continue;
        }
        const sp = other.sizeProfile;
        if (Math.abs(other.worldX - thrown.worldX) <= sp.hurtboxRadiusX + 26 && Math.abs(other.groundY - thrown.groundY) <= sp.hurtboxDepthY + 18) {
          thrown.throwHitSet.add(other);
          const dir: 1 | -1 = thrown.vx >= 0 ? 1 : -1;
          const chainBonus = Math.min(3, thrown.throwHitSet.size - 1) * 4;
          const bowlDmg = Math.max(1, Math.round((22 + chainBonus) * sessionStore.getTeamModifiers().damageMultiplier));
          const res = other.takeDamage(bowlDmg, dir, true, true, 2);
          this.cb.onHitVictim?.(other);
          const fxY = other.groundY + sp.hitFxOffsetY;
          this.spawnFx('hit_heavy', other.worldX, fxY, dir === -1, undefined, other.groundY + 8, sp.hitFlashScale);
          this.spawnImpactSparks(other.worldX, fxY, dir, 0x48e0f0, 7);
          this.cb.onHitstop(32);
          this.cb.onShake(3.2, 120);
          if (res.armorBroken) {
            this.spawnGuardClash(other.worldX, fxY, dir, true, other.groundY + 9);
            fmSynth.sfx('armor_break');
            if (true) {
              this.cb.onPopup('ARMOR BREAK!', other.worldX, other.groundY - sp.popupOffsetY, 0xfacc15);
            }
            this.cb.onArmorBreak?.(other, thrown.throwOwner);
            this.cb.onPlayerHitEvent?.(thrown.throwOwner, 'specialEvent');
          } else if (res.armored) {
            fmSynth.sfx('armor_absorb');
          } else {
            fmSynth.sfx('hit_heavy');
            this.cb.onPlayerHitEvent?.(thrown.throwOwner, 'heavyHit');
          }
          this.showDamageNumber(bowlDmg, other.worldX, fxY - 12, false);
          this.cb.onComboHit(thrown.throwOwner);
          if (res.killed) {
            this.awardScoreAndCheck1Up(thrown.throwOwner, other.def.scoreValue, other.worldX, other.groundY - 96);
            fmSynth.sfx('ko_groan');
          }
          this.cb.onEnemyHit(other, res.killed, thrown.throwOwner);
        }
      }
    }
  }

  /** Visual Pitch P47: guardClashSparks (shield_clash / knock_wave). */
  private spawnGuardClash(x: number, y: number, dir: 1 | -1, isBreak: boolean, depth: number): void {
    const mode = visualFlags.get('guardClashSparks');
    if (mode === 'off') return;
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (!isBreak) {
      const a = this.scene.add
        .rectangle(rx, ry, 24, 3, 0x48e0f0, 0.95)
        .setAngle(45)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(depth);
      const b = this.scene.add
        .rectangle(rx, ry, 24, 3, 0xffffff, 0.95)
        .setAngle(-45)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(depth + 0.1);
      this.scene.tweens.add({
        targets: [a, b],
        scaleX: 1.45,
        scaleY: 0.35,
        alpha: 0,
        duration: 130,
        ease: 'Quad.easeOut',
        onComplete: () => {
          a.destroy();
          b.destroy();
        }
      });
      return;
    }
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + (dir === -1 ? 0.2 : 0);
      const shard = this.scene.add
        .rectangle(rx, ry, 6, 2, i % 2 === 0 ? 0xffcf44 : 0xffffff, 0.96)
        .setAngle((ang * 180) / Math.PI)
        .setDepth(depth);
      this.scene.tweens.add({
        targets: shard,
        x: Math.round(rx + Math.cos(ang) * 32),
        y: Math.round(ry + Math.sin(ang) * 24),
        alpha: 0,
        duration: 220,
        ease: 'Quad.easeOut',
        onComplete: () => shard.destroy()
      });
    }
    if (mode === 'knock_wave') {
      this.spawnFx('shock_ring', rx, ry, false, 0xffcf44, depth + 0.2, 1.18);
    }
  }
}
