import Phaser from 'phaser';
import { STAGE_DEPTHS } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { resolveEntitySize } from '../data/entitySizes';
import { ITEM_DEFS } from '../data/items';
import { HELD_WEAPONS_SHEET, HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { WEAPON_SOCKETS, type FistSocket } from '../data/weaponSockets';
import { featureFlags } from '../systems/FeatureFlags';
import { sessionStore } from '../systems/SessionStore';
import type {
  EntitySizeProfile,
  FighterDef,
  FighterId,
  FighterState,
  HudWeaponSnapshot,
  WeaponType
} from '../types/game';
import type { EnemyEntity } from './Enemy';

export type { FighterState };

export interface AttackHitbox {
  id: number;
  x: number;
  groundY: number;
  z: number;
  reachX: number;
  depthY: number;
  damage: number;
  knockdown: boolean;
  heavy: boolean;
  facing: 1 | -1;
  isWeapon?: boolean;
  swingStep?: 1 | 2 | 3;
  armorDamage?: number;
  activeStartPct?: number;
  activeEndPct?: number;
  canBreakBlock?: boolean;
}

export interface HitboxOptions {
  isWeapon?: boolean;
  swingStep?: 1 | 2 | 3;
  armorDamage?: number;
  activeStartPct?: number;
  activeEndPct?: number;
  canBreakBlock?: boolean;
  centered?: boolean;
}

interface ExtendedHeroSockets {
  idle: FistSocket;
  walk: FistSocket;
  jab: FistSocket;
  cross: FistSocket;
  walkFrames?: readonly FistSocket[];
  weaponWindup?: FistSocket;
  weaponCleave?: FistSocket;
  blitz?: FistSocket;
  jump?: FistSocket;
}

interface ScaledHeroSockets {
  idle: FistSocket;
  walk: FistSocket;
  jab: FistSocket;
  cross: FistSocket;
  walkFrames?: readonly FistSocket[];
  weaponWindup: FistSocket;
  weaponCleave: FistSocket;
  blitz: FistSocket;
  jump: FistSocket;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeOutExpo(t: number): number {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - t, 4);
}

const GRAVITY_Z = 1035; // 1.5x of legacy 690 (exact 0.71s jump arc at 480x360)

export class FighterEntity {
  public readonly scene: Phaser.Scene;
  public readonly playerIndex: 0 | 1;
  public def: FighterDef;
  public fighterId: FighterId;
  public sizeProfile: EntitySizeProfile;

  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  private shadowBaseScaleX = 1;
  private shadowBaseScaleY = 1;
  private readonly usesSoftShadow: boolean;
  private readonly locatorRing: Phaser.GameObjects.Ellipse;
  public weaponSprite: Phaser.GameObjects.Sprite | null = null;
  private readonly corvidRing: Phaser.GameObjects.Ellipse;
  private readonly corvidFeathers: Phaser.GameObjects.Sprite[] = [];
  private featherTrailAccum = 0;

  public worldX: number;
  public groundY: number;
  public z = 0;
  public vz = 0;
  public vx = 0;
  public vy = 0;
  public facing: 1 | -1 = 1;

  public state: FighterState = 'idle';
  public stateTimerMs = 0;
  public stateDurationMs = 0;
  public stateElapsedMs = 0;
  public comboQueued = false;
  public hitConnectedThisState = false;
  public swingDurabilityUsed = false;
  public invulnMs = 0;
  public hitFlashMs = 0;
  public swapCooldownMs = 0;
  public corvidSurgeCooldownMs = 0;
  public attackHitId = 0;
  public activeHitbox: AttackHitbox | null = null;
  public hitTargets = new Set<object>();

  public grappleTarget: EnemyEntity | null = null;
  public grappleKnees = 0;

  public equippedWeapon: WeaponType | null = null;
  public weaponUses = 0;
  public onDropWeapon?: (type: WeaponType, x: number, groundY: number, remainingUses?: number, bounceDir?: 1 | -1) => void;
  public onGroundImpact?: (x: number, groundY: number, heavy: boolean) => void;

  public respawnBlinkMs = 0;
  private knockedDownFlat = false;
  private knockdownBounces = 0;
  private specialProjectileFired = false;
  private weaponThrowFired = false;
  private slashTrailSpawned = false;
  private weaponEchoCount = 0;
  private dustAccumMs = 0;

  private prevWorldX: number;
  private prevGroundY: number;
  private recentLightHits = 0;
  private lastLightHitAt = -9999;
  private cachedSocketsId: FighterId | null = null;
  private cachedSockets: ScaledHeroSockets | null = null;

  constructor(scene: Phaser.Scene, playerIndex: 0 | 1, fighterId: FighterId, x: number, groundY: number) {
    this.scene = scene;
    this.playerIndex = playerIndex;
    this.fighterId = fighterId;
    this.def = FIGHTER_MAP[fighterId];
    this.sizeProfile = resolveEntitySize(this.def);
    this.worldX = x;
    this.groundY = groundY;
    this.prevWorldX = x;
    this.prevGroundY = groundY;

    this.usesSoftShadow = scene.textures.exists('shadow-soft');
    if (this.usesSoftShadow) {
      this.shadow = scene.add.image(Math.round(x), Math.round(groundY + 2), 'shadow-soft');
      this.shadowBaseScaleX = (this.sizeProfile.shadowWidth + 6) / 64;
      this.shadowBaseScaleY = (this.sizeProfile.shadowHeight + 4) / 24;
      this.shadow.setScale(this.shadowBaseScaleX, this.shadowBaseScaleY);
    } else {
      this.shadow = scene.add.ellipse(
        Math.round(x),
        Math.round(groundY + 2),
        this.sizeProfile.shadowWidth,
        this.sizeProfile.shadowHeight,
        0x05050a,
        0.56
      );
    }
    this.shadow.setDepth(groundY - 1);

    // Crisp understated 1px P1/P2 ground locator ring (enhances Ninja Brian & 2P Co-op legibility)
    const locatorColor = playerIndex === 0 ? 0xf5b942 : 0x48e0f0;
    this.locatorRing = scene.add.ellipse(
      Math.round(x),
      Math.round(groundY + 2),
      this.sizeProfile.shadowWidth + 8,
      this.sizeProfile.shadowHeight + 3,
      locatorColor,
      0.06
    );
    this.locatorRing.setStrokeStyle(1, locatorColor, 0.42);
    this.locatorRing.setDepth(groundY - 0.9);

    this.corvidRing = scene.add.ellipse(Math.round(x), Math.round(groundY + 2), 52, 14, 0x7e22ce, 0.24);
    this.corvidRing.setStrokeStyle(1, 0xfacc15, 0.8);
    this.corvidRing.setDepth(groundY - 0.8);
    this.corvidRing.setVisible(false);

    for (let i = 0; i < 3; i++) {
      const f = scene.add.sprite(Math.round(x), Math.round(groundY - 38), 'corvid-fx', i === 2 ? 1 : 0);
      f.setScale(0.8);
      f.setVisible(false);
      this.corvidFeathers.push(f);
    }

    this.sprite = scene.add.sprite(Math.round(x), Math.round(groundY), this.def.textureKey, HERO_FRAMES.idle[0]);
    this.sprite.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
    if (this.sizeProfile.displayScale !== 1) this.sprite.setScale(this.sizeProfile.displayScale);
    this.sprite.setDepth(groundY);
    this.playAnim('idle', true);
  }

  public get hp(): number {
    return sessionStore.getMember(this.playerIndex, this.fighterId).hp;
  }

  public set hp(value: number) {
    const member = sessionStore.getMember(this.playerIndex, this.fighterId);
    member.hp = Math.max(0, Math.min(member.maxHp, Math.round(value)));
    if (member.hp <= 0) member.ko = true;
  }

  public get maxHp(): number {
    return sessionStore.getMember(this.playerIndex, this.fighterId).maxHp;
  }

  public playAnim(suffix: string, ignoreIfPlaying = true): void {
    const key = `${this.def.textureKey}:${suffix}`;
    if (this.scene.anims.exists(key)) {
      this.sprite.play(key, ignoreIfPlaying);
    }
  }

  public setState(next: FighterState, durationMs: number): void {
    this.state = next;
    this.stateTimerMs = durationMs;
    this.stateDurationMs = durationMs;
    this.stateElapsedMs = 0;
    this.activeHitbox = null;
    this.hitTargets.clear();
    this.comboQueued = false;
    this.hitConnectedThisState = false;
    this.swingDurabilityUsed = false;
    this.specialProjectileFired = false;
    this.weaponThrowFired = false;
    this.slashTrailSpawned = false;
    this.weaponEchoCount = 0;
    this.knockdownBounces = 0;
    if (next !== 'walk' && this.sprite?.anims) {
      this.sprite.anims.timeScale = 1;
    }
    if (next !== 'grapple' && next !== 'throw' && this.grappleTarget) {
      this.releaseGrapple();
    }
  }

  public getStateProgress(): number {
    if (this.stateDurationMs <= 0) return 1;
    return Phaser.Math.Clamp(this.stateElapsedMs / this.stateDurationMs, 0, 1);
  }

  public isWeaponAttackState(): boolean {
    return (
      this.state === 'weapon_swing' ||
      this.state === 'weapon_swing_1' ||
      this.state === 'weapon_swing_2' ||
      this.state === 'weapon_swing_3' ||
      this.state === 'weapon_blitz' ||
      this.state === 'weapon_jump' ||
      this.state === 'weapon_throw'
    );
  }

  public isAttackLockedState(): boolean {
    return (
      this.state === 'jab1' ||
      this.state === 'jab2' ||
      this.state === 'finisher' ||
      this.state === 'blitz' ||
      this.state === 'special_def' ||
      this.state === 'special_off' ||
      this.state === 'throw' ||
      this.state === 'pickup' ||
      this.state === 'weapon_swing' ||
      this.state === 'weapon_swing_1' ||
      this.state === 'weapon_swing_2' ||
      this.state === 'weapon_swing_3' ||
      this.state === 'weapon_blitz' ||
      this.state === 'weapon_throw'
    );
  }

  /** True when the current attack hitbox is within its active strike frame window. */
  public isHitboxActiveNow(): boolean {
    const hb = this.activeHitbox;
    if (!hb) return false;
    if (this.stateDurationMs <= 0) return true;
    const p = this.getStateProgress();
    const start = hb.activeStartPct ?? 0;
    const end = hb.activeEndPct ?? 1;
    return p >= start && p <= end;
  }

  /** Allows crisp SoR2/4 early hit-cancel into the next combo hit once the previous strike connected. */
  public canHitCancel(): boolean {
    if (!this.comboQueued || !this.hitConnectedThisState) return false;
    if (
      this.state !== 'jab1' &&
      this.state !== 'jab2' &&
      this.state !== 'weapon_swing_1' &&
      this.state !== 'weapon_swing_2'
    ) {
      return false;
    }
    return this.stateTimerMs <= 45;
  }

  public releaseGrapple(): void {
    if (this.grappleTarget) {
      this.grappleTarget.releaseFromGrapple();
      this.grappleTarget = null;
    }
    this.grappleKnees = 0;
  }

  public swapTo(nextId: FighterId): void {
    this.releaseGrapple();
    this.fighterId = nextId;
    this.def = FIGHTER_MAP[nextId];
    this.sizeProfile = resolveEntitySize(this.def);
    this.cachedSocketsId = null;
    this.cachedSockets = null;
    const pState = sessionStore.state.players[this.playerIndex];
    pState.activeFighter = nextId;

    this.sprite.setTexture(this.def.textureKey, HERO_FRAMES.idle[0]);
    this.sprite.setScale(this.sizeProfile.displayScale);
    if (this.usesSoftShadow) {
      this.shadowBaseScaleX = (this.sizeProfile.shadowWidth + 6) / 64;
      this.shadowBaseScaleY = (this.sizeProfile.shadowHeight + 4) / 24;
    } else if (this.shadow instanceof Phaser.GameObjects.Ellipse) {
      this.shadow.setSize(this.sizeProfile.shadowWidth, this.sizeProfile.shadowHeight);
    }
    this.locatorRing.setSize(this.sizeProfile.shadowWidth + 8, this.sizeProfile.shadowHeight + 3);

    this.invulnMs = Math.max(this.invulnMs, 580);
    this.swapCooldownMs = sessionStore.getTeamModifiers().swapCooldownMs;
    this.z = 0;
    this.vz = 0;
    this.vx = 0;
    this.vy = 0;
    this.setState('special_def', 260);
    this.playAnim('special_def', false);
    this.triggerHitbox(112, 34, this.def.damage.tagBurst, true, true, {
      activeStartPct: 0.05,
      activeEndPct: 0.78,
      armorDamage: 2,
      canBreakBlock: true,
      centered: true
    });
  }

  public equipWeapon(type: WeaponType, usesOverride?: number): void {
    const def = ITEM_DEFS[type];
    const maxDur = def.durability ?? 6;
    this.equippedWeapon = type;
    this.weaponUses = usesOverride !== undefined ? Math.max(1, Math.min(maxDur, usesOverride)) : maxDur;
    const heldIdx = def.heldFrame ?? 0;
    if (!this.weaponSprite) {
      this.weaponSprite = this.scene.add.sprite(this.worldX, this.groundY - 40, 'held-weapons', heldIdx);
      this.weaponSprite.setOrigin(
        HELD_WEAPONS_SHEET.gripX / HELD_WEAPONS_SHEET.frameWidth,
        HELD_WEAPONS_SHEET.gripY / HELD_WEAPONS_SHEET.frameHeight
      );
    } else {
      this.weaponSprite.setFrame(heldIdx);
      this.weaponSprite.clearTint();
      this.weaponSprite.setVisible(true);
    }
  }

  public dropWeapon(scatter = false): void {
    if (scatter && this.equippedWeapon && this.weaponUses > 0 && this.onDropWeapon) {
      const bounceDir: 1 | -1 = this.facing === 1 ? -1 : 1;
      this.onDropWeapon(this.equippedWeapon, this.worldX - this.facing * 18, this.groundY + 6, this.weaponUses, bounceDir);
    }
    this.equippedWeapon = null;
    this.weaponUses = 0;
    if (this.weaponSprite) {
      this.weaponSprite.clearTint();
      this.weaponSprite.setVisible(false);
    }
  }

  public getWeaponHudSnapshot(): HudWeaponSnapshot | null {
    if (!this.equippedWeapon || this.weaponUses <= 0) return null;
    const def = ITEM_DEFS[this.equippedWeapon];
    return {
      type: this.equippedWeapon,
      label: def.label,
      itemFrame: def.frame,
      uses: this.weaponUses,
      maxUses: def.durability ?? 6,
      slashColor: def.slashColor ?? 0x48e0f0
    };
  }

  /** Expressive portrait mood for 3-frame animated HUD portraits (0: neutral, 1: active, 2: shout/hurt). */
  public getPortraitMood(): 0 | 1 | 2 {
    if (
      this.state === 'finisher' ||
      this.state === 'weapon_swing_3' ||
      this.state === 'blitz' ||
      this.state === 'weapon_blitz' ||
      this.state === 'special_def' ||
      this.state === 'special_off' ||
      this.state === 'hurt' ||
      this.state === 'knockdown'
    ) {
      return 2;
    }
    if (
      this.state === 'jab1' ||
      this.state === 'jab2' ||
      this.state === 'weapon_swing' ||
      this.state === 'weapon_swing_1' ||
      this.state === 'weapon_swing_2' ||
      this.state === 'weapon_jump' ||
      this.state === 'weapon_throw' ||
      this.state === 'jump_kick' ||
      this.state === 'victory'
    ) {
      return 1;
    }
    return 0;
  }

  public triggerHitbox(
    reachX: number,
    depthY: number,
    damage: number,
    knockdown: boolean,
    heavy: boolean,
    opts?: HitboxOptions
  ): void {
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
    this.attackHitId += 1;
    this.hitTargets.clear();
    this.activeHitbox = {
      id: this.attackHitId,
      x: opts?.centered ? this.worldX : this.worldX + this.facing * (reachX * 0.52),
      groundY: this.groundY,
      z: this.z + 40,
      reachX,
      depthY,
      damage: Math.max(1, Math.round(damage * dmgScale)),
      knockdown,
      heavy,
      facing: this.facing,
      isWeapon: opts?.isWeapon,
      swingStep: opts?.swingStep,
      armorDamage: opts?.armorDamage ?? (knockdown || heavy ? 2 : 1),
      activeStartPct: opts?.activeStartPct ?? (this.stateDurationMs > 0 ? 0.14 : 0),
      activeEndPct: opts?.activeEndPct ?? (this.stateDurationMs > 0 ? 0.72 : 1),
      canBreakBlock: opts?.canBreakBlock
    };
  }

  public takeDamage(dmg: number, dirFrom: 1 | -1, knockdown: boolean): boolean {
    if (this.invulnMs > 0 || this.state === 'ko' || this.state === 'knockdown' || this.state === 'victory') {
      return false;
    }
    if (this.state === 'special_def') return false;

    this.releaseGrapple();
    this.hp -= dmg;
    // Recoverable gray-health bench regen: accrue 45% of damage taken (capped at 30% maxHp, never > missing HP)
    const member = sessionStore.getMember(this.playerIndex, this.fighterId);
    if (!member.ko && member.hp > 0) {
      const missing = Math.max(0, member.maxHp - member.hp);
      const maxPool = Math.min(missing, Math.round(member.maxHp * 0.3));
      member.pendingRegen = Math.min(maxPool, member.pendingRegen + Math.round(dmg * 0.45));
    } else {
      member.pendingRegen = 0;
    }

    // Crisp 2-stage hit flash: 45ms white FILL -> 55ms warm tint
    this.hitFlashMs = 100;
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);

    // Authentic SoR2 3-hit anti-stunlock mercy: 3rd rapid light hit forces knockback escape with wake-up i-frames
    let forceKnockdown = knockdown;
    if (!knockdown && this.hp > 0) {
      const now = this.scene.time.now;
      if (now - this.lastLightHitAt <= 900) {
        this.recentLightHits += 1;
      } else {
        this.recentLightHits = 1;
      }
      this.lastLightHitAt = now;
      if (this.recentLightHits >= 3) {
        forceKnockdown = true;
        this.recentLightHits = 0;
      }
    } else {
      this.recentLightHits = 0;
    }

    if ((forceKnockdown || this.hp <= 0) && this.equippedWeapon) {
      this.dropWeapon(true);
    }

    if (this.hp <= 0) {
      this.setState('ko', 1100);
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 142;
      this.vz = 262;
      this.z = Math.max(this.z, 3);
      this.knockedDownFlat = false;
      this.playAnim('knockdown', false);
      return true;
    }

    if (forceKnockdown) {
      this.setState('knockdown', 860);
      this.facing = dirFrom === 1 ? -1 : 1;
      this.vx = dirFrom * 132;
      this.vz = 232;
      this.z = Math.max(this.z, 3);
      this.knockedDownFlat = false;
      this.invulnMs = 1150; // ~290ms clean wake-up window after standing up
      this.playAnim('knockdown', false);
    } else {
      this.setState('hurt', 220);
      this.vx = dirFrom * 64;
      this.playAnim('hurt', false);
    }
    return true;
  }

  public shouldFireSpecialProjectile(): boolean {
    if (this.state === 'special_off' && !this.specialProjectileFired && this.stateTimerMs < 240) {
      this.specialProjectileFired = true;
      return true;
    }
    return false;
  }

  public shouldFireWeaponThrow(): boolean {
    if (this.state === 'weapon_throw' && !this.weaponThrowFired && this.getStateProgress() >= 0.3) {
      this.weaponThrowFired = true;
      return true;
    }
    return false;
  }

  private getScaledSockets(): ScaledHeroSockets {
    if (this.cachedSockets && this.cachedSocketsId === this.fighterId) {
      return this.cachedSockets;
    }
    const raw = WEAPON_SOCKETS[this.fighterId] as ExtendedHeroSockets;
    // Automatically scale 1.5x if weaponSockets.ts is still on legacy 80x80 coords (idle.y < 42)
    const s = raw.idle.y < 42 ? 1.5 : 1.0;
    const sc = (p: FistSocket): FistSocket => ({ x: p.x * s, y: p.y * s });
    const idle = sc(raw.idle);
    const walk = sc(raw.walk);
    const jab = sc(raw.jab);
    const cross = sc(raw.cross);
    const weaponWindup = raw.weaponWindup ? sc(raw.weaponWindup) : { x: idle.x - 10, y: idle.y + 8 };
    const weaponCleave = raw.weaponCleave ? sc(raw.weaponCleave) : { x: cross.x + 8, y: cross.y - 2 };
    const blitz = raw.blitz ? sc(raw.blitz) : { x: cross.x + 10, y: cross.y - 4 };
    const jump = raw.jump ? sc(raw.jump) : { x: idle.x + 6, y: idle.y + 6 };
    const result: ScaledHeroSockets = {
      idle,
      walk,
      jab,
      cross,
      walkFrames: raw.walkFrames,
      weaponWindup,
      weaponCleave,
      blitz,
      jump
    };
    this.cachedSocketsId = this.fighterId;
    this.cachedSockets = result;
    return result;
  }

  private spawnSlashArc(
    originX: number,
    originY: number,
    mode: 'forehand' | 'backhand' | 'cleave' | 'blitz' | 'jump',
    slashColor: number
  ): void {
    const modernTrails = featureFlags.isEnabled('hitSparksAndTrails') && !featureFlags.isEnabled('piPerformanceMode');
    const gfx = this.scene.add.graphics();
    gfx.setDepth(this.groundY + 7);

    const wDef = this.equippedWeapon ? ITEM_DEFS[this.equippedWeapon] : null;
    const style = wDef?.weaponProfile?.slashStyle ?? 'blunt_arc';
    const rangeScale = 1 + ((wDef?.rangeBonus ?? 28) - 24) / 72;
    const styleSizeScale =
      style === 'greatsword_cleave'
        ? 1.2
        : style === 'heavy_arc' || style === 'blade_cleave'
          ? 1.08
          : style === 'blade_flick' || style === 'blunt_snap'
            ? 0.86
            : 1.0;
    const styleWidthMult =
      style === 'greatsword_cleave'
        ? 1.32
        : style === 'heavy_arc'
          ? 1.18
          : style === 'blade_flick'
            ? 0.68
            : style === 'neon_streak'
              ? 0.85
              : 1.0;

    const rx = Math.round((mode === 'cleave' ? 54 : mode === 'blitz' ? 58 : 44) * rangeScale * styleSizeScale);
    const ry = Math.round((mode === 'cleave' ? 44 : mode === 'blitz' ? 18 : 30) * rangeScale * styleSizeScale);
    const cx = Math.round(originX + this.facing * (mode === 'blitz' ? 22 : 14));
    const cy = Math.round(originY - (mode === 'cleave' ? 8 : 2));

    if (!modernTrails) {
      // Crisp classic 16-bit / Pi-safe single-stroke arcade streak
      gfx.lineStyle(style === 'greatsword_cleave' ? 4 : 3, slashColor, 0.9);
      if (mode === 'blitz') {
        gfx.lineBetween(cx - this.facing * 26, cy, cx + this.facing * rx, cy);
      } else {
        const startA = this.facing === 1 ? -1.15 : Math.PI + 1.15;
        const endA = this.facing === 1 ? 0.95 : Math.PI - 0.95;
        gfx.beginPath();
        gfx.arc(cx, cy, rx * 0.85, startA, endA, this.facing === -1);
        gfx.strokePath();
      }
      this.scene.tweens.add({
        targets: gfx,
        alpha: 0,
        duration: 100,
        onComplete: () => gfx.destroy()
      });
      return;
    }

    // Modern-retro tapered multi-layer crescent ribbon tailored by WeaponCombatProfile.slashStyle
    const steps = 10;
    const drawCrescent = (startDeg: number, endDeg: number, radiusX: number, radiusY: number, baseWidth: number) => {
      const maxWidth = baseWidth * styleWidthMult;
      const outerPts: { x: number; y: number }[] = [];
      const innerPts: { x: number; y: number }[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const deg = lerp(startDeg, endDeg, t);
        const rad = Phaser.Math.DegToRad(deg);
        const taper = Math.sin(t * Math.PI);
        const w = Math.max(1.5, maxWidth * Math.pow(taper, 0.7));
        const px = Math.cos(rad) * radiusX * this.facing;
        const py = Math.sin(rad) * radiusY;
        const ix = Math.cos(rad) * Math.max(6, radiusX - w) * this.facing;
        const iy = Math.sin(rad) * Math.max(4, radiusY - w * 0.72);
        outerPts.push({ x: cx + px, y: cy + py });
        innerPts.push({ x: cx + ix, y: cy + iy });
      }
      gfx.fillStyle(slashColor, style === 'neon_streak' ? 0.86 : 0.78);
      gfx.beginPath();
      gfx.moveTo(outerPts[0].x, outerPts[0].y);
      for (let i = 1; i <= steps; i++) gfx.lineTo(outerPts[i].x, outerPts[i].y);
      for (let i = steps; i >= 0; i--) gfx.lineTo(innerPts[i].x, innerPts[i].y);
      gfx.closePath();
      gfx.fillPath();

      // Razor white-hot leading edge (double-band neon edge for Strobe Baton & Buster Blade)
      gfx.lineStyle(style === 'greatsword_cleave' ? 3 : 2, 0xffffff, 0.94);
      gfx.beginPath();
      gfx.moveTo(outerPts[1].x, outerPts[1].y);
      for (let i = 2; i < steps; i++) gfx.lineTo(outerPts[i].x, outerPts[i].y);
      gfx.strokePath();

      if (style === 'neon_streak' || style === 'blade_cleave' || style === 'greatsword_cleave') {
        gfx.lineStyle(1, 0xffffff, 0.6);
        gfx.beginPath();
        gfx.moveTo(innerPts[1].x, innerPts[1].y);
        for (let i = 2; i < steps; i++) gfx.lineTo(innerPts[i].x, innerPts[i].y);
        gfx.strokePath();
      }
    };

    if (mode === 'forehand') {
      drawCrescent(-85, 65, rx, ry, 14);
    } else if (mode === 'backhand') {
      drawCrescent(78, -72, rx, ry * 0.92, 13);
    } else if (mode === 'cleave') {
      drawCrescent(-125, 88, rx, ry, 20);
    } else if (mode === 'jump') {
      drawCrescent(-100, 75, rx * 0.95, ry * 1.15, 16);
    } else {
      // Weapon Blitz horizontal thrust smear
      const halfH = Math.round(8 * styleWidthMult);
      gfx.fillStyle(slashColor, 0.78);
      gfx.fillTriangle(
        cx - this.facing * 26, cy - halfH,
        cx - this.facing * 26, cy + halfH,
        cx + this.facing * (rx + 12), cy
      );
      gfx.lineStyle(2, 0xffffff, 0.94);
      gfx.lineBetween(cx - this.facing * 20, cy, cx + this.facing * (rx + 10), cy);
    }

    this.scene.tweens.add({
      targets: gfx,
      alpha: 0,
      x: this.facing * (mode === 'blitz' ? 14 : 6),
      duration: mode === 'cleave' ? 180 : 140,
      ease: 'Quad.easeOut',
      onComplete: () => gfx.destroy()
    });
  }

  private spawnWeaponEcho(wx: number, wy: number, angleDeg: number, slashColor: number): void {
    if (!this.weaponSprite || !this.equippedWeapon) return;
    if (!featureFlags.isEnabled('hitSparksAndTrails') || featureFlags.isEnabled('piPerformanceMode')) return;
    const echo = this.scene.add.sprite(wx, wy, 'held-weapons', this.weaponSprite.frame.name);
    echo.setOrigin(this.weaponSprite.originX, this.weaponSprite.originY);
    echo.setFlipX(this.weaponSprite.flipX);
    echo.setAngle(this.facing * angleDeg);
    echo.setTint(slashColor);
    echo.setAlpha(0.42);
    echo.setDepth(this.groundY + 0.2);
    this.scene.tweens.add({
      targets: echo,
      alpha: 0,
      duration: 120,
      onComplete: () => echo.destroy()
    });
  }

  private spawnFootDust(): void {
    if (!featureFlags.isEnabled('hitSparksAndTrails') || featureFlags.isEnabled('piPerformanceMode')) return;
    const puff = this.scene.add.ellipse(
      Math.round(this.worldX - this.facing * 10),
      Math.round(this.groundY - 2),
      12,
      5,
      0xdbe4f5,
      0.42
    );
    puff.setDepth(this.groundY - 0.4);
    this.scene.tweens.add({
      targets: puff,
      x: puff.x - this.facing * 12,
      y: puff.y - 4,
      scaleX: 1.5,
      scaleY: 1.4,
      alpha: 0,
      duration: 210,
      onComplete: () => puff.destroy()
    });
  }

  public updateVisuals(dtSec: number, dtMs: number, walkMinY: number, walkMaxY: number, minX: number, maxX: number): void {
    // Bench teammate regen
    const pState = sessionStore.state.players[this.playerIndex];
    for (let i = 0; i < pState.team.length; i++) {
      const member = pState.team[i];
      if (member.id !== this.fighterId && !member.ko && member.hp < member.maxHp && member.pendingRegen > 0) {
        const step = Math.min(1.8 * dtSec, member.pendingRegen, member.maxHp - member.hp);
        member.hp += step;
        member.pendingRegen -= step;
      }
    }

    if (this.invulnMs > 0) this.invulnMs -= dtMs;
    if (this.swapCooldownMs > 0) this.swapCooldownMs -= dtMs;
    if (this.respawnBlinkMs > 0) this.respawnBlinkMs -= dtMs;
    if (this.corvidSurgeCooldownMs > 0) this.corvidSurgeCooldownMs = Math.max(0, this.corvidSurgeCooldownMs - dtMs);

    // Always accumulate stateElapsedMs so untimed states (jump, grapple) can measure exact elapsed ms
    this.stateElapsedMs =
      this.stateDurationMs > 0 ? Math.min(this.stateDurationMs, this.stateElapsedMs + dtMs) : this.stateElapsedMs + dtMs;

    if (this.hitFlashMs > 0) {
      this.hitFlashMs -= dtMs;
      if (this.hitFlashMs <= 0) {
        this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      } else if (this.hitFlashMs <= 55) {
        this.sprite.setTint(0xffb48a);
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    if (this.state === 'blitz' || this.state === 'weapon_blitz') {
      this.worldX += this.vx * dtSec;
      this.dustAccumMs += dtMs;
      if (this.dustAccumMs >= 85) {
        this.dustAccumMs = 0;
        this.spawnFootDust();
      }
    } else if (this.state === 'hurt' || this.state === 'knockdown' || this.state === 'ko') {
      this.worldX += this.vx * dtSec;
      this.vx *= Math.pow(0.08, dtSec);
    } else if (this.state === 'jump' || this.state === 'jump_kick' || this.state === 'weapon_jump') {
      this.worldX += this.vx * dtSec;
      this.groundY += this.vy * dtSec;
    }

    // Keep moving hitbox anchored cleanly to fighter during blitz/air strikes
    if (this.activeHitbox && (this.state === 'blitz' || this.state === 'weapon_blitz' || this.state === 'jump_kick' || this.state === 'weapon_jump')) {
      this.activeHitbox.x = this.worldX + this.facing * (this.activeHitbox.reachX * 0.52);
      this.activeHitbox.groundY = this.groundY;
      this.activeHitbox.z = this.z + 40;
    }

    if (this.z > 0 || this.vz > 0) {
      this.z += this.vz * dtSec;
      this.vz -= GRAVITY_Z * dtSec;
      if (this.z <= 0) {
        this.z = 0;
        if (this.state === 'jump' || this.state === 'jump_kick' || this.state === 'weapon_jump') {
          this.vz = 0;
          this.vx = 0;
          this.vy = 0;
          this.onGroundImpact?.(this.worldX, this.groundY, false);
          this.setState('idle', 0);
          this.playAnim('idle', true);
        } else if ((this.state === 'knockdown' || this.state === 'ko') && !this.knockedDownFlat) {
          if (this.knockdownBounces === 0) {
            this.knockdownBounces = 1;
            this.vz = 112;
            this.vx *= 0.45;
            this.sprite.setFrame(HERO_FRAMES.knockdown[0]);
            this.onGroundImpact?.(this.worldX, this.groundY, true);
          } else {
            this.vz = 0;
            this.knockedDownFlat = true;
            this.sprite.setFrame(HERO_FRAMES.knockdown[0]);
            this.vx = 0;
            this.onGroundImpact?.(this.worldX, this.groundY, false);
          }
        } else {
          this.vz = 0;
        }
      }
    }

    this.worldX = Math.max(minX, Math.min(maxX, this.worldX));
    this.groundY = Math.max(walkMinY, Math.min(walkMaxY, this.groundY));

    // ---- VELOCITY-COUPLED WALK STRIDE LOCK (Zero Foot Skating!) ----
    if (this.sprite?.anims) {
      if (this.state === 'walk' && dtSec > 0.0001) {
        const dx = this.worldX - this.prevWorldX;
        const dy = this.groundY - this.prevGroundY;
        const effSpeed = Math.hypot(dx, dy * 1.35) / dtSec;
        const stridePx = this.def.strideCyclePx ?? this.sizeProfile.strideCyclePx;
        const walkFrames = HERO_FRAMES.walk.length;
        const baseFps = this.sprite.anims.currentAnim?.frameRate || 15;
        const targetFps = (effSpeed / Math.max(1, stridePx)) * walkFrames;
        this.sprite.anims.timeScale = Phaser.Math.Clamp(targetFps / baseFps, 0.55, 1.45);
      } else {
        this.sprite.anims.timeScale = 1;
      }
    }
    this.prevWorldX = this.worldX;
    this.prevGroundY = this.groundY;

    const rx = Math.round(this.worldX);
    const ry = Math.round(this.groundY);
    this.shadow.setPosition(rx, ry + 2);
    const shadowScale = Math.max(0.45, 1 - this.z / 165);
    this.shadow.setScale(this.shadowBaseScaleX * shadowScale, this.shadowBaseScaleY * shadowScale);
    this.shadow.setDepth(this.groundY - 1);

    this.locatorRing.setVisible(this.state !== 'ko');
    if (this.state !== 'ko') {
      this.locatorRing.setPosition(rx, ry + 2);
      this.locatorRing.setScale(shadowScale, shadowScale);
      this.locatorRing.setDepth(this.groundY - 0.9);
    }

    // Crisp integer forward lunge scaled for 480x360
    const p = this.getStateProgress();
    let lungeX = 0;
    if (this.state === 'jab1' || this.state === 'jab2') {
      lungeX = this.facing * 4;
    } else if (this.state === 'finisher') {
      lungeX = this.facing * 7;
    } else if (this.state === 'weapon_swing_1' || this.state === 'weapon_swing') {
      lungeX = Math.round(this.facing * (p < 0.24 ? -3 : 5 * easeOutExpo((p - 0.24) / 0.76)));
    } else if (this.state === 'weapon_swing_2') {
      lungeX = Math.round(this.facing * (p < 0.24 ? -2 : 7 * easeOutExpo((p - 0.24) / 0.76)));
    } else if (this.state === 'weapon_swing_3') {
      lungeX = Math.round(this.facing * (p < 0.32 ? -5 : 10 * easeOutQuart((p - 0.32) / 0.68)));
    }

    this.sprite.setPosition(rx + lungeX, Math.round(this.groundY - this.z));
    this.sprite.setFlipX(this.facing === -1);
    this.sprite.setDepth(this.groundY);

    if (this.invulnMs > 0 && this.state !== 'special_def' && this.state !== 'hurt') {
      this.sprite.setAlpha(Math.floor(this.invulnMs / 55) % 2 === 0 ? 0.55 : 1);
    } else if (this.respawnBlinkMs > 0) {
      this.sprite.setAlpha(Math.floor(this.respawnBlinkMs / 50) % 2 === 0 ? 0.45 : 1);
    } else {
      this.sprite.setAlpha(1);
    }

    // ---- SMOOTH INTERPOLATED FIST-SOCKET WEAPON CURVES + SLASH TRAILS ----
    const hideWeapon =
      !this.weaponSprite ||
      !this.equippedWeapon ||
      this.state === 'knockdown' ||
      this.state === 'ko' ||
      this.state === 'throw' ||
      this.state === 'special_def' ||
      this.state === 'special_off' ||
      (this.state === 'weapon_throw' && this.weaponThrowFired);

    if (!hideWeapon && this.weaponSprite && this.equippedWeapon) {
      const sockets = this.getScaledSockets();
      const wDef = ITEM_DEFS[this.equippedWeapon];
      const slashColor = wDef.slashColor ?? 0x48e0f0;
      let sockX = sockets.idle.x;
      let sockY = sockets.idle.y;
      let angleDeg = -26 + Math.sin(this.scene.time.now * 0.004) * 2.5;

      if (this.state === 'walk') {
        const frameNum = Number(this.sprite.frame?.name ?? 0);
        const walkIdx = Number.isFinite(frameNum) ? ((frameNum % 8) + 8) % 8 : 0;
        const wf = sockets.walkFrames?.[walkIdx];
        if (wf) {
          sockX = wf.x;
          sockY = wf.y;
        } else {
          const sway = Math.sin((walkIdx / 8) * Math.PI * 2);
          sockX = sockets.walk.x + sway * 3;
          sockY = sockets.walk.y + Math.abs(sway) * 2;
        }
        // Subtle pendulum dip on passing frames W2/W6 for natural arm carry rhythm
        angleDeg = walkIdx === 2 || walkIdx === 6 ? -14 : -24 + Math.sin((walkIdx / 8) * Math.PI * 2) * 5;
      } else if (this.state === 'weapon_swing_1' || this.state === 'weapon_swing') {
        if (p < 0.24) {
          const t = easeInCubic(p / 0.24);
          sockX = lerp(sockets.idle.x, sockets.weaponWindup.x, t);
          sockY = lerp(sockets.idle.y, sockets.weaponWindup.y, t);
          angleDeg = lerp(-26, -82, t);
        } else if (p < 0.58) {
          const t = easeOutExpo((p - 0.24) / 0.34);
          sockX = lerp(sockets.weaponWindup.x, sockets.weaponCleave.x, t);
          sockY = lerp(sockets.weaponWindup.y, sockets.weaponCleave.y, t);
          angleDeg = lerp(-82, 78, t);
          if (!this.slashTrailSpawned) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx + lungeX, Math.round(this.groundY - this.z - sockY), 'forehand', slashColor);
          }
        } else {
          const t = (p - 0.58) / 0.42;
          sockX = lerp(sockets.weaponCleave.x, sockets.cross.x, t);
          sockY = lerp(sockets.weaponCleave.y, sockets.cross.y, t);
          angleDeg = lerp(78, 58, t);
        }
      } else if (this.state === 'weapon_swing_2') {
        // Forward-sweeping rising backhand cut (extends forward through active frames instead of pulling behind torso)
        if (p < 0.24) {
          const t = easeInCubic(p / 0.24);
          sockX = lerp(sockets.cross.x, sockets.cross.x - 6, t);
          sockY = lerp(sockets.cross.y, sockets.weaponCleave.y - 6, t);
          angleDeg = lerp(58, 86, t);
        } else if (p < 0.6) {
          const t = easeOutExpo((p - 0.24) / 0.36);
          sockX = lerp(sockets.cross.x - 6, sockets.weaponCleave.x + 2, t);
          sockY = lerp(sockets.weaponCleave.y - 6, sockets.jab.y + 8, t);
          angleDeg = lerp(86, -66, t);
          if (!this.slashTrailSpawned) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx + lungeX, Math.round(this.groundY - this.z - sockY), 'backhand', slashColor);
          }
        } else {
          const t = (p - 0.6) / 0.4;
          sockX = lerp(sockets.weaponCleave.x + 2, sockets.weaponWindup.x + 6, t);
          sockY = lerp(sockets.jab.y + 8, sockets.weaponWindup.y + 2, t);
          angleDeg = lerp(-66, -74, t);
        }
      } else if (this.state === 'weapon_swing_3') {
        if (p < 0.32) {
          const t = easeInCubic(p / 0.32);
          sockX = lerp(sockets.weaponWindup.x, sockets.weaponWindup.x - 4, t);
          sockY = lerp(sockets.weaponWindup.y, sockets.weaponWindup.y + 14, t);
          angleDeg = lerp(-64, -130, t);
        } else if (p < 0.66) {
          const t = easeOutQuart((p - 0.32) / 0.34);
          sockX = lerp(sockets.weaponWindup.x - 4, sockets.weaponCleave.x + 6, t);
          sockY = lerp(sockets.weaponWindup.y + 14, sockets.weaponCleave.y - 8, t);
          angleDeg = lerp(-130, 102, t);
          if (!this.slashTrailSpawned) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx + lungeX, Math.round(this.groundY - this.z - sockets.idle.y), 'cleave', slashColor);
          }
        } else {
          const t = (p - 0.66) / 0.34;
          sockX = lerp(sockets.weaponCleave.x + 6, sockets.cross.x, t);
          sockY = lerp(sockets.weaponCleave.y - 8, sockets.cross.y - 4, t);
          angleDeg = lerp(102, 88, t);
        }
      } else if (this.state === 'weapon_blitz' || this.state === 'blitz') {
        sockX = sockets.blitz.x;
        sockY = sockets.blitz.y;
        // Held weapons sit at ~-46deg diagonal; +46deg aligns tip strictly horizontally forward!
        angleDeg = 46;
        if (this.state === 'weapon_blitz' && !this.slashTrailSpawned && p >= 0.16) {
          this.slashTrailSpawned = true;
          this.spawnSlashArc(rx, Math.round(this.groundY - this.z - sockY), 'blitz', slashColor);
        }
      } else if (this.state === 'weapon_jump') {
        const t = easeOutQuart(Math.min(1, p * 1.45));
        sockX = lerp(sockets.weaponWindup.x, sockets.weaponCleave.x, t);
        sockY = lerp(sockets.jump.y + 8, sockets.jump.y - 10, t);
        angleDeg = lerp(-95, 80, t);
        if (!this.slashTrailSpawned && p >= 0.14) {
          this.slashTrailSpawned = true;
          this.spawnSlashArc(rx, Math.round(this.groundY - this.z - sockY), 'jump', slashColor);
        }
      } else if (this.state === 'weapon_throw') {
        const t = easeInCubic(Math.min(1, p / 0.3));
        sockX = lerp(sockets.idle.x, sockets.weaponWindup.x - 6, t);
        sockY = lerp(sockets.idle.y, sockets.weaponWindup.y + 8, t);
        angleDeg = lerp(-26, -115, t);
      } else if (this.state === 'jab1' || this.state === 'jab2') {
        sockX = sockets.jab.x;
        sockY = sockets.jab.y;
        angleDeg = 42;
      } else if (this.state === 'jump' || this.state === 'jump_kick') {
        sockX = sockets.jump.x;
        sockY = sockets.jump.y;
        angleDeg = -48;
      }

      const wx = Math.round(rx + lungeX + this.facing * sockX);
      const wy = Math.round(this.groundY - this.z - sockY);
      const gripRight = HELD_WEAPONS_SHEET.gripX / HELD_WEAPONS_SHEET.frameWidth;
      const gripY = HELD_WEAPONS_SHEET.gripY / HELD_WEAPONS_SHEET.frameHeight;

      this.weaponSprite.setVisible(true);
      this.weaponSprite.setOrigin(this.facing === 1 ? gripRight : 1 - gripRight, gripY);
      this.weaponSprite.setFlipX(this.facing === -1);
      this.weaponSprite.setPosition(wx, wy);
      this.weaponSprite.setAngle(this.facing * angleDeg);
      this.weaponSprite.setDepth(this.groundY + 0.5);

      // Subtle warm low-durability glint on final remaining weapon use!
      if (this.weaponUses === 1) {
        if (Math.floor(this.scene.time.now / 160) % 2 === 0) {
          this.weaponSprite.setTint(0xffb84d);
        } else {
          this.weaponSprite.clearTint();
        }
      } else {
        this.weaponSprite.clearTint();
      }

      // Fading weapon echoes during mid-swing whip window
      if (this.isWeaponAttackState() && this.state !== 'weapon_throw') {
        if (this.weaponEchoCount === 0 && p >= 0.3) {
          this.weaponEchoCount = 1;
          this.spawnWeaponEcho(wx, wy, angleDeg, slashColor);
        } else if (this.weaponEchoCount === 1 && p >= 0.48) {
          this.weaponEchoCount = 2;
          this.spawnWeaponEcho(wx, wy, angleDeg, slashColor);
        }
      }
    } else if (this.weaponSprite) {
      this.weaponSprite.setVisible(false);
    }

    // ---- PERSISTENT CORVID SPIRIT AURA (Generic for ALL heroes #1-#6!) ----
    const auraOn = sessionStore.getTeamModifiers().corvidAura && this.state !== 'ko';
    this.corvidRing.setVisible(auraOn);
    if (auraOn) {
      const piPerf = featureFlags.isEnabled('piPerformanceMode');
      const t = this.scene.time.now * 0.004;
      this.corvidRing.setPosition(rx, ry + 2);
      this.corvidRing.setScale(0.95 + Math.sin(t * 2.2) * 0.08, 0.92 + Math.cos(t * 2.2) * 0.1);
      this.corvidRing.setAlpha(0.55 + Math.sin(t * 3.0) * 0.2);
      this.corvidRing.setDepth(this.groundY - 0.8);

      for (let idx = 0; idx < this.corvidFeathers.length; idx++) {
        const f = this.corvidFeathers[idx];
        if (piPerf && idx > 0) {
          f.setVisible(false);
          continue;
        }
        const ang = t + idx * ((Math.PI * 2) / 3);
        const ox = Math.cos(ang) * 28;
        const oz = Math.sin(ang) * 7;
        const oy = 38 + Math.sin(ang * 2 + idx) * 12;
        f.setVisible(true);
        f.setPosition(Math.round(rx + ox), Math.round(this.groundY - this.z - oy));
        f.setAngle(Math.sin(ang) * 26);
        f.setAlpha(oz >= 0 ? 0.95 : 0.45);
        f.setDepth(oz >= 0 ? this.groundY + 1.2 : this.groundY - 0.5);
      }

      if (!piPerf) {
        this.featherTrailAccum += dtMs;
        const trailCadence =
          this.state === 'walk' || this.state === 'blitz' || this.state === 'weapon_blitz' || this.state === 'finisher' || this.state === 'weapon_swing_3'
            ? 140
            : 420;
        if (this.featherTrailAccum >= trailCadence) {
          this.featherTrailAccum = 0;
          const drift = this.scene.add.sprite(
            Math.round(rx + (Math.random() - 0.5) * 26),
            Math.round(this.groundY - this.z - 18 - Math.random() * 38),
            'corvid-fx',
            Math.random() < 0.3 ? 1 : 0
          );
          drift.setScale(0.7);
          drift.setAlpha(0.8);
          drift.setDepth(Math.min(STAGE_DEPTHS.POPUP - 5, this.groundY + 0.6));
          this.scene.tweens.add({
            targets: drift,
            y: drift.y - 22,
            x: drift.x + (Math.random() - 0.5) * 24,
            alpha: 0,
            angle: (Math.random() - 0.5) * 80,
            duration: 540,
            onComplete: () => drift.destroy()
          });
        }
      }
    } else {
      for (let i = 0; i < this.corvidFeathers.length; i++) {
        this.corvidFeathers[i].setVisible(false);
      }
    }
  }

  public destroy(): void {
    this.releaseGrapple();
    this.sprite.destroy();
    this.shadow.destroy();
    this.locatorRing.destroy();
    this.corvidRing.destroy();
    for (let i = 0; i < this.corvidFeathers.length; i++) {
      this.corvidFeathers[i].destroy();
    }
    this.weaponSprite?.destroy();
  }
}
