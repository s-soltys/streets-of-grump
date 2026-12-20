import type Phaser from 'phaser';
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
import { featureFlags } from './FeatureFlags';
import type { InputManager } from './InputManager';
import { sessionStore } from './SessionStore';
import type { SuperMeterSystem } from './SuperMeterSystem';
import type { TeamAssistSystem } from './TeamAssistSystem';

/**
 * Modular Brawler Player State Machine & Moveset Controller (v2.0).
 *
 * Extracted from StageScene.ts to keep player movement, combos, weapon swings/throws,
 * grapples, Tactical Dodge/Evade Roll, True Sprint + Running Blitz, Unarmed Back-Attack,
 * Tag Assist calls, and classic/Star-Meter Specials cleanly decoupled and maintainable.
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
  isScriptedDefeatTriggered: () => boolean;
  isPlayerDownWaiting: (playerIndex: 0 | 1) => boolean;
  clearPlayerDownWaiting: (playerIndex: 0 | 1) => void;
  setLastHitEnemy: (enemy: EnemyEntity) => void;
  setHitstop: (ms: number) => void;
  registerComboHit: (playerIndex: 0 | 1, grantSuperMeter?: boolean) => void;
  handleFighterKO: (fighter: FighterEntity) => void;
  spawnPopup: (text: string, x: number, y: number, color: number) => void;
  spawnCorvidSurge: (fighter: FighterEntity, fromSpecial?: boolean) => void;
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

  private tryPaySpecialCost(fighter: FighterEntity, classicHpCost: number): 'super' | 'classic' | false {
    if (this.ctx.superMeter.isModeEnabled()) {
      if (!this.ctx.superMeter.spend(fighter.playerIndex)) {
        fmSynth.sfx('menu_move');
        if (featureFlags.isEnabled('combatReadabilityHints')) {
          this.ctx.spawnPopup('NEED STAR!', fighter.worldX, fighter.groundY - 84, 0x48e0f0);
        }
        return false;
      }
      return 'super';
    }

    // Classic SoR2 mode: prevent 1-HP zero-cost invincible special spam!
    if (fighter.hp <= 1) {
      fmSynth.sfx('menu_move');
      return false;
    }
    const spMult = sessionStore.getTeamModifiers().specialHpCostMultiplier;
    const cost = Math.max(1, Math.round(classicHpCost * spMult));
    fighter.hp = Math.max(1, fighter.hp - cost);
    return 'classic';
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
    const timing = getWeaponTiming(fighter.equippedWeapon);
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.z = 0;
    fighter.vz = 0;
    fighter.vx = 0;
    fighter.vy = 0;
    fighter.setState('weapon_throw', timing.throwMs);
    fighter.playAnim('weapon_throw', false);
    fmSynth.sfx('weapon_throw');
  }

  private launchWeaponThrow(fighter: FighterEntity): void {
    const wType = fighter.equippedWeapon;
    if (!wType) return;
    const wDef = ITEM_DEFS[wType];
    const profile = wDef.weaponProfile;
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
    const throwDmg = Math.max(1, Math.round((24 + wDef.value * (profile?.throwMult ?? 1.4)) * dmgScale));

    // Find best enemy in facing cone for weaponThrowAssist (+/-22px Z-lane homing)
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

  private startBlitzMove(fighter: FighterEntity, dir: 1 | -1, fromSprint: boolean): void {
    this.ctx.inputMgr.consumeBlitzWindow(fighter.playerIndex);
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.facing = dir;
    const baseSpeed = fromSprint ? 278 : 252;
    fighter.vx = dir * baseSpeed * sessionStore.getTeamModifiers().speedMultiplier;
    fighter.vy = 0;

    if (fighter.equippedWeapon) {
      const wDef = ITEM_DEFS[fighter.equippedWeapon];
      const timing = getWeaponTiming(fighter.equippedWeapon);
      fighter.setState('weapon_blitz', timing.blitzMs);
      fighter.playAnim('weapon_blitz', false);
      fmSynth.sfx('weapon_cleave');
      fighter.triggerHitbox(
        62 + (wDef.rangeBonus ?? 24),
        28,
        Math.round(fighter.def.damage.blitz + wDef.value),
        true,
        true,
        {
          isWeapon: true,
          swingStep: 3,
          activeStartPct: 0.18,
          activeEndPct: 0.72,
          armorDamage: 2,
          canBreakBlock: true
        }
      );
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

    if (sessionStore.getTeamModifiers().corvidAura && !featureFlags.isEnabled('piPerformanceMode')) {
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
      if (dx <= 36 && dy <= 24) {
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
    const paid = this.tryPaySpecialCost(fighter, 8);
    if (!paid) return false;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    // 300ms invuln on a 360ms move keeps full active protection while preventing infinite back-to-back invuln spam
    fighter.invulnMs = 300;
    fighter.setState('special_def', 360);
    fighter.playAnim('special_def', false);
    fmSynth.sfx(paid === 'super' ? 'super_burst' : 'special');
    // Symmetric 360-deg centered radial escape hitbox hits flanking enemies front AND behind!
    fighter.triggerHitbox(148, 40, fighter.def.damage.specialDef, true, true, {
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
    return true;
  }

  private triggerOffensiveSpecial(fighter: FighterEntity, moveX: number): boolean {
    const paid = this.tryPaySpecialCost(fighter, 10);
    if (!paid) return false;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.facing = moveX > 0 ? 1 : -1;
    fighter.setState('special_off', 420);
    fighter.playAnim('special_off', false);
    fmSynth.sfx(paid === 'super' ? 'super_burst' : 'special');
    this.ctx.combat.spawnFx(
      fighter.fighterId === 'danny' ? 'star_burst' : fighter.fighterId === 'arin' ? 'rage_ring' : 'smoke',
      fighter.worldX + fighter.facing * 20,
      fighter.groundY - 38,
      fighter.facing === -1
    );
    return true;
  }

  private performHeroSwap(fighter: FighterEntity): boolean {
    if (fighter.swapCooldownMs > 0 || fighter.state === 'throw') return false;
    const next = this.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
    if (!next) return false;
    this.ctx.inputMgr.consumeSprint(fighter.playerIndex);
    fighter.swapTo(next);
    fmSynth.sfx('swap');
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
    fighter.setState('pickup', 110);
    fighter.invulnMs = Math.max(fighter.invulnMs, 110); // Brief classic SoR2 grab-protection i-frames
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
    } else if (def.kind === 'score') {
      this.ctx.combat.awardScoreAndCheck1Up(fighter.playerIndex, def.value, fighter.worldX, fighter.groundY - 96);
      this.ctx.superMeter.add(fighter.playerIndex, 'scorePickup');
      fmSynth.sfx('pickup_score');
      this.ctx.spawnPopup(`+${def.value}`, fighter.worldX, fighter.groundY - 82, 0xffcf44);
    } else if (def.kind === 'oneup') {
      sessionStore.state.players[fighter.playerIndex].lives = Math.min(9, sessionStore.state.players[fighter.playerIndex].lives + 1);
      fmSynth.sfx('oneup_fanfare');
      this.ctx.spawnPopup('1UP!', fighter.worldX, fighter.groundY - 86, 0xffcf44);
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
      fighter.equipWeapon(def.type as WeaponType, pk.remainingUses);
      fmSynth.sfx('pickup_weapon');
      this.ctx.spawnPopup(def.label, fighter.worldX, fighter.groundY - 82, def.slashColor ?? 0x48e0f0);
      this.ctx.emitBanter('weapon_pickup', def.type, fighter.fighterId);
    }
    pk.destroy();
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

    // 2P Co-op: downed player waiting while partner fights can press Start/Attack to spend a continue independently!
    if (this.ctx.isPlayerDownWaiting(fighter.playerIndex)) {
      fighter.sprite.setVisible(false);
      fighter.shadow.setVisible(false);
      if (inp.justStart || inp.justAttack) {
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

    // Authentic SoR2 Defensive Special combo-breaker escape out of light `hurt` hitstun (works while holding directions!)
    const canSpecialEscape = this.ctx.superMeter.isModeEnabled()
      ? this.ctx.superMeter.canSpend(fighter.playerIndex)
      : fighter.hp > 1;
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

    // Drive-By Tag Assist Strike (non-blocking: active hero keeps full control!)
    if (inp.justAssist) {
      const isChord = this.ctx.inputMgr.isSwapAttackChord(fighter.playerIndex);
      if (isChord) {
        this.ctx.inputMgr.consumeSwapAttackChord(fighter.playerIndex);
        // Prevent 1-3 frame Swap-then-Attack stagger from firing BOTH Hero Swap AND Tag Assist!
        const swapCd = sessionStore.getTeamModifiers().swapCooldownMs;
        if (fighter.swapCooldownMs <= swapCd - 80) {
          this.ctx.teamAssist.trySummon(fighter, this.ctx.getEnemies());
        }
      } else {
        this.ctx.teamAssist.trySummon(fighter, this.ctx.getEnemies());
      }
    }

    if (inp.justSwap && this.performHeroSwap(fighter)) {
      return;
    }

    // 60ms Attack+Jump universal 4-button chord startup-cancel:
    //  - Armed   -> clean weapon_throw out of weapon_swing_1 / jump startup
    //  - Unarmed -> clean Unarmed Back-Attack out of jab1 / jump startup!
    const chordNow = this.ctx.inputMgr.isAttackJumpChord(fighter.playerIndex);
    if (chordNow) {
      if (
        fighter.equippedWeapon !== null &&
        ((fighter.state === 'weapon_swing_1' && fighter.stateElapsedMs <= 70 && !fighter.hitConnectedThisState) ||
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

    if (fighter.isAttackLockedState()) {
      fighter.stateTimerMs -= dtMs;
      const p = fighter.getStateProgress();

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
          Math.max(1, Math.round(fighter.def.damage.specialOff * dmgScale))
        );
        this.ctx.markSpecialProjectile?.(spProj);
        this.ctx.getProjectiles().push(spProj);
        this.ctx.spawnCorvidSurge(fighter, true);
      }

      if (fighter.shouldFireWeaponThrow()) {
        this.launchWeaponThrow(fighter);
      }

      if (fighter.stateTimerMs <= 0 || fighter.canHitCancel()) {
        if (fighter.state === 'weapon_swing_1' && fighter.comboQueued && fighter.equippedWeapon) {
          this.startWeaponSwing(fighter, 2);
        } else if (fighter.state === 'weapon_swing_2' && fighter.comboQueued && fighter.equippedWeapon) {
          this.startWeaponSwing(fighter, 3);
        } else if (fighter.state === 'jab1' && fighter.comboQueued) {
          fighter.setState('jab2', 200);
          fighter.playAnim('jab2', false);
          fmSynth.sfx('punch_light');
          fighter.triggerHitbox(60, 24, fighter.def.damage.jab2, false, false, {
            activeStartPct: 0.16,
            activeEndPct: 0.68
          });
        } else if (fighter.state === 'jab2' && fighter.comboQueued) {
          fighter.setState('finisher', 300);
          fighter.playAnim('finisher', false);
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

    if (fighter.state === 'grapple' && fighter.grappleTarget) {
      const target = fighter.grappleTarget;
      // Release immediately if enemy died or was knocked out of grapple (e.g., by 2P partner hit!)
      if (target.dead || target.state !== 'grappled') {
        fighter.releaseGrapple();
        fighter.setState('idle', 0);
        fighter.playAnim('idle', true);
        return;
      }
      // Classic SoR2 2.8s grapple timeout: enemy shoves free so grunts can't be frozen forever
      if (fighter.stateElapsedMs >= 2800) {
        const pushDir: 1 | -1 = fighter.facing === 1 ? -1 : 1;
        fighter.releaseGrapple();
        fighter.setState('hurt', 160);
        fighter.vx = pushDir * 72;
        fighter.playAnim('hurt', false);
        fmSynth.sfx('whoosh');
        if (featureFlags.isEnabled('combatReadabilityHints')) {
          this.ctx.spawnPopup('BROKE FREE!', target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffcf44);
        }
        return;
      }

      target.worldX = fighter.worldX + fighter.facing * 26;
      target.groundY = fighter.groundY;
      if (inp.justDodge && fighter.dodgeCooldownMs <= 0) {
        fighter.releaseGrapple();
        if (this.startDodgeRoll(fighter, inp)) return;
      }
      if (inp.justAttack) {
        const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
        if ((inp.left && fighter.facing === 1) || (inp.right && fighter.facing === -1) || fighter.grappleKnees >= 2) {
          const throwDir: 1 | -1 = inp.left ? -1 : inp.right ? 1 : (fighter.facing === 1 ? -1 : 1);
          const throwDmg = Math.max(1, Math.round(fighter.def.damage.throwDmg * dmgScale));
          fighter.facing = throwDir;
          fighter.grappleTarget = null;
          fighter.grappleKnees = 0;
          fighter.setState('throw', 320);
          fighter.playAnim('throw', false);
          fmSynth.sfx('punch_heavy');
          target.launchThrown(throwDir, fighter.playerIndex, throwDmg);
          this.ctx.combat.spawnFx('hit_heavy', fighter.worldX + throwDir * 22, fighter.groundY - 40, throwDir === -1);
          this.ctx.combat.showDamageNumber(throwDmg, target.worldX, target.groundY - 56, true);
          this.ctx.superMeter.add(fighter.playerIndex, 'heavyHit');
          this.ctx.registerComboHit(fighter.playerIndex);
          this.ctx.setLastHitEnemy(target);
          if (target.hp <= 0) {
            this.ctx.combat.awardScoreAndCheck1Up(fighter.playerIndex, target.def.scoreValue, fighter.worldX, fighter.groundY - 96);
            this.ctx.spawnPopup(`+${target.def.scoreValue}`, target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffe066);
            fmSynth.sfx('ko_groan');
          }
          return;
        }
        fighter.grappleKnees += 1;
        const kneeDmg = Math.max(1, Math.round(fighter.def.damage.knee * dmgScale));
        fmSynth.sfx('hit_light');
        const res = target.takeDamage(kneeDmg, fighter.facing, false, true);
        target.state = res.killed ? 'dying' : 'grappled';
        this.ctx.combat.spawnFx('hit_light', target.worldX, target.groundY - 34, fighter.facing === -1);
        this.ctx.combat.showDamageNumber(kneeDmg, target.worldX, target.groundY - 54, false);
        this.ctx.superMeter.add(fighter.playerIndex, 'lightHit');
        this.ctx.registerComboHit(fighter.playerIndex);
        this.ctx.setHitstop(44);
        this.ctx.setLastHitEnemy(target);
        if (res.killed) {
          this.ctx.combat.awardScoreAndCheck1Up(fighter.playerIndex, target.def.scoreValue, fighter.worldX, fighter.groundY - 96);
          this.ctx.spawnPopup(`+${target.def.scoreValue}`, target.worldX, target.groundY - target.sizeProfile.popupOffsetY, 0xffe066);
          fmSynth.sfx('ko_groan');
          fighter.grappleTarget = null;
          fighter.setState('idle', 0);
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
      // When already holding a weapon, dedicated Throw only swaps with nearby weapons (never hijacked by food/score!)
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
      // Gamepad RB seamlessly falls back to Swap Hero when unarmed & not standing on a pickup
      if (this.ctx.inputMgr.isGamepadRbJustDown(fighter.playerIndex) && this.performHeroSwap(fighter)) {
        return;
      }
    }

    // Grounded Tactical Dodge / Evade Roll (2x Up/Down, SHIFT/B/N/Num6, Pad RT)
    if (inp.justDodge && this.startDodgeRoll(fighter, inp)) {
      return;
    }

    if (inp.justSpecial) {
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

      if (fighter.equippedWeapon) {
        this.startWeaponSwing(fighter, 1);
        return;
      }

      fighter.setState('jab1', 185);
      fighter.playAnim('jab1', false);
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
      const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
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
      const spdMult = sessionStore.getTeamModifiers().speedMultiplier;
      fighter.worldX += (inp.moveX / len) * fighter.def.walkSpeedX * spdMult * dtSec;
      fighter.groundY += (inp.moveY / len) * fighter.def.walkSpeedY * spdMult * dtSec;
      fighter.state = 'walk';
      fighter.playAnim('walk', true);

      // Authentic SoR2 spacing: disable walk-into auto-grapple while wielding a weapon!
      if (!fighter.equippedWeapon) {
        const enemies = this.ctx.getEnemies();
        let grabbable: EnemyEntity | null = null;
        for (let i = 0; i < enemies.length; i++) {
          const e = enemies[i];
          if (
            !e.dead &&
            e.def.canBeGrappled &&
            (e.state === 'idle' || e.state === 'walk') &&
            Math.abs(e.worldX - fighter.worldX) <= 26 &&
            Math.abs(e.groundY - fighter.groundY) <= 15
          ) {
            grabbable = e;
            break;
          }
        }
        if (grabbable) {
          fighter.grappleTarget = grabbable;
          fighter.grappleKnees = 0;
          fighter.facing = grabbable.worldX >= fighter.worldX ? 1 : -1;
          fighter.setState('grapple', 0);
          grabbable.startGrappled();
          fmSynth.sfx('grapple_grab');
        }
      }
    } else {
      fighter.state = 'idle';
      fighter.playAnim('idle', true);
    }
  }
}
