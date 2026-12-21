import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import type { BanterTrigger } from '../data/banter';
import { ITEM_DEFS, getWeaponTiming } from '../data/items';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import { PickupEntity } from '../entities/Pickup';
import { ProjectileEntity } from '../entities/Projectile';
import type { FighterId, PlayerInputState, StageBoundsProvider, StageDef, WeaponType } from '../types/game';
import type { CombatSystem } from './CombatSystem';
import type { InputManager } from './InputManager';
import { sessionStore } from './SessionStore';
import type { SuperMeterSystem } from './SuperMeterSystem';
import type { TeamAssistSystem } from './TeamAssistSystem';
import { visualFlags } from './VisualFlags';

/**
 * Modular Brawler Player State Machine & Moveset Controller (v3.0).
 *
 * Handles unarmed combos, 3-step melee weapon combos, hold-or-tap `ranged_gun` auto-fire
 * (`synth_blaster`, `berlin_smg`, `arcane_repeater`), immediate Attack `thrown_pack` throws
 * (`kunai`, `kunai_pack`, `irnbru_bombs`), per-hero Signature Weapon Blitzes (`f62->f63`),
 * grapples, Tactical Dodge/Evade Roll, True Sprint + Running Blitz, Unarmed Back-Attack,
 * Tag Assist calls, Hero-Swap Tag Flash Beam, and classic/Star-Meter Specials.
 */

export interface FighterControllerContext {
  scene: Phaser.Scene;
  inputMgr: InputManager;
  combat: CombatSystem;
  superMeter: SuperMeterSystem;
  teamAssist: TeamAssistSystem;
  getStageDef: () => StageDef;
  getBounds: () => StageBoundsProvider;
  getEnemies: () => EnemyEntity[];
  getPickups: () => PickupEntity[];
  getProjectiles: () => ProjectileEntity[];
  markSpecialProjectile?: (proj: ProjectileEntity) => void;
  onNeedStar?: (playerIndex: 0 | 1) => void;
  onNeedSuper?: (playerIndex: 0 | 1) => void;
  onSuperSpecialStart?: (fighter: FighterEntity) => void;
  onSuperBeam?: (fighter: FighterEntity) => void;
  onHeroCustomSuper?: (
    fighter: FighterEntity,
    kind: 'brian_shadow_eclipse' | 'brian_shuriken_vortex' | 'arin_rage_quake' | 'arin_grump_cyclone'
  ) => void;
  onTagSwapChain?: (fighter: FighterEntity, fromX: number, fromY: number) => void;
  isScriptedDefeatTriggered: () => boolean;
  isPlayerDownWaiting: (playerIndex: 0 | 1) => boolean;
  clearPlayerDownWaiting: (playerIndex: 0 | 1) => void;
  setLastHitEnemy: (enemy: EnemyEntity) => void;
  setHitstop: (ms: number) => void;
  registerComboHit: (playerIndex: 0 | 1, grantSuperMeter?: boolean) => void;
  handleFighterKO: (fighter: FighterEntity) => void;
  spawnPopup: (text: string, x: number, y: number, color: number) => void;
  spawnCorvidSurge: (fighter: FighterEntity, fromSpecial?: boolean) => void;
  onSpecialSpotlight?: (fighter: FighterEntity) => void;
  emitBanter: (trigger: BanterTrigger, key?: string, preferHeroId?: FighterId) => void;
}

export class FighterController {
  private readonly ctx: FighterControllerContext;

  constructor(ctx: FighterControllerContext) {
    this.ctx = ctx;
  }

  public getNextLivingTeammate(playerIndex: 0 | 1, current: FighterId): FighterId | null {
    const team = sessionStore.state.players[playerIndex].team;
    const idx = team.findIndex((m) => m.id === current);
    for (let offset = 1; offset < team.length; offset++) {
      const candidate = team[(idx + offset) % team.length];
      if (!candidate.ko && candidate.hp > 0) return candidate.id;
    }
    return null;
  }

  private tryPayQuickSpecialCost(fighter: FighterEntity): boolean {
    if (fighter.quickSpecialCooldownMs > 0) return false;
    if (!this.ctx.superMeter.spendQuick(fighter.playerIndex)) {
      fmSynth.sfx('menu_move');
      this.ctx.onNeedStar?.(fighter.playerIndex);
      this.ctx.spawnPopup('NEED PIP!', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
      return false;
    }
    return true;
  }

  private triggerSuperSpecial(fighter: FighterEntity, moveX: number, refundQuick = false): boolean {
    const meter = this.ctx.superMeter;
    const refundAmt = refundQuick ? meter.getQuickCost() : 0;
    if (meter.getValue(fighter.playerIndex) + refundAmt < meter.getSuperCost()) {
      fmSynth.sfx('menu_move');
      (this.ctx.onNeedSuper ?? this.ctx.onNeedStar)?.(fighter.playerIndex);
      this.ctx.spawnPopup('NEED MAX STAR!', fighter.worldX, fighter.groundY - 86, 0xffcf44);
      return false;
    }
    if (refundQuick) {
      meter.refund(fighter.playerIndex, refundAmt);
    }
    if (!meter.spendSuper(fighter.playerIndex)) return false;

    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    this.ctx.inputMgr.consumeSpecialAttackChord(fighter.playerIndex);
    if (moveX !== 0) fighter.facing = moveX > 0 ? 1 : -1;
    fighter.z = 0;
    fighter.vz = 0;
    fighter.vx = 0;
    fighter.vy = 0;
    fighter.quickSpecialCooldownMs = 260;

    if (fighter.fighterId === 'danny') {
      fighter.invulnMs = 1120;
      fighter.setState('super_special', 1020);
    } else {
      fighter.invulnMs = 760;
      fighter.setState('super_special', 640);
    }
    this.ctx.onSuperSpecialStart?.(fighter);
    this.spawnSpecialCastRipple(fighter);
    return true;
  }

  private findTargetGroundYInCone(fighter: FighterEntity): number | undefined {
    let targetGroundY: number | undefined;
    let bestScore = Infinity;
    const enemies = this.ctx.getEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.dead || en.state === 'dying') continue;
      const dx = (en.worldX - fighter.worldX) * fighter.facing;
      const dy = Math.abs(en.groundY - fighter.groundY);
      if (dx > 12 && dx <= 380 && dy <= 42) {
        const sc = dy * 4 + dx * 0.25;
        if (sc < bestScore) {
          bestScore = sc;
          targetGroundY = en.groundY;
        }
      }
    }
    return targetGroundY;
  }

  private clampWalkY(y: number): number {
    const stageDef = this.ctx.getStageDef();
    const bounds = this.ctx.getBounds();
    const minY = bounds.getMinPlayerY ? bounds.getMinPlayerY() : stageDef.walkMinY;
    const maxY = bounds.getMaxPlayerY ? bounds.getMaxPlayerY() : stageDef.walkMaxY;
    return Math.max(minY, Math.min(maxY, y));
  }

  private fireRangedGunRound(fighter: FighterEntity, moveX: number, midAir = false): boolean {
    const wType = fighter.equippedWeapon;
    if (!wType) return false;
    const wDef = ITEM_DEFS[wType];
    const rp = wDef.rangedProfile;
    if (!rp || wDef.gripArchetype !== 'ranged_gun') return false;

    if (fighter.weaponUses <= 0) {
      fmSynth.sfx('gun_empty_click');
      fighter.dropWeapon(false);
      return false;
    }
    if (fighter.weaponFireCooldownMs > 0) return false;

    if (moveX !== 0) fighter.facing = moveX > 0 ? 1 : -1;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    if (!midAir) {
      fighter.z = 0;
      fighter.vz = 0;
      fighter.vx = 0;
      fighter.vy = 0;
      const shootDur = Math.max(115, Math.min(205, rp.cadenceMs));
      fighter.setState('weapon_shoot', shootDur);
    }

    fighter.weaponFireCooldownMs = rp.cadenceMs;
    const muzzle = fighter.spawnMuzzleFlashAndCasing(wType);
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier * fighter.getDamageMultiplier();
    const baseDmg = Math.max(1, Math.round(wDef.value * dmgScale));
    const baseZ = Math.max(14, Math.min(76, Math.round(fighter.groundY - muzzle.y)));
    fmSynth.sfx(rp.sfxFire);

    if (wType === 'arcane_repeater') {
      // Twin parallel piercing violet-cyan crystal bolts (+/-7px Y)
      const offsets = [-7, 7];
      for (let i = 0; i < offsets.length; i++) {
        this.ctx.getProjectiles().push(
          new ProjectileEntity(
            this.ctx.scene,
            'player',
            'bolt_arcane',
            fighter.playerIndex,
            muzzle.x,
            this.clampWalkY(fighter.groundY + offsets[i]),
            baseZ,
            fighter.facing,
            baseDmg,
            {
              weaponType: wType,
              speed: rp.projectileSpeed,
              pierceCount: rp.pierceCount ?? 2,
              bossDamageMult: rp.bossDamageMult,
              armorDamage: rp.armorDamage,
              canBreakBlock: rp.canBreakBlock,
              projectileFrame: rp.projectileFrame,
              slashColor: wDef.slashColor,
              sfxHit: rp.sfxHit,
              isRangedWeapon: true
            }
          )
        );
      }
    } else if (wType === 'berlin_smg') {
      fighter.smgShotCount += 1;
      const zJitter = Math.round((Math.random() * 2 - 1) * 3);
      const armorDmg = fighter.smgShotCount % 3 === 0 ? 1 : 0;
      this.ctx.getProjectiles().push(
        new ProjectileEntity(
          this.ctx.scene,
          'player',
          'bolt_smg',
          fighter.playerIndex,
          muzzle.x,
          fighter.groundY,
          Math.max(12, baseZ + zJitter),
          fighter.facing,
          baseDmg,
          {
            weaponType: wType,
            speed: rp.projectileSpeed,
            pierceCount: rp.pierceCount ?? 1,
            bossDamageMult: rp.bossDamageMult,
            armorDamage: armorDmg,
            canBreakBlock: rp.canBreakBlock,
            projectileFrame: rp.projectileFrame,
            slashColor: wDef.slashColor,
            sfxHit: rp.sfxHit,
            isRangedWeapon: true
          }
        )
      );
    } else {
      // NSP Starlight Laser Pistol (`synth_blaster`)
      this.ctx.getProjectiles().push(
        new ProjectileEntity(
          this.ctx.scene,
          'player',
          'bolt_laser',
          fighter.playerIndex,
          muzzle.x,
          fighter.groundY,
          baseZ,
          fighter.facing,
          baseDmg,
          {
            weaponType: wType,
            speed: rp.projectileSpeed,
            pierceCount: rp.pierceCount ?? 1,
            bossDamageMult: rp.bossDamageMult,
            armorDamage: rp.armorDamage,
            canBreakBlock: rp.canBreakBlock,
            projectileFrame: rp.projectileFrame,
            slashColor: wDef.slashColor,
            sfxHit: rp.sfxHit,
            isRangedWeapon: true
          }
        )
      );
    }

    fighter.weaponUses = Math.max(0, fighter.weaponUses - 1);
    if (fighter.weaponUses <= 0 && midAir) {
      fmSynth.sfx('gun_empty_click');
      fighter.dropWeapon(false);
    }
    return true;
  }

  private launchThrownPackProjectile(fighter: FighterEntity, overrideX?: number, overrideZ?: number): void {
    const wType = fighter.equippedWeapon;
    if (!wType) return;
    const wDef = ITEM_DEFS[wType];
    const rp = wDef.rangedProfile;
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier * fighter.getDamageMultiplier();
    const muzzle = fighter.getWorldMuzzlePos(wType);
    const spawnX = overrideX ?? muzzle.x;
    const spawnZ = overrideZ ?? Math.max(18, Math.round(fighter.groundY - muzzle.y));

    if (wType === 'irnbru_bombs' && rp) {
      const dmg = Math.max(1, Math.round(wDef.value * dmgScale));
      this.ctx.getProjectiles().push(
        new ProjectileEntity(
          this.ctx.scene,
          'player',
          'grenade_lob',
          fighter.playerIndex,
          spawnX,
          fighter.groundY,
          Math.max(30, spawnZ),
          fighter.facing,
          dmg,
          {
            weaponType: wType,
            speed: rp.projectileSpeed,
            vz: 265,
            gravityZ: 760,
            aoeRadiusX: rp.aoeRadiusX ?? 54,
            aoeRadiusY: rp.aoeRadiusY ?? 32,
            bossDamageMult: rp.bossDamageMult,
            armorDamage: rp.armorDamage,
            canBreakBlock: rp.canBreakBlock,
            projectileFrame: rp.projectileFrame,
            slashColor: wDef.slashColor,
            sfxHit: rp.sfxHit,
            isRangedWeapon: true
          }
        )
      );
    } else if (rp) {
      // kunai / kunai_pack fast piercing whip-throw
      const dmg = Math.max(1, Math.round(wDef.value * dmgScale));
      const targetGroundY = this.findTargetGroundYInCone(fighter);
      this.ctx.getProjectiles().push(
        new ProjectileEntity(
          this.ctx.scene,
          'player',
          'kunai',
          fighter.playerIndex,
          spawnX,
          fighter.groundY,
          Math.max(36, spawnZ),
          fighter.facing,
          dmg,
          {
            weaponType: wType,
            speed: rp.projectileSpeed,
            pierceCount: rp.pierceCount ?? 1,
            bossDamageMult: rp.bossDamageMult,
            armorDamage: rp.armorDamage,
            canBreakBlock: rp.canBreakBlock,
            projectileFrame: rp.projectileFrame,
            slashColor: wDef.slashColor,
            sfxHit: rp.sfxHit,
            targetGroundY,
            isRangedWeapon: true
          }
        )
      );
    }

    fighter.weaponUses = Math.max(0, fighter.weaponUses - 1);
    if (fighter.weaponUses <= 0) {
      fighter.dropWeapon(false);
    }
  }

  private startWeaponSwing(fighter: FighterEntity, step: 1 | 2 | 3): void {
    if (!fighter.equippedWeapon) return;
    const wDef = ITEM_DEFS[fighter.equippedWeapon];
    const profile = wDef.weaponProfile;
    const timing = getWeaponTiming(fighter.equippedWeapon);
    const rangeBonus = wDef.rangeBonus ?? 24;
    const depthBonus = profile?.depthBonus ?? 0;
    const cls = profile?.weaponClass ?? wDef.weaponClass ?? 'medium';

    if (step === 1) {
      fighter.setState('weapon_swing_1', timing.swing1Ms);
      fighter.playAnim('weapon_swing_1', false);
      this.applyComboStepLunge(fighter, 1);
      fmSynth.sfx(profile?.sfxSwing ?? 'weapon_swing_blunt');
      fighter.triggerHitbox(
        50 + rangeBonus,
        24 + depthBonus,
        Math.round(fighter.def.damage.jab1 + wDef.value * 0.75),
        false,
        cls === 'heavy',
        {
          isWeapon: true,
          swingStep: 1,
          activeStartPct: 0.22,
          activeEndPct: 0.58,
          canBreakBlock: cls === 'heavy' || Boolean(profile?.guardBreakBonus),
          armorDamage: cls === 'heavy' ? 2 : 1
        }
      );
    } else if (step === 2) {
      fighter.setState('weapon_swing_2', timing.swing2Ms);
      fighter.playAnim('weapon_swing_2', false);
      this.applyComboStepLunge(fighter, 2);
      fmSynth.sfx(profile?.sfxSwing ?? 'weapon_swing_blunt');
      fighter.triggerHitbox(
        54 + rangeBonus,
        26 + depthBonus,
        Math.round(fighter.def.damage.jab2 + wDef.value * 0.9),
        false,
        cls !== 'light',
        {
          isWeapon: true,
          swingStep: 2,
          activeStartPct: 0.24,
          activeEndPct: 0.6,
          canBreakBlock: cls !== 'light' || Boolean(profile?.guardBreakBonus),
          armorDamage: cls === 'heavy' ? 2 : 1
        }
      );
    } else {
      fighter.setState('weapon_swing_3', timing.swing3Ms);
      fighter.playAnim('weapon_swing_3', false);
      this.applyComboStepLunge(fighter, 3);
      fmSynth.sfx('weapon_cleave');
      fighter.triggerHitbox(
        64 + rangeBonus,
        30 + depthBonus + (cls === 'heavy' ? 2 : 0),
        Math.round(fighter.def.damage.finisher + wDef.value * 1.15),
        true,
        true,
        {
          isWeapon: true,
          swingStep: 3,
          activeStartPct: 0.32,
          activeEndPct: 0.66,
          canBreakBlock: true,
          armorDamage: 2
        }
      );
      this.ctx.spawnCorvidSurge(fighter, false);
    }
  }

  private startWeaponThrowState(fighter: FighterEntity, moveX: number): void {
    if (!fighter.equippedWeapon) return;
    if (moveX !== 0) fighter.facing = moveX > 0 ? 1 : -1;
    const wDef = ITEM_DEFS[fighter.equippedWeapon];
    const timing = getWeaponTiming(fighter.equippedWeapon);
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.z = 0;
    fighter.vz = 0;
    fighter.vx = 0;
    fighter.vy = 0;
    const dur =
      wDef.gripArchetype === 'thrown_pack' && wDef.rangedProfile
        ? Math.min(timing.throwMs, Math.max(165, wDef.rangedProfile.cadenceMs))
        : timing.throwMs;
    fighter.setState('weapon_throw', dur);
    fighter.playAnim('weapon_throw', false);
    fmSynth.sfx(wDef.gripArchetype === 'thrown_pack' && wDef.rangedProfile ? wDef.rangedProfile.sfxFire : 'weapon_throw');
  }

  private launchWeaponThrow(fighter: FighterEntity): void {
    const wType = fighter.equippedWeapon;
    if (!wType) return;
    const wDef = ITEM_DEFS[wType];
    if (wDef.gripArchetype === 'thrown_pack' && wDef.rangedProfile) {
      this.launchThrownPackProjectile(fighter);
      return;
    }

    const profile = wDef.weaponProfile;
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier * fighter.getDamageMultiplier();
    // Loaded gun hurl (#168 Sec 4): 26 + ammo knockdown stun!
    const rawThrowDmg =
      wDef.gripArchetype === 'ranged_gun'
        ? 26 + fighter.weaponUses
        : 24 + wDef.value * (profile?.throwMult ?? 1.4);
    const throwDmg = Math.max(1, Math.round(rawThrowDmg * dmgScale));
    const targetGroundY = this.findTargetGroundYInCone(fighter);

    this.ctx.getProjectiles().push(
      new ProjectileEntity(
        this.ctx.scene,
        'player',
        'thrown_weapon',
        fighter.playerIndex,
        fighter.worldX + fighter.facing * 26,
        fighter.groundY,
        42,
        fighter.facing,
        throwDmg,
        {
          weaponType: wType,
          remainingUses: fighter.weaponUses,
          targetGroundY
        }
      )
    );

    if (profile?.ammoThrow) {
      fighter.weaponUses -= 1;
      if (fighter.weaponUses <= 0) fighter.dropWeapon(false);
    } else {
      fighter.dropWeapon(false);
    }
  }

  private startBackAttack(fighter: FighterEntity): void {
    this.ctx.inputMgr.consumeAttackJumpChord(fighter.playerIndex);
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.z = 0;
    fighter.vz = 0;
    fighter.vx = 0;
    fighter.vy = 0;
    fighter.setState('back_attack', 295);
    fighter.playAnim('back_attack', false);
    fmSynth.sfx('back_attack');
    const backDir: 1 | -1 = fighter.facing === 1 ? -1 : 1;
    const dmg = Math.round(fighter.def.damage.jab2 * 1.15);
    fighter.triggerHitbox(66, 26, dmg, true, true, {
      behind: true,
      activeStartPct: 0.16,
      activeEndPct: 0.68,
      armorDamage: 1,
      canBreakBlock: true
    });
    this.ctx.combat.spawnFx(
      'slash_arc',
      fighter.worldX + backDir * 30,
      fighter.groundY - 44,
      backDir === -1,
      fighter.def.accentColor,
      fighter.groundY + 6
    );
  }

  private startDodgeRoll(fighter: FighterEntity, inp: PlayerInputState): boolean {
    if (fighter.dodgeCooldownMs > 0) return false;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
    const rawDx = inp.dodgeDirX ?? 0;
    const rawDy = inp.dodgeDirY ?? 0;

    if (rawDy !== 0 && Math.abs(rawDx) <= 0.5) {
      // Snappy Z-lane sidestep roll from double-tap Up/Down
      fighter.vy = Math.sign(rawDy) * 215 * spdMult;
      fighter.vx = rawDx * 150 * spdMult;
    } else if (rawDx !== 0 || rawDy !== 0) {
      const len = Math.hypot(rawDx, rawDy) || 1;
      fighter.vx = (rawDx / len) * 275 * spdMult;
      fighter.vy = (rawDy / len) * 190 * spdMult;
      if (rawDx !== 0) fighter.facing = rawDx > 0 ? 1 : -1;
    } else {
      fighter.vx = fighter.facing * 275 * spdMult;
      fighter.vy = 0;
    }

    fighter.z = 0;
    fighter.vz = 0;
    fighter.dodgeCooldownMs = 550;
    fighter.invulnMs = Math.max(fighter.invulnMs, 160);
    fighter.setState('dodge', 260);
    fighter.playAnim('dodge', false);
    fmSynth.sfx('dodge_roll');
    return true;
  }

  /** Fires per-hero signature ranged/thrown/melee weapon special burst on weapon_blitz (`f62->f63`, #168 Sec 2B & 4). */
  private triggerWeaponBlitzPayload(fighter: FighterEntity): void {
    const wType = fighter.equippedWeapon;
    if (!wType) return;
    const wDef = ITEM_DEFS[wType];
    const rp = wDef.rangedProfile;
    const arch = wDef.gripArchetype ?? 'melee_light';
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier * fighter.getDamageMultiplier();

    if (arch === 'ranged_gun' && rp) {
      const muzzle = fighter.spawnMuzzleFlashAndCasing(wType);
      const baseZ = Math.max(16, Math.min(72, Math.round(fighter.groundY - muzzle.y)));
      const baseDmg = Math.max(1, Math.round(wDef.value * dmgScale));

      if (wType === 'berlin_smg') {
        // Sliding 5-round strafe burst spaced 48ms apart!
        const shots = Math.min(5, fighter.weaponUses);
        for (let s = 0; s < shots; s++) {
          this.ctx.scene.time.delayedCall(s * 48, () => {
            if (!fighter.sprite.active || fighter.state !== 'weapon_blitz' || !fighter.equippedWeapon) return;
            const m = fighter.spawnMuzzleFlashAndCasing('berlin_smg');
            fmSynth.sfx('gun_smg');
            fighter.smgShotCount += 1;
            const zJit = Math.round((Math.random() * 2 - 1) * 4);
            this.ctx.getProjectiles().push(
              new ProjectileEntity(
                this.ctx.scene,
                'player',
                'bolt_smg',
                fighter.playerIndex,
                m.x,
                fighter.groundY,
                Math.max(12, Math.round(fighter.groundY - m.y) + zJit),
                fighter.facing,
                baseDmg,
                {
                  weaponType: 'berlin_smg',
                  speed: rp.projectileSpeed,
                  pierceCount: 1,
                  bossDamageMult: rp.bossDamageMult,
                  armorDamage: fighter.smgShotCount % 3 === 0 ? 1 : 0,
                  canBreakBlock: false,
                  projectileFrame: rp.projectileFrame,
                  slashColor: wDef.slashColor,
                  sfxHit: rp.sfxHit,
                  isRangedWeapon: true
                }
              )
            );
            fighter.weaponUses = Math.max(0, fighter.weaponUses - 1);
            if (fighter.weaponUses <= 0) {
              fmSynth.sfx('gun_empty_click');
              fighter.dropWeapon(false);
            }
          });
        }
      } else {
        // synth_blaster 3-bolt starlight fan OR arcane_repeater 3-bolt wide piercing spread (costs up to 3 ammo)
        const shots = Math.min(3, fighter.weaponUses);
        const offsets = shots === 3 ? [-20, 0, 20] : shots === 2 ? [-12, 12] : [0];
        fmSynth.sfx(rp.sfxFire);
        for (let i = 0; i < offsets.length; i++) {
          this.ctx.getProjectiles().push(
            new ProjectileEntity(
              this.ctx.scene,
              'player',
              rp.projectileKind,
              fighter.playerIndex,
              muzzle.x,
              this.clampWalkY(fighter.groundY + offsets[i]),
              baseZ,
              fighter.facing,
              baseDmg,
              {
                weaponType: wType,
                speed: rp.projectileSpeed,
                pierceCount: rp.pierceCount ?? 1,
                bossDamageMult: rp.bossDamageMult,
                armorDamage: rp.armorDamage,
                canBreakBlock: rp.canBreakBlock,
                projectileFrame: rp.projectileFrame,
                slashColor: wDef.slashColor,
                sfxHit: rp.sfxHit,
                isRangedWeapon: true
              }
            )
          );
        }
        fighter.weaponUses = Math.max(0, fighter.weaponUses - shots);
        if (fighter.weaponUses <= 0) {
          fmSynth.sfx('gun_empty_click');
          fighter.dropWeapon(false);
        }
      }
      return;
    }

    if (arch === 'thrown_pack' && rp) {
      const muzzle = fighter.getWorldMuzzlePos(wType);
      const dmg = Math.max(1, Math.round(wDef.value * dmgScale));
      if (wType === 'irnbru_bombs') {
        // Twin fizz-bomb toss (short + far arc)
        const count = Math.min(2, fighter.weaponUses);
        const speeds = count === 2 ? [195, 295] : [250];
        fmSynth.sfx(rp.sfxFire);
        for (let i = 0; i < speeds.length; i++) {
          this.ctx.getProjectiles().push(
            new ProjectileEntity(
              this.ctx.scene,
              'player',
              'grenade_lob',
              fighter.playerIndex,
              muzzle.x,
              fighter.groundY,
              36,
              fighter.facing,
              dmg,
              {
                weaponType: wType,
                speed: speeds[i],
                vz: 255 + i * 28,
                gravityZ: 760,
                aoeRadiusX: rp.aoeRadiusX ?? 54,
                aoeRadiusY: rp.aoeRadiusY ?? 32,
                bossDamageMult: rp.bossDamageMult,
                armorDamage: rp.armorDamage,
                canBreakBlock: true,
                projectileFrame: rp.projectileFrame,
                slashColor: wDef.slashColor,
                sfxHit: rp.sfxHit,
                isRangedWeapon: true
              }
            )
          );
        }
        fighter.weaponUses = Math.max(0, fighter.weaponUses - count);
        if (fighter.weaponUses <= 0) fighter.dropWeapon(false);
      } else {
        // 3-kunai Shadow Fan!
        const count = Math.min(3, fighter.weaponUses);
        const offsets = count === 3 ? [-22, 0, 22] : count === 2 ? [-14, 14] : [0];
        fmSynth.sfx(rp.sfxFire);
        for (let i = 0; i < offsets.length; i++) {
          this.ctx.getProjectiles().push(
            new ProjectileEntity(
              this.ctx.scene,
              'player',
              'kunai',
              fighter.playerIndex,
              muzzle.x,
              this.clampWalkY(fighter.groundY + offsets[i]),
              40,
              fighter.facing,
              dmg,
              {
                weaponType: wType,
                speed: rp.projectileSpeed,
                pierceCount: rp.pierceCount ?? 2,
                bossDamageMult: rp.bossDamageMult,
                armorDamage: rp.armorDamage,
                canBreakBlock: false,
                projectileFrame: rp.projectileFrame,
                slashColor: wDef.slashColor,
                sfxHit: rp.sfxHit,
                isRangedWeapon: true
              }
            )
          );
        }
        fighter.weaponUses = Math.max(0, fighter.weaponUses - count);
        if (fighter.weaponUses <= 0) fighter.dropWeapon(false);
      }
      return;
    }

    // Melee Hero Signature Flair on weapon_blitz (`f62 -> f63`)!
    if (fighter.fighterId === 'danny') {
      // Danny STARLIGHT SLIDE: fires a gold-cyan crescent wave forward!
      const wave = new ProjectileEntity(
        this.ctx.scene,
        'player',
        'star_blast',
        fighter.playerIndex,
        fighter.worldX + fighter.facing * 32,
        fighter.groundY,
        36,
        fighter.facing,
        Math.max(1, Math.round(wDef.value * 0.9 * dmgScale))
      );
      this.ctx.getProjectiles().push(wave);
      this.ctx.combat.spawnFx('star_burst', fighter.worldX + fighter.facing * 24, fighter.groundY - 34, fighter.facing === -1, 0xffe066, fighter.groundY + 7, 0.85);
    } else if (fighter.fighterId === 'arin') {
      // Arin CHINBREAKER SLAM: seismic amber shock_ring burst!
      fmSynth.sfx('boss_slam');
      this.ctx.combat.spawnFx('shock_ring', fighter.worldX + fighter.facing * 32, fighter.groundY - 10, false, 0xf59e0b, fighter.groundY + 8, 1.15);
      this.ctx.combat.spawnImpactSparks(fighter.worldX + fighter.facing * 32, fighter.groundY - 14, fighter.facing, 0xffcf44, 6, true);
    }
  }

  private startBlitzMove(fighter: FighterEntity, dir: 1 | -1, fromSprint: boolean): void {
    this.ctx.inputMgr.consumeBlitzWindow(fighter.playerIndex);
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.facing = dir;
    const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
    const baseSpeed = fromSprint ? 278 : 252;
    fighter.vx = dir * baseSpeed * spdMult;
    fighter.vy = 0;

    if (fighter.equippedWeapon) {
      const wDef = ITEM_DEFS[fighter.equippedWeapon];
      const arch = wDef.gripArchetype ?? 'melee_light';
      const timing = getWeaponTiming(fighter.equippedWeapon);

      if (arch === 'ranged_gun' || arch === 'thrown_pack') {
        const dur = fighter.equippedWeapon === 'berlin_smg' ? 360 : 310;
        fighter.vx = dir * (fighter.equippedWeapon === 'berlin_smg' ? 215 : 170) * spdMult;
        fighter.setState('weapon_blitz', dur);
        fighter.playAnim('weapon_blitz', false);
        return;
      }

      // Melee Hero Signature Weapon Blitz (Danny Starlight Slide / Brian Shadow Iaido / Arin Chinbreaker Slam)
      if (fighter.fighterId === 'brian') {
        fighter.vx = dir * 315 * spdMult;
      }
      fighter.setState('weapon_blitz', timing.blitzMs);
      fighter.playAnim('weapon_blitz', false);
      fmSynth.sfx('weapon_cleave');
      const arinBonusReach = fighter.fighterId === 'arin' ? 16 : 0;
      const arinBonusDepth = fighter.fighterId === 'arin' ? 8 : 0;
      fighter.triggerHitbox(
        62 + (wDef.rangeBonus ?? 24) + arinBonusReach,
        28 + arinBonusDepth,
        Math.round(fighter.def.damage.blitz + wDef.value),
        true,
        true,
        {
          isWeapon: true,
          swingStep: 3,
          activeStartPct: 0.2,
          activeEndPct: 0.74,
          armorDamage: fighter.fighterId === 'arin' ? 3 : 2,
          canBreakBlock: true
        }
      );

      // Brian Shadow Iaido crimson dash echoes
      if (fighter.fighterId === 'brian' && !false) {
        for (let g = 1; g <= 2; g++) {
          this.ctx.scene.time.delayedCall(g * 55, () => {
            if (!fighter.sprite.active) return;
            const ghost = this.ctx.scene.add.sprite(fighter.sprite.x, fighter.sprite.y, fighter.def.textureKey, fighter.isV3Hero ? 63 : 21);
            ghost.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
            ghost.setFlipX(fighter.facing === -1);
            ghost.setScale(fighter.sprite.scaleX, fighter.sprite.scaleY);
            ghost.setTint(0xe63946);
            ghost.setAlpha(0.52);
            ghost.setDepth(fighter.groundY - 0.5);
            this.ctx.scene.tweens.add({ targets: ghost, alpha: 0, duration: 200, onComplete: () => ghost.destroy() });
          });
        }
      }
    } else {
      fighter.setState('blitz', 300);
      fighter.playAnim('blitz', false);
      fmSynth.sfx('punch_heavy');
      fighter.triggerHitbox(72, 26, fighter.def.damage.blitz, true, true, {
        activeStartPct: 0.16,
        activeEndPct: 0.74,
        armorDamage: 2,
        canBreakBlock: true
      });
    }

    if (sessionStore.getTeamModifiers().corvidAura && !false) {
      const blitzFrame = HERO_FRAMES.blitz[HERO_FRAMES.blitz.length - 1];
      for (let g = 1; g <= 3; g++) {
        this.ctx.scene.time.delayedCall(g * 45, () => {
          if (!fighter.sprite.active) return;
          const ghost = this.ctx.scene.add.sprite(fighter.sprite.x, fighter.sprite.y, fighter.def.textureKey, blitzFrame);
          ghost.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
          ghost.setFlipX(fighter.facing === -1);
          ghost.setScale(fighter.sprite.scaleX, fighter.sprite.scaleY);
          ghost.setTint(g % 2 === 0 ? 0x48e0f0 : 0xc084fc);
          ghost.setAlpha(0.52);
          ghost.setDepth(fighter.groundY - 0.6);
          this.ctx.scene.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
        });
      }
    }
  }

  private findNearestPickup(fighter: FighterEntity): PickupEntity | null {
    let best: PickupEntity | null = null;
    let bestDist = Infinity;
    const pickups = this.ctx.getPickups();
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (!pk.canBePickedUp()) continue;
      const dx = Math.abs(pk.worldX - fighter.worldX);
      const dy = Math.abs(pk.groundY - fighter.groundY);
      // Unified 44x28 pickup grab radius matching PICK/SWAP hint radius (#163 Sec 3B #1)
      if (dx <= 44 && dy <= 28) {
        const d = dx + dy * 1.4;
        if (d < bestDist) {
          bestDist = d;
          best = pk;
        }
      }
    }
    return best;
  }

  private hasFrontMeleeThreat(fighter: FighterEntity): boolean {
    const enemies = this.ctx.getEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (
        !e.dead &&
        e.state !== 'dying' &&
        e.state !== 'knockdown' &&
        (e.worldX - fighter.worldX) * fighter.facing >= -12 &&
        Math.abs(e.worldX - fighter.worldX) <= 62 + e.sizeProfile.hurtboxRadiusX * 0.5 &&
        Math.abs(e.groundY - fighter.groundY) <= 22 + e.sizeProfile.hurtboxDepthY * 0.4
      ) {
        return true;
      }
    }
    return false;
  }

  private triggerDefensiveSpecial(fighter: FighterEntity): boolean {
    if (!this.tryPayQuickSpecialCost(fighter)) return false;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.invulnMs = 200;
    fighter.quickSpecialCooldownMs = 220;
    fighter.setState('special_def', 300);
    fighter.playAnim('special_def', false);
    fmSynth.sfx('special');
    fighter.triggerHitbox(142, 38, fighter.def.damage.specialDef, true, true, {
      activeStartPct: 0.08,
      activeEndPct: 0.78,
      armorDamage: 2,
      canBreakBlock: true,
      centered: true
    });
    this.ctx.combat.spawnFx(
      fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
      fighter.worldX,
      fighter.groundY - 34
    );
    this.spawnSpecialCastRipple(fighter);
    return true;
  }

  private triggerOffensiveSpecial(fighter: FighterEntity, moveX: number): boolean {
    if (!this.tryPayQuickSpecialCost(fighter)) return false;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.facing = moveX > 0 ? 1 : -1;
    fighter.invulnMs = Math.max(fighter.invulnMs, 110);
    fighter.quickSpecialCooldownMs = 220;
    fighter.setState('special_off', 310);
    fighter.playAnim('special_off', false);
    fmSynth.sfx('special');
    this.ctx.combat.spawnFx(
      fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
      fighter.worldX + fighter.facing * 20,
      fighter.groundY - 38,
      fighter.facing === -1
    );
    this.spawnSpecialCastRipple(fighter);
    return true;
  }

  private updateSuperSpecialBeats(fighter: FighterEntity, p: number): void {
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
    const laneOffsets = (dy: number) => this.clampWalkY(fighter.groundY + dy);

    if (fighter.fighterId === 'danny') {
      if ((fighter.superPhaseFlags & 1) === 0 && p >= 0.44) {
        fighter.superPhaseFlags |= 1;
        fighter.triggerHitbox(190, 56, fighter.def.damage.superSpecial + 4, false, true, {
          activeStartPct: 0.42,
          activeEndPct: 0.68,
          armorDamage: 4,
          canBreakBlock: true,
          centered: true
        });
        this.ctx.onSuperBeam?.(fighter);
        this.ctx.combat.spawnFx('star_burst', fighter.worldX, fighter.groundY - 36, false, 0xffcf44, fighter.groundY + 8, 1.55);
        this.ctx.combat.spawnFx('shock_ring', fighter.worldX, fighter.groundY - 8, false, 0x48e0f0, fighter.groundY + 7, 1.65);
        this.ctx.scene.cameras.main.shake(220, 0.0085);
      }
      if ((fighter.superPhaseFlags & 2) === 0 && p >= 0.50) {
        fighter.superPhaseFlags |= 2;
        const cometDmg = Math.max(1, Math.round(fighter.def.damage.superSpecial * dmgScale));
        for (const dy of [-38, -24, 24, 38]) {
          const comet = new ProjectileEntity(
            this.ctx.scene, 'player', 'star_comet', fighter.playerIndex,
            fighter.worldX + fighter.facing * 30, laneOffsets(dy), 36, fighter.facing, cometDmg,
            { speed: 460, armorDamage: 3, canBreakBlock: true, bossDamageMult: 0.78 }
          );
          this.ctx.markSpecialProjectile?.(comet);
          this.ctx.getProjectiles().push(comet);
        }
      }
      if ((fighter.superPhaseFlags & 4) === 0 && p >= 0.60) {
        fighter.superPhaseFlags |= 4;
        const cometDmg = Math.max(1, Math.round(fighter.def.damage.superSpecial * dmgScale));
        for (const dy of [-12, 12]) {
          const comet = new ProjectileEntity(
            this.ctx.scene, 'player', 'star_comet', fighter.playerIndex,
            fighter.worldX + fighter.facing * 34, laneOffsets(dy), 40, fighter.facing, cometDmg,
            { speed: 490, armorDamage: 3, canBreakBlock: true, bossDamageMult: 0.78 }
          );
          this.ctx.markSpecialProjectile?.(comet);
          this.ctx.getProjectiles().push(comet);
        }
      }
      if ((fighter.superPhaseFlags & 8) === 0 && p >= 0.68) {
        fighter.superPhaseFlags |= 8;
        const leadDmg = Math.max(1, Math.round(fighter.def.damage.superSpecial * 1.4 * dmgScale));
        const lead = new ProjectileEntity(
          this.ctx.scene, 'player', 'star_comet', fighter.playerIndex,
          fighter.worldX + fighter.facing * 38, fighter.groundY, 38, fighter.facing, leadDmg,
          { speed: 520, armorDamage: 4, canBreakBlock: true, bossDamageMult: 0.85 }
        );
        this.ctx.markSpecialProjectile?.(lead);
        this.ctx.getProjectiles().push(lead);
        this.ctx.spawnCorvidSurge(fighter, true);
      }
      if ((fighter.superPhaseFlags & 16) === 0 && p >= 0.82) {
        fighter.superPhaseFlags |= 16;
        const healed = fighter.activateEncoreGroove(8000);
        const msg = healed > 0 ? `ENCORE POWER! +${healed} HP` : 'ENCORE POWER!';
        this.ctx.spawnPopup(msg, fighter.worldX, fighter.groundY - 98, 0xffcf44);
        fmSynth.sfx('pickup_score');
      }
      return;
    }

    // Batch 10 P103 (brianSuperStyle) & P104 (arinSuperStyle)
    if (fighter.fighterId === 'brian') {
      const bMode = visualFlags.get('brianSuperStyle');
      if (bMode !== 'off') {
        if ((fighter.superPhaseFlags & 1) === 0 && p >= 0.25) {
          fighter.superPhaseFlags |= 1;
          this.ctx.onHeroCustomSuper?.(fighter, bMode === 'shadow_eclipse' ? 'brian_shadow_eclipse' : 'brian_shuriken_vortex');
        }
        if (bMode === 'shadow_eclipse' && (fighter.superPhaseFlags & 2) === 0 && p >= 0.55) {
          fighter.superPhaseFlags |= 2;
          const dmg = Math.max(1, Math.round(fighter.def.damage.specialOff * 1.35 * dmgScale));
          for (const dy of [-32, -16, 0, 16, 32]) {
            const sp = new ProjectileEntity(
              this.ctx.scene, 'player', fighter.def.offProjectileKind, fighter.playerIndex,
              fighter.worldX + fighter.facing * 28, laneOffsets(dy), 38, fighter.facing, dmg
            );
            this.ctx.markSpecialProjectile?.(sp);
            this.ctx.getProjectiles().push(sp);
          }
          this.ctx.spawnCorvidSurge(fighter, true);
        }
        if ((fighter.superPhaseFlags & 4) === 0 && p >= 0.8) {
          fighter.superPhaseFlags |= 4;
          fighter.activateEncoreGroove(6000);
          this.ctx.spawnPopup('SUPER POWER!', fighter.worldX, fighter.groundY - 98, 0xffcf44);
          fmSynth.sfx('pickup_score');
        }
        return;
      }
    } else if (fighter.fighterId === 'arin') {
      const aMode = visualFlags.get('arinSuperStyle');
      if (aMode !== 'off') {
        if ((fighter.superPhaseFlags & 1) === 0 && p >= 0.28) {
          fighter.superPhaseFlags |= 1;
          this.ctx.onHeroCustomSuper?.(fighter, aMode === 'rage_quake' ? 'arin_rage_quake' : 'arin_grump_cyclone');
        }
        if ((fighter.superPhaseFlags & 4) === 0 && p >= 0.8) {
          fighter.superPhaseFlags |= 4;
          fighter.activateEncoreGroove(6000);
          this.ctx.spawnPopup('SUPER POWER!', fighter.worldX, fighter.groundY - 98, 0xffcf44);
          fmSynth.sfx('pickup_score');
        }
        return;
      }
    }

    // Brian & Arin default Super Special
    if ((fighter.superPhaseFlags & 1) === 0 && p >= 0.25) {
      fighter.superPhaseFlags |= 1;
      fighter.triggerHitbox(168, 44, fighter.def.damage.superSpecial, true, true, {
        activeStartPct: 0.22,
        activeEndPct: 0.56,
        armorDamage: 3,
        canBreakBlock: true,
        centered: true
      });
      this.ctx.combat.spawnFx(
        fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
        fighter.worldX,
        fighter.groundY - 34
      );
    }
    if ((fighter.superPhaseFlags & 2) === 0 && p >= 0.45) {
      fighter.superPhaseFlags |= 2;
      this.ctx.onSuperBeam?.(fighter);
      const dmg = Math.max(1, Math.round(fighter.def.damage.specialOff * 1.4 * dmgScale));
      for (const dy of [-20, 0, 20]) {
        const sp = new ProjectileEntity(
          this.ctx.scene, 'player', fighter.def.offProjectileKind, fighter.playerIndex,
          fighter.worldX + fighter.facing * 32, laneOffsets(dy), 40, fighter.facing, dmg
        );
        this.ctx.markSpecialProjectile?.(sp);
        this.ctx.getProjectiles().push(sp);
      }
      this.ctx.spawnCorvidSurge(fighter, true);
    }
    if ((fighter.superPhaseFlags & 4) === 0 && p >= 0.8) {
      fighter.superPhaseFlags |= 4;
      fighter.activateEncoreGroove(6000);
      this.ctx.spawnPopup('SUPER POWER!', fighter.worldX, fighter.groundY - 98, 0xffcf44);
      fmSynth.sfx('pickup_score');
    }
  }

  /** Productized P49: bloom_ripple concentric additive rings & 6 radial sparks. */
  private spawnSpecialCastRipple(fighter: FighterEntity): void {
    const sc = this.ctx.scene;
    const rx = Math.round(fighter.worldX);
    const ry = Math.round(fighter.groundY - 30);
    const col = fighter.def.accentColor;
    for (let i = 0; i < 2; i++) {
      const ring = sc.add
        .ellipse(rx, ry, 28 + i * 14, 18 + i * 10, 0x000000, 0)
        .setStrokeStyle(2, i === 0 ? 0xffffff : col, 0.9)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(fighter.groundY + 7 + i * 0.2);
      sc.tweens.add({
        targets: ring,
        scaleX: 2.6 + i * 0.55,
        scaleY: 2.2 + i * 0.45,
        alpha: 0,
        duration: 280,
        delay: i * 45,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy()
      });
    }
    for (let s = 0; s < 6; s++) {
      const ang = (s / 6) * Math.PI * 2;
      const sp = sc.add
        .rectangle(rx, ry, 4, 2, s % 2 === 0 ? col : 0xffffff, 0.95)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(fighter.groundY + 8);
      sc.tweens.add({
        targets: sp,
        x: Math.round(rx + Math.cos(ang) * 44),
        y: Math.round(ry + Math.sin(ang) * 32),
        alpha: 0,
        duration: 240,
        ease: 'Quad.easeOut',
        onComplete: () => sp.destroy()
      });
    }
  }

  private performHeroSwap(fighter: FighterEntity): boolean {
    if (fighter.swapCooldownMs > 0 || fighter.state === 'throw') return false;
    const next = this.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
    if (!next) return false;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);

    // Capture outgoing hero pose for 2-ghost dash-back trail (#169 Sec 3 #2)
    const piPerf = false;
    const oldTex = fighter.def.textureKey;
    const oldFrame = fighter.sprite.frame?.name ?? HERO_FRAMES.idle[0];
    const oldAccent = fighter.def.accentColor;
    const oldX = fighter.sprite.x;
    const oldY = fighter.sprite.y;
    const oldFlip = fighter.sprite.flipX;
    const oldSx = fighter.sprite.scaleX;
    const oldSy = fighter.sprite.scaleY;
    const oldFacing = fighter.facing;

    if (!piPerf) {
      for (let g = 0; g < 2; g++) {
        const ghost = this.ctx.scene.add.sprite(oldX, oldY, oldTex, oldFrame);
        ghost.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
        ghost.setFlipX(oldFlip);
        ghost.setScale(oldSx, oldSy);
        ghost.setTint(oldAccent);
        ghost.setAlpha(0.58 - g * 0.14);
        ghost.setDepth(fighter.groundY - 0.5);
        this.ctx.scene.tweens.add({
          targets: ghost,
          x: Math.round(oldX - oldFacing * (22 + g * 18)),
          alpha: 0,
          duration: 185 + g * 40,
          ease: 'Quad.easeOut',
          onComplete: () => ghost.destroy()
        });
      }
    }

    const wasMidCombo = fighter.hitConnectedThisState;
    fighter.swapTo(next);
    if (wasMidCombo && visualFlags.get('coopLinkCue') === 'swap_tether') {
      this.ctx.onTagSwapChain?.(fighter, oldX, oldY);
    }
    fmSynth.sfx('swap');

    // Hero-accent vertical Tag Flash Beam (32x110, 180ms ease-out) + incoming squash-pop (1.08 -> 1.0)!
    const beamX = Math.round(fighter.worldX);
    const beamY = Math.round(fighter.groundY - 52);
    if (!piPerf) {
      const outerBeam = this.ctx.scene.add
        .rectangle(beamX, beamY, 32, 110, fighter.def.accentColor, 0.72)
        .setDepth(fighter.groundY + 8);
      const innerBeam = this.ctx.scene.add
        .rectangle(beamX, beamY, 12, 110, 0xffffff, 0.88)
        .setDepth(fighter.groundY + 8.5);
      this.ctx.scene.tweens.add({
        targets: [outerBeam, innerBeam],
        scaleX: 0.08,
        alpha: 0,
        duration: 180,
        ease: 'Quad.easeOut',
        onComplete: () => {
          outerBeam.destroy();
          innerBeam.destroy();
        }
      });

      const ds = fighter.sizeProfile.displayScale;
      fighter.sprite.setScale(ds * 1.08, ds * 0.94);
      this.ctx.scene.tweens.add({
        targets: fighter.sprite,
        scaleX: ds,
        scaleY: ds,
        duration: 160,
        ease: 'Quad.easeOut'
      });
    }

    this.ctx.combat.spawnFx(
      'swap_warp',
      fighter.worldX,
      fighter.groundY - 40,
      false,
      fighter.def.accentColor,
      fighter.groundY + 10
    );
    const quip = fighter.def.tagQuips[Math.floor(Math.random() * fighter.def.tagQuips.length)] ?? '';
    if (quip) this.ctx.spawnPopup(quip, fighter.worldX, fighter.groundY - 94, fighter.def.accentColor);
    this.ctx.emitBanter('hero_swap', next, next);
    return true;
  }

  private collectPickup(fighter: FighterEntity, pk: PickupEntity): void {
    const def = pk.def;
    const stageDef = this.ctx.getStageDef();
    const bounds = this.ctx.getBounds();
    const isWeaponPickup = def.kind === 'weapon';

    pk.playCollectFlash();
    fighter.setState('pickup', isWeaponPickup && fighter.isV3Hero ? 220 : 110);
    fighter.invulnMs = Math.max(fighter.invulnMs, isWeaponPickup ? 180 : 110);
    fighter.playAnim('pickup', false);
    if (def.kind === 'heal') {
      if (fighter.hp >= fighter.maxHp) {
        this.ctx.combat.awardScoreAndCheck1Up(fighter.playerIndex, 1000, fighter.worldX, fighter.groundY - 96);
        fmSynth.sfx('pickup_score');
        this.ctx.spawnPopup('+1000 BONUS!', fighter.worldX, fighter.groundY - 82, 0xffcf44);
      } else {
        fighter.hp = fighter.hp + def.value;
        fmSynth.sfx('pickup_food');
        this.ctx.spawnPopup(def.value >= 100 ? 'FULL HP!' : `+${def.value} HP`, fighter.worldX, fighter.groundY - 82, 0x3be07e);
      }
      this.spawnHealPickupAura(fighter, false);
    } else if (def.kind === 'score') {
      this.ctx.combat.awardScoreAndCheck1Up(fighter.playerIndex, def.value, fighter.worldX, fighter.groundY - 96);
      this.ctx.superMeter.add(fighter.playerIndex, 'scorePickup');
      fmSynth.sfx('pickup_score');
      this.ctx.spawnPopup(`+${def.value}`, fighter.worldX, fighter.groundY - 82, 0xffcf44);
    } else if (def.kind === 'oneup') {
      sessionStore.state.players[fighter.playerIndex].lives = Math.min(9, sessionStore.state.players[fighter.playerIndex].lives + 1);
      fmSynth.sfx('oneup_fanfare');
      this.ctx.spawnPopup('1UP!', fighter.worldX, fighter.groundY - 86, 0xffcf44);
      this.spawnHealPickupAura(fighter, true);
    } else if (def.kind === 'weapon') {
      // Safe weapon swap: drop previous weapon cleanly preserving remaining uses & bouncing inward!
      if (fighter.equippedWeapon && fighter.weaponUses > 0) {
        const dropX = Math.max(
          bounds.getMinPlayerX(),
          Math.min(bounds.getMaxPlayerX(), fighter.worldX - fighter.facing * 20)
        );
        const minY = bounds.getMinPlayerY ? bounds.getMinPlayerY() : stageDef.walkMinY;
        const maxY = bounds.getMaxPlayerY ? bounds.getMaxPlayerY() : stageDef.walkMaxY;
        const dropY = Math.max(minY, Math.min(maxY, fighter.groundY + 6));
        const bounceDir: 1 | -1 = fighter.facing === 1 ? -1 : 1;
        this.ctx.getPickups().push(new PickupEntity(this.ctx.scene, fighter.equippedWeapon, dropX, dropY, true, fighter.weaponUses, 400, bounceDir));
      }
      fighter.equipWeapon(def.type as WeaponType, pk.remainingUses, true);
      fmSynth.sfx('pickup_weapon');
      this.ctx.spawnPopup(def.label, fighter.worldX, fighter.groundY - 82, def.slashColor ?? 0x48e0f0);
      this.ctx.emitBanter('weapon_pickup', def.type, fighter.fighterId);
    }
    pk.destroy();
  }

  /** Productized P48: emerald_rise 6 pixel-snapped restorative motes. */
  private spawnHealPickupAura(fighter: FighterEntity, isOneUp: boolean): void {
    const sc = this.ctx.scene;
    const rx = Math.round(fighter.worldX);
    const ry = Math.round(fighter.groundY);
    const baseCol = isOneUp ? 0xffcf44 : 0x3be07e;
    for (let i = 0; i < 6; i++) {
      const px = rx + Math.round((i - 2.5) * 7 + (Math.random() - 0.5) * 4);
      const py = ry - 8 - Math.round(Math.random() * 14);
      const mote = sc.add
        .rectangle(px, py, 3, 3, i % 2 === 0 ? baseCol : 0xffffff, 0.95)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(fighter.groundY + 5);
      sc.tweens.add({
        targets: mote,
        y: py - 28 - Math.round(Math.random() * 16),
        alpha: 0,
        duration: 420,
        ease: 'Quad.easeOut',
        onComplete: () => mote.destroy()
      });
    }
  }

  private applyComboStepLunge(fighter: FighterEntity, step: 1 | 2 | 3): void {
    fighter.vx = fighter.facing * (step === 1 ? 65 : step === 2 ? 95 : 145);
    if (step === 3) {
      const puff = this.ctx.scene.add
        .rectangle(Math.round(fighter.worldX - fighter.facing * 8), Math.round(fighter.groundY - 1), 4, 2, 0xdbe4f5, 0.8)
        .setDepth(fighter.groundY - 0.3);
      this.ctx.scene.tweens.add({
        targets: puff,
        x: Math.round(puff.x - fighter.facing * 10),
        alpha: 0,
        duration: 150,
        onComplete: () => puff.destroy()
      });
    }
  }

  public handlePlayerControl(
    fighter: FighterEntity,
    dtSec: number,
    dtMs: number,
    polledInput?: PlayerInputState
  ): void {
    if (this.ctx.isScriptedDefeatTriggered()) return;
    const inp = polledInput ?? this.ctx.inputMgr.poll(fighter.playerIndex, sessionStore.state.twoPlayer, this.ctx.scene.time.now);
    if (fighter.state === 'victory') return;

    // 2P Co-op: downed player waiting while partner fights can press Attack to spend a continue independently!
    if (this.ctx.isPlayerDownWaiting(fighter.playerIndex)) {
      fighter.sprite.setVisible(false);
      fighter.shadow.setVisible(false);
      if (inp.justAttack) {
        this.ctx.clearPlayerDownWaiting(fighter.playerIndex);
        sessionStore.continuePlayer(fighter.playerIndex);
        this.ctx.superMeter.refill(fighter.playerIndex);
        fighter.sprite.setVisible(true);
        fighter.shadow.setVisible(true);
        fighter.swapTo(sessionStore.state.players[fighter.playerIndex].activeFighter);
        fighter.invulnMs = 1800;
        fighter.respawnBlinkMs = 1800;
        this.ctx.spawnPopup('BACK IN ACTION!', fighter.worldX, fighter.groundY - 86, 0x48e0f0);
        fmSynth.sfx('swap');
      }
      return;
    }

    if (fighter.state === 'ko') {
      fighter.stateTimerMs -= dtMs;
      if (fighter.stateTimerMs <= 0) this.ctx.handleFighterKO(fighter);
      return;
    }

    // Authentic SoR2 Quick Defensive Special combo-breaker escape out of light `hurt` hitstun
    const canSpecialEscape = this.ctx.superMeter.canSpendQuick(fighter.playerIndex);
    if (fighter.state === 'hurt' && inp.justSpecial && canSpecialEscape) {
      this.triggerDefensiveSpecial(fighter);
      return;
    }

    if (fighter.state === 'hurt' || fighter.state === 'knockdown') {
      this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
      fighter.stateTimerMs -= dtMs;
      if (fighter.stateTimerMs <= 0 && fighter.z <= 0) {
        fighter.setState('idle', 0);
        fighter.playAnim('idle', true);
      }
      return;
    }

    // Drive-By Tag Assist Strike (with clean Hero Swap fallback if Swap+Attack chord fired while Assist on cooldown!)
    if (inp.justAssist) {
      const isChord = this.ctx.inputMgr.isSwapAttackChord(fighter.playerIndex);
      if (isChord) {
        const fromSwap = this.ctx.inputMgr.wasSwapPressedInChord(fighter.playerIndex);
        this.ctx.inputMgr.consumeSwapAttackChord(fighter.playerIndex);
        const swapCd = sessionStore.getTeamModifiers().swapCooldownMs;
        let summoned = false;
        if (fighter.swapCooldownMs <= swapCd - 80) {
          summoned = this.ctx.teamAssist.trySummon(fighter, this.ctx.getEnemies());
        }
        if (!summoned && fromSwap && this.performHeroSwap(fighter)) {
          return;
        }
      } else {
        this.ctx.teamAssist.trySummon(fighter, this.ctx.getEnemies());
      }
    }

    if (inp.justSwap && this.performHeroSwap(fighter)) {
      return;
    }

    // 60ms Attack+Jump universal 4-button chord startup-cancel:
    //  - Armed   -> clean weapon_throw out of weapon_swing_1 / weapon_shoot / jump startup
    //  - Unarmed -> clean Unarmed Back-Attack out of jab1 / jump startup!
    const chordNow = this.ctx.inputMgr.isAttackJumpChord(fighter.playerIndex);
    if (chordNow) {
      if (
        fighter.equippedWeapon !== null &&
        (((fighter.state === 'weapon_swing_1' || fighter.state === 'weapon_shoot') &&
          fighter.stateElapsedMs <= 70 &&
          !fighter.hitConnectedThisState) ||
          (fighter.state === 'jump' && fighter.stateElapsedMs <= 70))
      ) {
        this.ctx.inputMgr.consumeAttackJumpChord(fighter.playerIndex);
        this.startWeaponThrowState(fighter, inp.moveX);
        return;
      }
      if (
        fighter.equippedWeapon === null &&
        ((fighter.state === 'jab1' && fighter.stateElapsedMs <= 70 && !fighter.hitConnectedThisState) ||
          (fighter.state === 'jump' && fighter.stateElapsedMs <= 70))
      ) {
        this.startBackAttack(fighter);
        return;
      }
    }

    // Active Tactical Dodge / Evade Roll countdown (with instant Just-Evade Attack/Jump counter cancel!)
    if (fighter.state === 'dodge') {
      if (fighter.dodgeEvadedThisRoll && (inp.justAttack || inp.justJump)) {
        fighter.vx = 0;
        fighter.vy = 0;
        if (inp.moveX !== 0) fighter.facing = inp.moveX > 0 ? 1 : -1;
        fighter.setState('idle', 0);
      } else {
        fighter.stateTimerMs -= dtMs;
        if (fighter.stateTimerMs <= 0) {
          fighter.vx = 0;
          fighter.vy = 0;
          fighter.setState('idle', 0);
          fighter.playAnim('idle', true);
        }
        return;
      }
    }

    // Active Metal-Slug-style hold-to-fire `weapon_shoot` recovery/auto-fire loop!
    if (fighter.state === 'weapon_shoot') {
      fighter.stateTimerMs -= dtMs;
      if (inp.justDodge && this.startDodgeRoll(fighter, inp)) return;
      if (inp.justSuper) {
        this.triggerSuperSpecial(fighter, inp.moveX);
        return;
      }
      if (inp.justSpecial) {
        if (inp.moveX !== 0) this.triggerOffensiveSpecial(fighter, inp.moveX);
        else this.triggerDefensiveSpecial(fighter);
        return;
      }
      if (inp.justJump) {
        const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
        fighter.vx = inp.moveX * fighter.def.walkSpeedX * spdMult * 0.92;
        fighter.vy = inp.moveY * fighter.def.walkSpeedY * spdMult * 0.55;
        fighter.vz = fighter.def.jumpVelocity;
        fighter.setState('jump', 0);
        fighter.playAnim('jump', false);
        fmSynth.sfx('jump');
        return;
      }
      if (inp.justThrow && fighter.equippedWeapon && fighter.weaponUses > 0) {
        this.startWeaponThrowState(fighter, inp.moveX);
        return;
      }
      if (inp.attack && fighter.equippedWeapon && fighter.weaponUses > 0 && fighter.weaponFireCooldownMs <= 0) {
        this.fireRangedGunRound(fighter, inp.moveX, false);
        return;
      }
      if (fighter.stateTimerMs <= 0) {
        if (fighter.equippedWeapon && fighter.weaponUses <= 0) {
          fmSynth.sfx('gun_empty_click');
          this.ctx.combat.spawnFx('smoke', fighter.worldX + fighter.facing * 20, fighter.groundY - 40);
          fighter.dropWeapon(false);
        }
        fighter.setState('idle', 0);
        fighter.playAnim('idle', true);
      }
      return;
    }

    if (fighter.isAttackLockedState()) {
      fighter.stateTimerMs -= dtMs;
      const p = fighter.getStateProgress();

      // Startup-cancel Quick Special into Super Special if the second button of the chord arrived slightly after
      if (
        inp.justSuper &&
        (fighter.state === 'special_def' || fighter.state === 'special_off') &&
        fighter.stateElapsedMs <= 70 &&
        !fighter.hitConnectedThisState
      ) {
        if (this.triggerSuperSpecial(fighter, inp.moveX, true)) return;
      }

      // Combo-cancel normals, weapon swings, and blitzes directly into Super Special or Quick Special
      const cancellable =
        fighter.state === 'jab1' ||
        fighter.state === 'jab2' ||
        fighter.state === 'finisher' ||
        fighter.state === 'weapon_swing_1' ||
        fighter.state === 'weapon_swing_2' ||
        fighter.state === 'weapon_swing_3' ||
        fighter.state === 'blitz' ||
        fighter.state === 'weapon_blitz';
      if (cancellable && inp.justSuper) {
        if (this.triggerSuperSpecial(fighter, inp.moveX)) return;
      }
      if (cancellable && inp.justSpecial && (p >= 0.2 || fighter.hitConnectedThisState)) {
        if (inp.moveX !== 0) this.triggerOffensiveSpecial(fighter, inp.moveX);
        else this.triggerDefensiveSpecial(fighter);
        return;
      }

      if (fighter.state === 'super_special') {
        this.updateSuperSpecialBeats(fighter, p);
        if (fighter.stateTimerMs <= 0) {
          fighter.setState('idle', 0);
          fighter.playAnim('idle', true);
        }
        return;
      }

      // Allow snappy attack/dodge cancel out of late weapon pickup flourish (>120ms)
      if (fighter.state === 'pickup' && fighter.weaponFlourishMs > 0 && fighter.stateElapsedMs >= 120) {
        if (inp.justDodge && this.startDodgeRoll(fighter, inp)) return;
        if (inp.justAttack) {
          fighter.setState('idle', 0);
          // Fall through cleanly to attack handling below!
        } else if (fighter.stateTimerMs <= 0) {
          fighter.setState('idle', 0);
          fighter.playAnim('idle', true);
          return;
        } else {
          return;
        }
      } else {
        // Responsive SoR4/TMNT Dodge cancel out of late light-jab / weapon-swing recovery (earlier at p>=0.50 on hit!)
        if (
          inp.justDodge &&
          (p >= 0.65 || (fighter.hitConnectedThisState && p >= 0.5)) &&
          (fighter.state === 'jab1' ||
            fighter.state === 'jab2' ||
            fighter.state === 'weapon_swing_1' ||
            fighter.state === 'weapon_swing_2') &&
          this.startDodgeRoll(fighter, inp)
        ) {
          return;
        }

        // Responsive combo buffer: opens early (15%) or immediately on hit connection so fast/on-impact presses never drop!
        if (
          inp.justAttack &&
          (p >= 0.15 || fighter.hitConnectedThisState) &&
          (fighter.state === 'jab1' ||
            fighter.state === 'jab2' ||
            fighter.state === 'weapon_swing_1' ||
            fighter.state === 'weapon_swing_2')
        ) {
          fighter.comboQueued = true;
        }

        if (fighter.shouldFireSpecialProjectile()) {
          const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
          const spProj = new ProjectileEntity(
            this.ctx.scene,
            'player',
            fighter.def.offProjectileKind,
            fighter.playerIndex,
            fighter.worldX + fighter.facing * 30,
            fighter.groundY,
            40,
            fighter.facing,
            Math.max(1, Math.round(fighter.def.damage.specialOff * dmgScale)),
            fighter.def.offProjectileKind === 'star_blast' ? { speed: 420 } : undefined
          );
          this.ctx.markSpecialProjectile?.(spProj);
          this.ctx.getProjectiles().push(spProj);
          this.ctx.spawnCorvidSurge(fighter, true);
        }

        if (fighter.shouldFireWeaponThrow()) {
          this.launchWeaponThrow(fighter);
        }

        if (fighter.state === 'weapon_blitz' && !fighter.weaponBlitzBurstFired && p >= 0.28) {
          fighter.weaponBlitzBurstFired = true;
          this.triggerWeaponBlitzPayload(fighter);
        }

        if (fighter.state === 'throw' && fighter.throwTarget && !fighter.throwLaunched) {
          this.updateActiveThrow(fighter, dtMs);
        }

        if (fighter.stateTimerMs <= 0 || fighter.canHitCancel()) {
          if (fighter.state === 'weapon_swing_1' && fighter.comboQueued && fighter.equippedWeapon) {
            this.startWeaponSwing(fighter, 2);
          } else if (fighter.state === 'weapon_swing_2' && fighter.comboQueued && fighter.equippedWeapon) {
            this.startWeaponSwing(fighter, 3);
          } else if (fighter.state === 'jab1' && fighter.comboQueued) {
            fighter.setState('jab2', Math.round(200 / fighter.getTempoMultiplier()));
            fighter.playAnim('jab2', false);
            this.applyComboStepLunge(fighter, 2);
            fmSynth.sfx('punch_light');
            fighter.triggerHitbox(60, 24, fighter.def.damage.jab2, false, false, {
              activeStartPct: 0.16,
              activeEndPct: 0.68
            });
          } else if (fighter.state === 'jab2' && fighter.comboQueued) {
            fighter.setState('finisher', Math.round(300 / fighter.getTempoMultiplier()));
            fighter.playAnim('finisher', false);
            this.applyComboStepLunge(fighter, 3);
            fmSynth.sfx('punch_heavy');
            fighter.triggerHitbox(68, 28, fighter.def.damage.finisher, true, true, {
              activeStartPct: 0.24,
              activeEndPct: 0.7,
              armorDamage: 2,
              canBreakBlock: true
            });
            this.ctx.spawnCorvidSurge(fighter, false);
          } else {
            fighter.setState('idle', 0);
            fighter.playAnim('idle', true);
          }
        }
        return;
      }
    }

    if (fighter.state === 'grapple' && fighter.grappleTarget) {
      const target = fighter.grappleTarget;

      // Release immediately if enemy died or was knocked out of grapple (e.g., by 2P partner hit!)
      if (target.dead || target.state !== 'grappled') {
        fighter.releaseGrapple();
        fighter.setState('idle', 0);
        fighter.playAnim('idle', true);
        return;
      }

      // Classic SoR2 2.8s grapple timeout: enemy shoves free so grunts cannot be frozen forever
      if (fighter.stateElapsedMs >= 2800) {
        const pushDir: 1 | -1 = fighter.facing === 1 ? -1 : 1;
        fighter.releaseGrapple();
        target.playGrappleBreakShove(pushDir);
        fighter.setState('hurt', 160);
        fighter.vx = pushDir * 72;
        fighter.playAnim('hurt', false);
        fmSynth.sfx('whoosh');
        this.ctx.spawnPopup('BROKE FREE!', target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffcf44);
        return;
      }

      target.worldX = fighter.worldX + fighter.facing * 38;
      target.groundY = fighter.groundY;

      if (inp.justSuper) {
        fighter.releaseGrapple();
        if (this.triggerSuperSpecial(fighter, inp.moveX)) return;
      }

      if (inp.justDodge && fighter.dodgeCooldownMs <= 0) {
        fighter.releaseGrapple();
        if (this.startDodgeRoll(fighter, inp)) return;
      }

      const holdingBack = (inp.left && fighter.facing === 1) || (inp.right && fighter.facing === -1);
      const holdingForward = (inp.right && fighter.facing === 1) || (inp.left && fighter.facing === -1);

      if (inp.justAttack) {
        const dmgScale = sessionStore.getTeamModifiers().damageMultiplier * fighter.getDamageMultiplier();
        const autoThrowOnCap = fighter.grappleKnees >= 2;
        const wantsDirThrow = holdingBack || holdingForward;

        if (wantsDirThrow || autoThrowOnCap) {
          const throwDir: 1 | -1 =
            holdingForward && !holdingBack
              ? fighter.facing
              : (fighter.facing === 1 ? -1 : 1);
          const mode: 'back' | 'forward' = holdingForward && !holdingBack ? 'forward' : 'back';
          const finisherBonus = autoThrowOnCap ? 1.15 : 1.0;
          this.startGrappleThrow(fighter, target, throwDir, mode, dmgScale * finisherBonus);
          return;
        }

        // Productized sor_three_piece 150ms knee cadence
        if (fighter.grappleKneeMs > 25) {
          return;
        }

        fighter.grappleKnees += 1;
        fighter.grappleKneeMs = 175;
        fighter.playAnim('grapple_knee', false);
        const kneeDmg = Math.max(1, Math.round(fighter.def.damage.knee * dmgScale));
        fmSynth.sfx('hit_light');
        const res = target.takeDamage(kneeDmg, fighter.facing, false, true);
        if (!res.killed) {
          target.state = 'grappled';
          target.playGrappledGutHit();
        } else {
          target.state = 'dying';
        }
        const hitX = Math.round(target.worldX - fighter.facing * 4);
        const hitY = Math.round(target.groundY - 34);
        this.ctx.combat.spawnFx('hit_light', hitX, hitY, fighter.facing === -1);
        this.spawnCrispKneeGlint(hitX, hitY);
        this.ctx.scene.cameras.main.shake(70, 0.0033);
        this.ctx.combat.showDamageNumber(kneeDmg, target.worldX, target.groundY - 54, false);
        this.ctx.superMeter.add(fighter.playerIndex, 'lightHit');
        this.ctx.registerComboHit(fighter.playerIndex);
        this.ctx.setHitstop(52);
        this.ctx.setLastHitEnemy(target);
        if (res.killed) {
          this.ctx.combat.awardScoreAndCheck1Up(fighter.playerIndex, target.def.scoreValue, fighter.worldX, fighter.groundY - 96);
          this.ctx.spawnPopup(`+${target.def.scoreValue}`, target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffe066);
          fmSynth.sfx('ko_groan');
          fighter.grappleTarget = null;
          fighter.grappleKneeMs = 0;
          fighter.setState('idle', 0);
          fighter.playAnim('idle', true);
        }
        return;
      }

      if (inp.justJump) {
        fighter.releaseGrapple();
        fighter.setState('jump', 0);
        fighter.vz = fighter.def.jumpVelocity;
        fighter.playAnim('jump', false);
        fmSynth.sfx('jump');
      }
      return;
    }

    if (fighter.state === 'jump' || fighter.state === 'jump_kick' || fighter.state === 'weapon_jump') {
      if (fighter.state === 'jump' && inp.justAttack) {
        if (fighter.equippedWeapon) {
          const wDef = ITEM_DEFS[fighter.equippedWeapon];
          const arch = wDef.gripArchetype ?? 'melee_light';
          if (arch === 'ranged_gun') {
            this.fireRangedGunRound(fighter, inp.moveX, true);
            return;
          }
          if (arch === 'thrown_pack' && wDef.rangedProfile) {
            fmSynth.sfx(wDef.rangedProfile.sfxFire);
            this.launchThrownPackProjectile(fighter, fighter.worldX + fighter.facing * 24, Math.max(38, fighter.z + 36));
            return;
          }
          const timing = getWeaponTiming(fighter.equippedWeapon);
          fighter.setState('weapon_jump', timing.jumpMs);
          fighter.playAnim('weapon_jump', false);
          fmSynth.sfx(wDef.weaponProfile?.sfxSwing ?? 'whoosh');
          fighter.triggerHitbox(
            56 + (wDef.rangeBonus ?? 24),
            26,
            Math.round(fighter.def.damage.jumpKick + wDef.value * 0.85),
            true,
            true,
            {
              isWeapon: true,
              swingStep: 2,
              activeStartPct: 0.15,
              activeEndPct: 0.75,
              armorDamage: 2,
              canBreakBlock: true
            }
          );
        } else {
          fighter.setState('jump_kick', 320);
          fighter.playAnim('jump_kick', false);
          fmSynth.sfx('whoosh');
          fighter.triggerHitbox(64, 24, fighter.def.damage.jumpKick, true, true, {
            activeStartPct: 0.12,
            activeEndPct: 0.82,
            armorDamage: 2,
            canBreakBlock: true
          });
        }
      }
      return;
    }

    // Grounded 60ms Attack+Jump chord: Weapon Throw when armed, iconic SoR2/4 Back-Attack when unarmed!
    if (chordNow) {
      if (fighter.equippedWeapon) {
        this.ctx.inputMgr.consumeAttackJumpChord(fighter.playerIndex);
        this.startWeaponThrowState(fighter, inp.moveX);
        return;
      }
      this.startBackAttack(fighter);
      return;
    }

    // Dedicated Weapon Throw / Pickup Swap (V/I/T/M/RB)
    if (inp.justThrow) {
      const nearPk = this.findNearestPickup(fighter);
      const allowPickupOnThrow =
        nearPk !== null && (fighter.equippedWeapon === null || nearPk.def.kind === 'weapon');
      if (allowPickupOnThrow && nearPk) {
        this.collectPickup(fighter, nearPk);
        return;
      }
      if (fighter.equippedWeapon) {
        this.startWeaponThrowState(fighter, inp.moveX);
        return;
      }
      if (this.tryManualGrab(fighter, 48, 18)) {
        return;
      }
      if (this.ctx.inputMgr.isGamepadRbJustDown(fighter.playerIndex) && this.performHeroSwap(fighter)) {
        return;
      }
    }

    // Grounded Tactical Dodge / Evade Roll (2x Up/Down, SHIFT/B/N/Num6, Pad RT)
    if (inp.justDodge && this.startDodgeRoll(fighter, inp)) {
      return;
    }

    if (inp.justSuper) {
      fighter.specialHoldMs = 0;
      fighter.specialChargeTriggered = true;
      this.triggerSuperSpecial(fighter, inp.moveX);
      return;
    }

    // Hold Special (220ms at full 3 pips) -> Super Power-Up Mode!
    // Tap Special (< 220ms or when < max pips) -> instant Quick Special (1 pip).
    if (!inp.special) {
      if (fighter.specialHoldMs > 0 && !fighter.specialChargeTriggered) {
        fighter.specialHoldMs = 0;
        if (inp.moveX !== 0) {
          this.triggerOffensiveSpecial(fighter, inp.moveX);
        } else {
          this.triggerDefensiveSpecial(fighter);
        }
        return;
      }
      fighter.specialHoldMs = 0;
      fighter.specialChargeTriggered = false;
    } else if (this.ctx.superMeter.canSpendSuper(fighter.playerIndex)) {
      if (!fighter.specialChargeTriggered) {
        fighter.specialHoldMs += dtMs;
        if (fighter.specialHoldMs >= 220) {
          fighter.specialHoldMs = 0;
          fighter.specialChargeTriggered = true;
          this.triggerSuperSpecial(fighter, inp.moveX);
          return;
        }
      }
    } else if (inp.justSpecial) {
      if (inp.moveX !== 0) {
        this.triggerOffensiveSpecial(fighter, inp.moveX);
      } else {
        this.triggerDefensiveSpecial(fighter);
      }
      return;
    }

    // True Running Blitz (Attack while Sprinting!) OR classic SoR2 220ms double-tap Blitz!
    if (fighter.state === 'sprint' && inp.justAttack) {
      this.startBlitzMove(fighter, fighter.facing, true);
      return;
    }
    const blitzWindowDir = this.ctx.inputMgr.hasBlitzWindow(fighter.playerIndex, this.ctx.scene.time.now);
    const blitzTapDir: 1 | -1 | 0 = inp.justBlitzRight ? 1 : inp.justBlitzLeft ? -1 : 0;
    const activeBlitzDir: 1 | -1 | 0 =
      blitzTapDir !== 0 && inp.attack
        ? blitzTapDir
        : blitzWindowDir !== 0 && inp.justAttack
          ? blitzWindowDir
          : 0;
    if (activeBlitzDir !== 0) {
      this.startBlitzMove(fighter, activeBlitzDir, false);
      return;
    }

    if (inp.justJump) {
      const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
      const fromSprint = fighter.state === 'sprint';
      this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
      fighter.vx = fromSprint
        ? fighter.facing * fighter.def.walkSpeedX * 1.32 * spdMult
        : inp.moveX * fighter.def.walkSpeedX * spdMult * 0.92;
      fighter.vy = inp.moveY * fighter.def.walkSpeedY * spdMult * 0.55;
      fighter.vz = fighter.def.jumpVelocity;
      fighter.setState('jump', 0);
      fighter.playAnim('jump', false);
      fmSynth.sfx('jump');
      return;
    }

    const equippedArch = fighter.equippedWeapon ? (ITEM_DEFS[fighter.equippedWeapon].gripArchetype ?? 'melee_light') : null;
    const autoFireHold =
      inp.attack &&
      !inp.justAttack &&
      fighter.equippedWeapon !== null &&
      ((equippedArch === 'ranged_gun' && fighter.weaponFireCooldownMs <= 0) || equippedArch === 'thrown_pack');

    if (inp.justAttack || autoFireHold) {
      if (inp.justAttack) {
        const enemies = this.ctx.getEnemies();
        const nearPickup = this.findNearestPickup(fighter);
        const frontThreat = this.hasFrontMeleeThreat(fighter);
        const shouldGrabPickup =
          nearPickup !== null &&
          !frontThreat &&
          !(nearPickup.def.kind === 'heal' && fighter.hp >= fighter.maxHp && enemies.some((e) => !e.dead && e.state !== 'dying')) &&
          !(nearPickup.def.kind === 'weapon' && fighter.equippedWeapon !== null && enemies.some((e) => !e.dead && e.state !== 'dying' && Math.abs(e.worldX - fighter.worldX) < 110));

        if (shouldGrabPickup && nearPickup) {
          this.collectPickup(fighter, nearPickup);
          return;
        }
      }

      if (fighter.equippedWeapon) {
        if (equippedArch === 'ranged_gun') {
          this.fireRangedGunRound(fighter, inp.moveX, false);
          return;
        }
        if (equippedArch === 'thrown_pack') {
          this.startWeaponThrowState(fighter, inp.moveX);
          return;
        }
        this.startWeaponSwing(fighter, 1);
        return;
      }

      fighter.setState('jab1', Math.round(185 / fighter.getTempoMultiplier()));
      fighter.playAnim('jab1', false);
      this.applyComboStepLunge(fighter, 1);
      fmSynth.sfx('punch_light');
      fighter.triggerHitbox(56, 22, fighter.def.damage.jab1, false, false, {
        activeStartPct: 0.14,
        activeEndPct: 0.66
      });
      return;
    }

    // True Sprint Run (Double-tap Left/Right & HOLD -> 1.42x speed, smooth lane steering, zero auto-grapple snag!)
    if (inp.sprinting && inp.sprintDir) {
      fighter.facing = inp.sprintDir;
      const spdMult = sessionStore.getTeamModifiers().speedMultiplier * fighter.getTempoMultiplier();
      fighter.worldX += inp.sprintDir * fighter.def.walkSpeedX * 1.42 * spdMult * dtSec;
      fighter.groundY += inp.moveY * fighter.def.walkSpeedY * 0.85 * spdMult * dtSec;
      if (fighter.state !== 'sprint') {
        fighter.setState('sprint', 0);
      }
      fighter.playAnim('sprint', true);
      return;
    }

    if (inp.moveX !== 0 || inp.moveY !== 0) {
      if (inp.moveX !== 0) fighter.facing = inp.moveX > 0 ? 1 : -1;
      const len = Math.hypot(inp.moveX, inp.moveY);
      const spdMult = sessionStore.getTeamModifiers().speedMultiplier * fighter.getTempoMultiplier();
      fighter.worldX += (inp.moveX / len) * fighter.def.walkSpeedX * spdMult * dtSec;
      fighter.groundY += (inp.moveY / len) * fighter.def.walkSpeedY * spdMult * dtSec;
      fighter.state = 'walk';
      fighter.playAnim('walk', true);

      // Authentic SoR2 spacing with productized snappy_auto grab range (disabled while wielding a weapon)
      if (!fighter.equippedWeapon) {
        const enemies = this.ctx.getEnemies();
        let grabbable: EnemyEntity | null = null;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (
            !e.dead &&
            e.def.canBeGrappled &&
            (e.state === 'idle' || e.state === 'walk') &&
            Math.abs(e.worldX - fighter.worldX) <= 34 &&
            Math.abs(e.groundY - fighter.groundY) <= 18
          ) {
            grabbable = e;
            break;
          }
        }
        if (grabbable) {
          this.startGrapple(fighter, grabbable);
        }
      }
    } else {
      fighter.state = 'idle';
      fighter.playAnim('idle', true);
    }
  }

  private tryManualGrab(fighter: FighterEntity, rangeX: number, rangeY: number): boolean {
    const enemies = this.ctx.getEnemies();
    let best: EnemyEntity | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.dead && e.def.canBeGrappled && (e.state === 'idle' || e.state === 'walk' || e.state === 'hurt')) {
        const dx = Math.abs(e.worldX - fighter.worldX);
        const dy = Math.abs(e.groundY - fighter.groundY);
        if (dx <= rangeX && dy <= rangeY) {
          const dist = dx + dy * 1.4;
          if (dist < bestDist) {
            bestDist = dist;
            best = e;
          }
        }
      }
    }
    if (best) {
      fighter.grabLungeMs = 120;
      this.startGrapple(fighter, best);
      return true;
    }
    return false;
  }

  private startGrapple(fighter: FighterEntity, target: EnemyEntity): void {
    fighter.grappleTarget = target;
    fighter.grappleKnees = 0;
    fighter.grappleKneeMs = 0;
    fighter.facing = target.worldX >= fighter.worldX ? 1 : -1;
    fighter.setState('grapple', 0);
    fighter.playAnim('grapple', true);
    target.startGrappled(fighter.facing);
    target.worldX = fighter.worldX + fighter.facing * 38;
    target.groundY = fighter.groundY;
    fmSynth.sfx('grapple_grab');
  }

  private startGrappleThrow(
    fighter: FighterEntity,
    target: EnemyEntity,
    throwDir: 1 | -1,
    mode: 'back' | 'forward',
    dmgScale: number
  ): void {
    const throwDmg = Math.max(1, Math.round(fighter.def.damage.throwDmg * dmgScale));
    const origFacing = fighter.facing;

    fighter.grappleTarget = null;
    fighter.grappleKnees = 0;
    fighter.grappleKneeMs = 0;

    // Productized overhead_back_suplex: 145ms hoist arc directly into raised hero hands (z=12..34)
    fighter.throwTarget = target;
    fighter.throwDir = throwDir;
    fighter.throwOrigFacing = origFacing;
    fighter.throwMode = mode;
    fighter.throwDamage = throwDmg;
    fighter.throwLaunched = false;
    fighter.throwLiftMs = 145;
    fighter.setState('throw', 380);
    fighter.playAnim('throw', false);
    fmSynth.sfx('whoosh');
    target.setThrowHoistPose(fighter.worldX + origFacing * 32, fighter.groundY, 12, origFacing === 1 ? -1 : 1);
  }

  private updateActiveThrow(fighter: FighterEntity, dtMs: number): void {
    const target = fighter.throwTarget;
    if (!target || target.dead || target.state !== 'grappled') {
      fighter.throwTarget = null;
      fighter.throwLaunched = false;
      return;
    }
    fighter.throwLiftMs = Math.max(0, fighter.throwLiftMs - dtMs);
    const t = 1 - fighter.throwLiftMs / 145;
    let hx: number;
    let hz: number;
    let startZ: number;
    let speedX: number;
    let vz: number;
    if (fighter.throwMode === 'back') {
      const easeT = t * t * (3 - 2 * t);
      hx = Math.round(fighter.worldX + fighter.throwOrigFacing * (34 - 52 * easeT));
      hz = Math.round(10 + Math.sin(t * Math.PI * 0.72) * 38);
      if (t >= 0.72) {
        fighter.facing = fighter.throwDir;
      }
      startZ = 34;
      speedX = 315;
      vz = 230;
    } else {
      hx = Math.round(fighter.worldX + fighter.throwOrigFacing * (34 - 14 * Math.sin(t * Math.PI) + 8 * t));
      hz = Math.round(8 + Math.sin(t * Math.PI * 0.65) * 20);
      fighter.facing = fighter.throwOrigFacing;
      startZ = 24;
      speedX = 345;
      vz = 190;
    }
    target.setThrowHoistPose(hx, fighter.groundY, hz, fighter.throwOrigFacing === 1 ? -1 : 1);

    if (fighter.throwLiftMs <= 0) {
      fighter.throwLaunched = true;
      fighter.throwTarget = null;
      fighter.facing = fighter.throwMode === 'back' ? fighter.throwDir : fighter.throwOrigFacing;
      this.executeThrowLaunch(fighter, target, fighter.throwDir, fighter.throwMode, fighter.throwDamage, startZ, speedX, vz);
    }
  }

  private executeThrowLaunch(
    fighter: FighterEntity,
    target: EnemyEntity,
    throwDir: 1 | -1,
    mode: 'back' | 'forward',
    throwDmg: number,
    startZ: number,
    speedX = 315,
    vz = 230
  ): void {
    fmSynth.sfx('punch_heavy');
    target.launchThrown(throwDir, fighter.playerIndex, throwDmg, { mode, startZ, speedX, vz });
    this.ctx.combat.spawnFx('hit_heavy', fighter.worldX + throwDir * 22, fighter.groundY - 40, throwDir === -1);
    this.ctx.scene.cameras.main.shake(110, 0.0062);
    this.ctx.combat.showDamageNumber(throwDmg, target.worldX, target.groundY - 56, true);
    this.ctx.superMeter.add(fighter.playerIndex, 'heavyHit');
    this.ctx.registerComboHit(fighter.playerIndex);
    this.ctx.setLastHitEnemy(target);
    if (target.hp <= 0) {
      this.ctx.combat.awardScoreAndCheck1Up(fighter.playerIndex, target.def.scoreValue, fighter.worldX, fighter.groundY - 96);
      this.ctx.spawnPopup(`+${target.def.scoreValue}`, target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffe066);
      fmSynth.sfx('ko_groan');
    }
  }

  private spawnCrispKneeGlint(x: number, y: number): void {
    const hBar = this.ctx.scene.add.rectangle(x, y, 16, 2, 0xffcf44, 0.95).setDepth(y + 40);
    const vBar = this.ctx.scene.add.rectangle(x, y, 2, 16, 0x05060e, 0.92).setDepth(y + 39);
    const cBar = this.ctx.scene.add.rectangle(x, y, 6, 6, 0xffffff, 0.95).setDepth(y + 41);
    this.ctx.scene.tweens.add({
      targets: [hBar, vBar, cBar],
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0,
      duration: 110,
      onComplete: () => {
        hBar.destroy();
        vBar.destroy();
        cBar.destroy();
      }
    });
  }
}
