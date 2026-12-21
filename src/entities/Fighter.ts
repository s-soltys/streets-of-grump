import { emitParticle } from '../systems/CombatParticles';
import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { STAGE_DEPTHS } from '../config/display';
import { FIGHTER_MAP } from '../data/characters';
import { resolveEntitySize } from '../data/entitySizes';
import { ITEM_DEFS } from '../data/items';
import {
  FX_FRAMES,
  FX_WEAPON_FRAMES,
  HELD_WEAPONS_SHEET,
  HERO_FRAMES,
  HERO_SHEET,
  HERO_V4_FRAMES
} from '../data/spriteFrames';
import {
  getHeroWeaponRig,
  resolveWeaponRigTransform,
  type WeaponGripArchetype,
  type WeaponRigInput,
  type WeaponRigTransform
} from '../data/weaponSockets';
import * as motion from '../systems/CombatMotion';
import { visualFlags } from '../systems/VisualFlags';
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
  /** Places hitbox directly behind the fighter (used by Unarmed Back-Attack without mutating facing). */
  behind?: boolean;
}

interface BrassCasing {
  sprite: Phaser.GameObjects.Sprite;
  x: number;
  y: number;
  vx: number;
  vy: number;
  floorY: number;
  lifeMs: number;
  bounced: boolean;
  spin: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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
  /** True when the active fighter's texture is a v2.0 56-frame HD spritesheet (`frameTotal - 1 >= 56`). */
  public isV2Hero = false;
  /** True when the active fighter's texture is a v3.0 64-frame weapon-mastery sheet (`frameTotal - 1 >= 64`). */
  public isV3Hero = false;
  /** True when the active fighter's texture is a v4.0 100-frame expanded sheet (`frameTotal - 1 >= 100`). */
  public isV4Hero = false;

  public readonly sprite: Phaser.GameObjects.Sprite;
  public readonly shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  private shadowBaseScaleX = 1;
  private shadowBaseScaleY = 1;
  private readonly usesSoftShadow: boolean;
  private pedestalGfx: Phaser.GameObjects.Graphics | null = null;
  public weaponSprite: Phaser.GameObjects.Sprite | null = null;
  public handClaspSprite: Phaser.GameObjects.Sprite | null = null;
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
  public quickSpecialCooldownMs = 0;
  public encoreBuffMs = 0;
  public superPhaseFlags = 0;
  public specialHoldMs = 0;
  public specialChargeTriggered = false;
  public hudSuperRatio = 1;
  public hudSuperThreshold = 1;
  public hitFlashMs = 0;
  public swapCooldownMs = 0;
  public dodgeCooldownMs = 0;
  public assistCooldownMs = 0;
  public corvidSurgeCooldownMs = 0;
  public backAttackScoreCooldownMs = 0;
  public dodgeEvadedThisRoll = false;
  public attackHitId = 0;
  public activeHitbox: AttackHitbox | null = null;
  public hitTargets = new Set<object>();

  public grappleTarget: EnemyEntity | null = null;
  public grappleKnees = 0;
  public grappleKneeMs = 0;
  public grabLungeMs = 0;
  public throwTarget: EnemyEntity | null = null;
  public throwDir: 1 | -1 = 1;
  public throwOrigFacing: 1 | -1 = 1;
  public throwMode: 'back' | 'forward' = 'back';
  public throwDamage = 0;
  public throwLaunched = false;
  public throwLiftMs = 0;

  public equippedWeapon: WeaponType | null = null;
  public weaponUses = 0;
  public weaponFireCooldownMs = 0;
  public weaponRecoilMs = 0;
  public weaponFlourishMs = 0;
  public smgShotCount = 0;
  public weaponBlitzBurstFired = false;
  public idleElapsedMs = 0;
  public lastMuzzleX = 0;
  public lastMuzzleY = 0;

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
  private sprintDustAccumMs = 0;
  private dodgeDustCount = 0;
  private landingCushionMs = 0;
  private usingSuperSheet = false;
  private encoreMoteAccumMs = 0;
  private encoreGhostAccumMs = 0;
  private chargeRing: Phaser.GameObjects.Ellipse | null = null;
  private encoreRing: Phaser.GameObjects.Ellipse | null = null;
  private chargeCueAccumMs = 0;
  private capeFlowAccumMs = 0;
  private underfootPowerPips: Phaser.GameObjects.Rectangle[] = [];
  private underfootEncoreBar: Phaser.GameObjects.Rectangle | null = null;
  private readonly activeCasings: BrassCasing[] = [];

  // Very subtle kinetic squash-and-stretch (productized P05)
  private squashX = 1;
  private squashY = 1;
  private squashMs = 0;
  private squashDurMs = 1;

  // Productized P13/P14/P15/P24 visual craft state
  private prevFacing: 1 | -1 = 1;
  private getUpRiseMs = 0;
  private momentumGhostAccumMs = 0;
  private swapEntryOffsetY = 0;
  private swapEntryDurMs = 120;

  private stridePhase = 0;
  private lastMotionState: FighterState = 'idle';
  private plantElapsed = Infinity;
  private pivoting = false;
  private prevWorldX: number;
  private prevGroundY: number;
  private recentLightHits = 0;
  private lastLightHitAt = -9999;

  private readonly rigInputScratch: WeaponRigInput = {
    heroId: 'danny',
    state: 'idle',
    frameIdx: 8,
    progress: 0,
    timeMs: 0,
    facing: 1,
    anchorX: 0,
    anchorY: 0,
    spriteScale: 1,
    gripArchetype: 'melee_light',
    weaponId: undefined,
    gripX: 12,
    gripY: 48,
    muzzleX: 50,
    muzzleY: 10,
    weaponScale: 1,
    recoilPx: 0
  };
  private readonly rigOutScratch: WeaponRigTransform = {
    visible: false,
    x: 0,
    y: 0,
    angleDeg: 0,
    worldAngleDeg: 0,
    weaponDepthOff: 0.45,
    claspDepthOff: 0.55,
    claspVisible: false,
    handClaspRow: 0,
    claspStyle: 0,
    claspFrame: 0,
    behindBody: false,
    muzzleX: 0,
    muzzleY: 0
  };
  private readonly weaponHudScratch: HudWeaponSnapshot = {
    type: 'cone_bat',
    label: '',
    itemFrame: 0,
    uses: 0,
    maxUses: 6,
    slashColor: 0x48e0f0,
    gripArchetype: 'melee_light',
    weaponAmmo: 0,
    weaponMaxAmmo: 6,
    weaponIsRanged: false
  };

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
    this.isV2Hero = this.detectV2HeroSheet();
    this.isV3Hero = this.detectV3HeroSheet();
    this.isV4Hero = this.detectV4HeroSheet();
    this.playAnim('idle', true);
  }

  private detectV2HeroSheet(): boolean {
    const tex = this.sprite?.texture;
    return Boolean(tex && tex.frameTotal - 1 >= 56);
  }

  private detectV3HeroSheet(): boolean {
    const tex = this.sprite?.texture;
    return Boolean(tex && tex.frameTotal - 1 >= 64);
  }

  private detectV4HeroSheet(): boolean {
    const tex = this.sprite?.texture;
    return Boolean(tex && tex.frameTotal - 1 >= 100);
  }

  private pickSeqFrame(seq: readonly number[], prog: number): number {
    return seq[Math.min(seq.length - 1, Math.max(0, Math.floor(prog * seq.length)))];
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

  private resolveIdleAnimSuffix(): string {
    if (!this.isV3Hero || !this.equippedWeapon) return 'idle';
    const wDef = ITEM_DEFS[this.equippedWeapon];
    const arch: WeaponGripArchetype = wDef.gripArchetype ?? 'melee_light';
    if (arch === 'ranged_gun') return 'weapon_aim';
    if (arch === 'melee_heavy') return 'weapon_heavy_rest';
    return 'weapon_idle_ready';
  }

  public playAnim(suffix: string, ignoreIfPlaying = true): void {
    if (suffix === 'idle' && this.isV2Hero && this.landingCushionMs > 0) return;
    const effectiveSuffix = suffix === 'idle' ? this.resolveIdleAnimSuffix() : suffix;
    const key = `${this.def.textureKey}:${effectiveSuffix}`;
    if (this.scene.anims.exists(key)) {
      this.sprite.play(key, ignoreIfPlaying);
    } else if (effectiveSuffix !== 'idle') {
      const fallback = `${this.def.textureKey}:${suffix}`;
      if (this.scene.anims.exists(fallback)) {
        this.sprite.play(fallback, ignoreIfPlaying);
      } else if (suffix === 'sprint') {
        const walkKey = `${this.def.textureKey}:walk`;
        if (this.scene.anims.exists(walkKey)) this.sprite.play(walkKey, ignoreIfPlaying);
      } else if (suffix === 'back_attack') {
        const finKey = `${this.def.textureKey}:finisher`;
        if (this.scene.anims.exists(finKey)) this.sprite.play(finKey, ignoreIfPlaying);
      }
    }
  }

  /** Very subtle kinetic squash-and-stretch (productized P05 tweak). */
  public triggerSquash(sx: number, sy: number, durationMs = 95): void {
    const amp = 0.45;
    const dur = Math.min(95, Math.max(1, durationMs));
    this.squashX = 1 + (sx - 1) * amp;
    this.squashY = 1 + (sy - 1) * amp;
    this.squashMs = dur;
    this.squashDurMs = dur;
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
    this.weaponBlitzBurstFired = false;
    this.slashTrailSpawned = false;
    this.weaponEchoCount = 0;
    this.superPhaseFlags = 0;
    this.knockdownBounces = 0;
    if (this.usingSuperSheet && next !== 'super_special' && this.sprite) {
      this.usingSuperSheet = false;
      this.sprite.setTexture(this.def.textureKey, HERO_FRAMES.idle[0]);
    }
    this.dodgeEvadedThisRoll = false;
    this.dodgeDustCount = 0;
    this.sprintDustAccumMs = 0;
    if (next === 'hurt' || next === 'knockdown' || next === 'ko' || next === 'super_special') {
      this.specialHoldMs = 0;
      this.specialChargeTriggered = false;
    }
    if (next !== 'idle') {
      this.landingCushionMs = 0;
      this.idleElapsedMs = 0;
    }
    if (next !== 'pickup') {
      this.weaponFlourishMs = 0;
    }
    if (this.sprite) {
      this.sprite.setAngle(0);
      this.sprite.setScale(this.sizeProfile.displayScale);
    }
    if (next === 'jump') {
      this.triggerSquash(0.91, 1.11, 110);
    } else if (next === 'finisher' || next === 'weapon_swing_3' || next === 'blitz' || next === 'weapon_blitz') {
      this.triggerSquash(1.1, 0.92, 95);
    }
    if (next !== 'walk' && next !== 'sprint' && this.sprite?.anims) {
      this.sprite.anims.timeScale = 1;
    }
    if (next !== 'grapple' && next !== 'throw' && (this.grappleTarget || this.throwTarget)) {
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
      this.state === 'weapon_throw' ||
      this.state === 'weapon_shoot'
    );
  }

  public isAttackLockedState(): boolean {
    return (
      this.state === 'jab1' ||
      this.state === 'jab2' ||
      this.state === 'finisher' ||
      this.state === 'back_attack' ||
      this.state === 'blitz' ||
      this.state === 'special_def' ||
      this.state === 'special_off' ||
      this.state === 'super_special' ||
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

  /** Triggers a one-time Just-Evade reward when an enemy attack/projectile passes through an active dodge roll's i-frames. */
  public tryJustEvade(): boolean {
    if (this.state !== 'dodge' || this.invulnMs <= 0 || this.dodgeEvadedThisRoll) return false;
    this.dodgeEvadedThisRoll = true;
    this.invulnMs = Math.max(this.invulnMs, 140);
    this.hitFlashMs = 95;
    this.sprite.setTint(0x48e0f0);
    this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
    return true;
  }

  public releaseGrapple(): void {
    if (this.grappleTarget) {
      this.grappleTarget.releaseFromGrapple();
      this.grappleTarget = null;
    }
    if (this.throwTarget && !this.throwLaunched) {
      this.throwTarget.releaseFromGrapple();
    }
    this.throwTarget = null;
    this.throwLaunched = false;
    this.throwLiftMs = 0;
    this.grappleKnees = 0;
    this.grappleKneeMs = 0;
  }

  public swapTo(nextId: FighterId): void {
    const prevAccent = this.def.accentColor;
    const prevTexture = this.def.textureKey;
    const prevFrame = this.sprite.frame?.name ?? HERO_FRAMES.idle[0];
    const prevFlip = this.sprite.flipX;
    const prevScale = this.sizeProfile.displayScale;
    const prevX = this.sprite.x;
    const prevY = this.sprite.y;
    const prevFacing = this.facing;

    this.releaseGrapple();
    this.usingSuperSheet = false;
    this.specialHoldMs = 0;
    this.specialChargeTriggered = false;
    this.fighterId = nextId;
    this.def = FIGHTER_MAP[nextId];
    this.sizeProfile = resolveEntitySize(this.def);
    const pState = sessionStore.state.players[this.playerIndex];
    pState.activeFighter = nextId;

    // Productized P10 minimal_rim: 6-particle accent smoke puff on swap
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const puff = this.scene.add
        .rectangle(
          Math.round(this.worldX + Math.cos(ang) * 10),
          Math.round(this.groundY - 26 + Math.sin(ang) * 10),
          8,
          8,
          this.def.accentColor,
          0.7
        )
        .setDepth(this.groundY + 2);
      this.scene.tweens.add({
        targets: puff,
        x: Math.round(this.worldX + Math.cos(ang) * 28),
        y: Math.round(this.groundY - 26 + Math.sin(ang) * 24),
        alpha: 0,
        scale: 0.35,
        duration: 180,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy()
      });
    }

    // Productized P24: leap-swap choreography
    const leapOut = this.scene.add.sprite(prevX, prevY, prevTexture, prevFrame);
    leapOut.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
    leapOut.setFlipX(prevFlip);
    leapOut.setScale(prevScale);
    leapOut.setTint(prevAccent);
    leapOut.setAlpha(0.76);
    leapOut.setDepth(this.groundY - 0.3);
    this.scene.tweens.add({
      targets: leapOut,
      x: Math.round(prevX - prevFacing * 42),
      y: Math.round(prevY - 64),
      angle: -prevFacing * 18,
      alpha: 0,
      duration: 220,
      ease: 'Quad.easeOut',
      onComplete: () => leapOut.destroy()
    });

    this.swapEntryOffsetY = -56;
    this.swapEntryDurMs = 120;
    const landRing = this.scene.add
      .ellipse(Math.round(this.worldX), Math.round(this.groundY + 2), 26, 9, this.def.accentColor, 0.28)
      .setStrokeStyle(1.5, this.def.accentColor, 0.9)
      .setDepth(this.groundY - 0.6);
    this.scene.tweens.add({
      targets: landRing,
      scaleX: 2.2,
      scaleY: 1.8,
      alpha: 0,
      duration: 210,
      ease: 'Quad.easeOut',
      onComplete: () => landRing.destroy()
    });

    this.sprite.setTexture(this.def.textureKey, HERO_FRAMES.idle[0]);
    this.isV2Hero = this.detectV2HeroSheet();
    this.isV3Hero = this.detectV3HeroSheet();
    this.isV4Hero = this.detectV4HeroSheet();
    this.sprite.setScale(this.sizeProfile.displayScale);
    if (this.usesSoftShadow) {
      this.shadowBaseScaleX = (this.sizeProfile.shadowWidth + 6) / 64;
      this.shadowBaseScaleY = (this.sizeProfile.shadowHeight + 4) / 24;
    } else if (this.shadow instanceof Phaser.GameObjects.Ellipse) {
      this.shadow.setSize(this.sizeProfile.shadowWidth, this.sizeProfile.shadowHeight);
    }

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

  public equipWeapon(type: WeaponType, usesOverride?: number, withFlourish = false): void {
    const def = ITEM_DEFS[type];
    const maxDur = def.durability ?? 6;
    const arch: WeaponGripArchetype = def.gripArchetype ?? 'melee_light';
    const gripX = def.gripX ?? (arch === 'ranged_gun' ? 16 : arch === 'thrown_pack' ? 18 : HELD_WEAPONS_SHEET.gripX);
    const gripY = def.gripY ?? (arch === 'ranged_gun' ? 38 : arch === 'thrown_pack' ? 44 : HELD_WEAPONS_SHEET.gripY);

    this.equippedWeapon = type;
    this.weaponUses = usesOverride !== undefined ? Math.max(1, Math.min(maxDur, usesOverride)) : maxDur;
    this.weaponFireCooldownMs = 0;
    this.weaponRecoilMs = 0;
    this.smgShotCount = 0;
    this.weaponFlourishMs = withFlourish && this.isV3Hero ? 220 : 0;

    const heldIdx = def.heldFrame ?? 0;
    if (!this.weaponSprite) {
      this.weaponSprite = this.scene.add.sprite(this.worldX, this.groundY - 40, 'held-weapons', heldIdx);
    } else {
      this.weaponSprite.setFrame(heldIdx);
      this.weaponSprite.clearTint();
      this.weaponSprite.setVisible(true);
    }
    this.weaponSprite.setOrigin(
      (this.facing === 1 ? gripX : HELD_WEAPONS_SHEET.frameWidth - gripX) / HELD_WEAPONS_SHEET.frameWidth,
      gripY / HELD_WEAPONS_SHEET.frameHeight
    );

    if (!this.handClaspSprite && this.scene.textures.exists('hand-clasps')) {
      this.handClaspSprite = this.scene.add.sprite(this.worldX, this.groundY - 40, 'hand-clasps', 0);
      this.handClaspSprite.setOrigin(0.5, 0.5);
    }
    if (this.state === 'idle' && this.isV3Hero) {
      this.playAnim('idle', false);
    }
  }

  public dropWeapon(scatter = false): void {
    if (scatter && this.equippedWeapon && this.weaponUses > 0 && this.onDropWeapon) {
      const bounceDir: 1 | -1 = this.facing === 1 ? -1 : 1;
      this.onDropWeapon(this.equippedWeapon, this.worldX - this.facing * 18, this.groundY + 6, this.weaponUses, bounceDir);
    }
    this.equippedWeapon = null;
    this.weaponUses = 0;
    this.weaponFireCooldownMs = 0;
    this.weaponRecoilMs = 0;
    this.weaponFlourishMs = 0;
    this.smgShotCount = 0;
    if (this.weaponSprite) {
      this.weaponSprite.clearTint();
      this.weaponSprite.setVisible(false);
    }
    if (this.handClaspSprite) {
      this.handClaspSprite.setVisible(false);
    }
    if (this.state === 'idle' || this.state === 'weapon_shoot') {
      this.state = 'idle';
      this.playAnim('idle', false);
    }
  }

  public getWeaponHudSnapshot(): HudWeaponSnapshot | null {
    if (!this.equippedWeapon || this.weaponUses <= 0) return null;
    const def = ITEM_DEFS[this.equippedWeapon];
    const maxUses = def.durability ?? 6;
    const arch: WeaponGripArchetype = def.gripArchetype ?? 'melee_light';
    const out = this.weaponHudScratch;
    out.type = this.equippedWeapon;
    out.label = def.label;
    out.itemFrame = def.frame;
    out.uses = this.weaponUses;
    out.maxUses = maxUses;
    out.slashColor = def.slashColor ?? 0x48e0f0;
    out.gripArchetype = arch;
    out.weaponAmmo = this.weaponUses;
    out.weaponMaxAmmo = maxUses;
    out.weaponIsRanged = arch === 'ranged_gun' || maxUses > 10;
    return out;
  }

  /** Computes exact current world-space muzzle/tip position via shared resolveWeaponRigTransform(). */
  public getWorldMuzzlePos(weaponType?: WeaponType): { x: number; y: number } {
    const wType = weaponType ?? this.equippedWeapon;
    if (!wType) {
      return { x: Math.round(this.worldX + this.facing * 26), y: Math.round(this.groundY - this.z - 42) };
    }
    const wDef = ITEM_DEFS[wType];
    const arch: WeaponGripArchetype = wDef.gripArchetype ?? 'melee_light';
    const rawFrame = Number(this.sprite?.frame?.name);
    const frameIdx = Number.isFinite(rawFrame) ? rawFrame : arch === 'ranged_gun' ? 58 : 8;
    const inp = this.rigInputScratch;
    inp.heroId = this.fighterId;
    inp.state = this.state;
    inp.frameIdx = frameIdx;
    inp.progress = this.getStateProgress();
    inp.swingAngleDeg = undefined;
    inp.timeMs = this.scene.time.now;
    inp.facing = this.facing;
    inp.anchorX = Math.round(this.worldX);
    inp.anchorY = Math.round(this.groundY - this.z);
    inp.spriteScale = this.sizeProfile.displayScale;
    inp.gripArchetype = arch;
    inp.weaponId = wType;
    inp.gripX = wDef.gripX;
    inp.gripY = wDef.gripY;
    inp.muzzleX = wDef.muzzleX;
    inp.muzzleY = wDef.muzzleY;
    inp.weaponScale = 1;
    inp.recoilPx = this.weaponRecoilMs > 0 ? (wDef.rangedProfile?.recoilPx ?? 3) : 0;
    const rig = resolveWeaponRigTransform(inp, this.rigOutScratch);
    this.lastMuzzleX = rig.muzzleX;
    this.lastMuzzleY = rig.muzzleY;
    return { x: rig.muzzleX, y: rig.muzzleY };
  }

  /** Spawns muzzle flash sprite at exact barrel tip + ejecting brass casing for SMG, returning muzzle world pos. */
  public spawnMuzzleFlashAndCasing(weaponType: WeaponType): { x: number; y: number } {
    const wDef = ITEM_DEFS[weaponType];
    const rp = wDef.rangedProfile;
    this.weaponRecoilMs = 78;
    if (this.isV3Hero && wDef.gripArchetype === 'ranged_gun' && this.z <= 0) {
      this.sprite.stop();
      this.sprite.setFrame(59);
    }
    const pos = this.getWorldMuzzlePos(weaponType);

    if (rp?.muzzleFrame !== undefined && this.scene.textures.exists('fx-weapons')) {
      const flash = this.scene.add.sprite(pos.x, pos.y, 'fx-weapons', rp.muzzleFrame);
      flash.setFlipX(this.facing === -1);
      flash.setDepth(this.groundY + 6);
      flash.setScale(0.92);
      this.scene.tweens.add({
        targets: flash,
        scaleX: 1.24,
        scaleY: 1.24,
        alpha: 0,
        duration: 95,
        ease: 'Quad.easeOut',
        onComplete: () => flash.destroy()
      });
    }

    // Ejecting spinning brass casings for Berlin SMG (capped & disabled in Pi Perf Mode)
    if (
      rp?.casingColor &&
      !false &&
      this.activeCasings.length < 8 &&
      this.scene.textures.exists('fx-weapons')
    ) {
      const cx = Math.round(pos.x - this.facing * 16);
      const cy = Math.round(pos.y - 2);
      const cs = this.scene.add.sprite(cx, cy, 'fx-weapons', FX_WEAPON_FRAMES.brass_casing);
      cs.setScale(0.62);
      cs.setDepth(this.groundY + 2);
      this.activeCasings.push({
        sprite: cs,
        x: cx,
        y: cy,
        vx: -this.facing * (44 + Math.random() * 34),
        vy: -(88 + Math.random() * 44),
        floorY: this.groundY + 2,
        lifeMs: 560,
        bounced: false,
        spin: this.facing * (680 + Math.random() * 240)
      });
    }

    return pos;
  }

  /** Expressive portrait mood for 4-frame animated HUD portraits (0: neutral, 1: active, 2: shout/hurt -> f3). */
  public getPortraitMood(): 0 | 1 | 2 {
    if (
      this.state === 'finisher' ||
      this.state === 'weapon_swing_3' ||
      this.state === 'blitz' ||
      this.state === 'weapon_blitz' ||
      this.state === 'special_def' ||
      this.state === 'special_off' ||
      this.state === 'super_special' ||
      this.state === 'hurt' ||
      this.state === 'knockdown'
    ) {
      return 2;
    }
    if (
      this.state === 'jab1' ||
      this.state === 'jab2' ||
      this.state === 'back_attack' ||
      this.state === 'sprint' ||
      this.state === 'dodge' ||
      this.state === 'weapon_swing' ||
      this.state === 'weapon_swing_1' ||
      this.state === 'weapon_swing_2' ||
      this.state === 'weapon_jump' ||
      this.state === 'weapon_throw' ||
      this.state === 'weapon_shoot' ||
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
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier * this.getDamageMultiplier();
    const hitDir: 1 | -1 = opts?.behind ? (this.facing === 1 ? -1 : 1) : this.facing;
    this.attackHitId += 1;
    this.hitTargets.clear();
    this.activeHitbox = {
      id: this.attackHitId,
      x: opts?.centered ? this.worldX : this.worldX + hitDir * (reachX * 0.52),
      groundY: this.groundY,
      z: this.z + 40,
      reachX,
      depthY,
      damage: Math.max(1, Math.round(damage * dmgScale)),
      knockdown,
      heavy,
      facing: hitDir,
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
    if (this.state === 'special_def' || this.state === 'super_special') return false;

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
    this.triggerSquash(0.88, 1.1, 110);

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
      // 80ms post-hit grace prevents overlapping enemies/bolts from double-chunking on adjacent frames (#163 Sec 3B #5)
      this.invulnMs = Math.max(this.invulnMs, 80);
      this.vx = dirFrom * 64;
      this.playAnim('hurt', false);
    }
    return true;
  }

  public activateEncoreGroove(durationMs = 8000): number {
    this.encoreBuffMs = Math.max(this.encoreBuffMs, durationMs);
    const pState = sessionStore.state.players[this.playerIndex];
    let activeHealed = 0;
    for (let i = 0; i < pState.team.length; i++) {
      const member = pState.team[i];
      if (member.ko || member.hp <= 0) continue;
      const before = member.hp;
      const regen = Math.round(member.pendingRegen);
      if (regen > 0) {
        member.hp = Math.min(member.maxHp, member.hp + regen);
        member.pendingRegen = 0;
      }
      if (member.id === this.fighterId && member.hp - before < 18) {
        member.hp = Math.min(member.maxHp, before + 18);
      }
      if (member.id === this.fighterId) {
        activeHealed = Math.max(0, Math.round(member.hp - before));
      }
    }
    return activeHealed;
  }

  public getDamageMultiplier(): number {
    return this.encoreBuffMs > 0 ? 1.25 : 1.0;
  }

  public getTempoMultiplier(): number {
    return this.encoreBuffMs > 0 ? 1.18 : 1.0;
  }

  public shouldFireSpecialProjectile(): boolean {
    if (this.state === 'special_off' && !this.specialProjectileFired && this.stateTimerMs < 205) {
      this.specialProjectileFired = true;
      return true;
    }
    return false;
  }

  public shouldFireWeaponThrow(): boolean {
    if (this.state === 'weapon_throw' && !this.weaponThrowFired && this.getStateProgress() >= 0.28) {
      this.weaponThrowFired = true;
      return true;
    }
    return false;
  }

  private spawnSlashArc(
    originX: number,
    originY: number,
    mode: 'forehand' | 'backhand' | 'cleave' | 'blitz' | 'jump',
    slashColor: number
  ): void {
    const modernTrails = true && !false;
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

      // Productized P07 beacon_ribbon: outer glow ribbon + 4 crisp tip sparks
      gfx.lineStyle(5, slashColor, 0.32);
      gfx.beginPath();
      gfx.moveTo(outerPts[0].x, outerPts[0].y);
      for (let i = 1; i <= steps; i++) gfx.lineTo(outerPts[i].x, outerPts[i].y);
      gfx.strokePath();
      for (let s = 0; s < 4; s++) {
        const tip = outerPts[Math.min(steps, 2 + s * 2)];
        const spDot = this.scene.add
          .rectangle(Math.round(tip.x), Math.round(tip.y), 3, 3, s % 2 === 0 ? 0xffffff : slashColor, 0.95)
          .setDepth(this.groundY + 8);
        this.scene.tweens.add({
          targets: spDot,
          x: Math.round(tip.x + this.facing * (10 + s * 3)),
          y: Math.round(tip.y + (s - 1.5) * 6),
          alpha: 0,
          duration: 190,
          ease: 'Quad.easeOut',
          onComplete: () => spDot.destroy()
        });
      }

      const coreWidth = style === 'greatsword_cleave' ? 3 : 2;
      gfx.lineStyle(coreWidth, 0xffffff, 0.94);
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

  private spawnWeaponEcho(wx: number, wy: number, worldAngleDeg: number, slashColor: number): void {
    if (!this.weaponSprite || !this.equippedWeapon) return;
    if (!true || false) return;
    const echo = this.scene.add.sprite(wx, wy, 'held-weapons', this.weaponSprite.frame.name);
    echo.setOrigin(this.weaponSprite.originX, this.weaponSprite.originY);
    echo.setFlipX(this.weaponSprite.flipX);
    echo.setAngle(worldAngleDeg);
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

  public spawnFootDust(scale = 0.55): void {
    const dx = Math.round(this.worldX - this.facing * 10);
    const dy = Math.round(this.groundY - 2);
    if (emitParticle(this.scene, 'footPlumes', dx, dy, this.groundY - 0.4, this.facing, scale / 0.55)) return;
    if (this.scene.textures.exists('fx')) {
      const puff = this.scene.add.sprite(dx, dy, 'fx', FX_FRAMES.dust_puff[0]);
      puff.setScale(scale);
      puff.setAlpha(0.68);
      puff.setDepth(this.groundY - 0.4);
      this.scene.tweens.add({
        targets: puff,
        x: dx - this.facing * 12,
        y: dy - 4,
        scaleX: scale * 1.45,
        scaleY: scale * 1.25,
        alpha: 0,
        duration: 200,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy()
      });
      return;
    }
    const puff = this.scene.add.ellipse(dx, dy, 12, 5, 0xdbe4f5, 0.42);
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

  private updateCasings(dtSec: number, dtMs: number): void {
    if (this.activeCasings.length === 0) return;
    let write = 0;
    for (let i = 0; i < this.activeCasings.length; i++) {
      const c = this.activeCasings[i];
      c.lifeMs -= dtMs;
      if (c.lifeMs <= 0 || !c.sprite.active) {
        c.sprite.destroy();
        continue;
      }
      c.x += c.vx * dtSec;
      c.y += c.vy * dtSec;
      c.vy += 540 * dtSec;
      if (c.y >= c.floorY) {
        c.y = c.floorY;
        if (!c.bounced) {
          c.bounced = true;
          c.vy = -c.vy * 0.36;
          c.vx *= 0.55;
        } else {
          c.vy = 0;
          c.vx *= 0.7;
        }
      }
      c.sprite.setPosition(Math.round(c.x), Math.round(c.y));
      c.sprite.angle += c.spin * dtSec;
      if (c.lifeMs < 180) {
        c.sprite.setAlpha(Math.max(0, c.lifeMs / 180));
      }
      this.activeCasings[write++] = c;
    }
    this.activeCasings.length = write;
  }

  private sampleMotion(p: number, dtMs: number, turned: boolean): motion.Pose | undefined {
    const { state, isV4Hero: v4, activeHitbox: hit } = this;
    const wasMoving = this.lastMotionState === 'walk' || this.lastMotionState === 'sprint';
    const moving = state === 'walk' || state === 'sprint';
    this.lastMotionState = state;
    if (!this.isV2Hero) return;

    if ((!moving && state !== 'idle') || this.landingCushionMs > 0) {
      this.plantElapsed = Infinity;
    } else if (wasMoving && (state === 'idle' || turned)) {
      this.plantElapsed = 0;
      this.pivoting = moving;
    } else if (this.pivoting !== moving) {
      this.plantElapsed = Infinity;
    } else {
      this.plantElapsed += dtMs;
    }
    if (this.plantElapsed < 90) {
      const transition = motion.plantPose(this.plantElapsed, this.pivoting);
      if (transition) return transition;
    }

    if (moving) {
      return { frame: motion.strideFrame(this.stridePhase, state === 'sprint', v4), x: 0 };
    } else if (state === 'jab1' || state === 'jab2' || state === 'finisher') {
      const mode = visualFlags.get('comboPoses');
      if (mode !== 'off' && hit) {
        return motion.comboPose(state, p, hit.activeStartPct ?? 0.14, hit.activeEndPct ?? 0.72, this.comboQueued, v4, mode);
      }
    } else if (state === 'dodge') {
      return motion.shoulderRoll(p, this.fighterId);
    } else if (state === 'weapon_swing_1' || state === 'weapon_swing_2' || state === 'weapon_swing_3') {
      if (hit && this.equippedWeapon && this.isV3Hero) {
        const heavy = ITEM_DEFS[this.equippedWeapon].gripArchetype === 'melee_heavy';
        const flair = getHeroWeaponRig(this.fighterId).flair;
        return motion.bladePose(hit.swingStep ?? 1, p, hit.activeStartPct ?? 0.14, hit.activeEndPct ?? 0.72, v4,
          heavy ? flair.heavyIdleDeg : flair.meleeIdleDeg, heavy);
      }
    } else if (state === 'jump_kick' || state === 'weapon_jump') {
      if (hit) {
        return motion.airPose(p, hit.activeStartPct ?? 0.14, hit.activeEndPct ?? 0.72, this.z, this.vz, state === 'weapon_jump', v4);
      }
    } else if (state === 'throw') {
      return motion.throwPose(1 - this.throwLiftMs / 145, p, v4, this.throwMode);
    } else if (state === 'knockdown' && v4) {
      return motion.fallPose(true, this.z, this.vz, this.knockdownBounces > 0, this.stateTimerMs);
    }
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

    if (this.invulnMs > 0) this.invulnMs = Math.max(0, this.invulnMs - dtMs);
    if (this.quickSpecialCooldownMs > 0) {
      this.quickSpecialCooldownMs = Math.max(0, this.quickSpecialCooldownMs - dtMs);
    }
    if (this.encoreBuffMs > 0) {
      this.encoreBuffMs = Math.max(0, this.encoreBuffMs - dtMs);
    }
    if (this.swapCooldownMs > 0) this.swapCooldownMs = Math.max(0, this.swapCooldownMs - dtMs);
    if (this.dodgeCooldownMs > 0) this.dodgeCooldownMs = Math.max(0, this.dodgeCooldownMs - dtMs);
    if (this.assistCooldownMs > 0) this.assistCooldownMs = Math.max(0, this.assistCooldownMs - dtMs);
    if (this.respawnBlinkMs > 0) this.respawnBlinkMs = Math.max(0, this.respawnBlinkMs - dtMs);
    if (this.corvidSurgeCooldownMs > 0) this.corvidSurgeCooldownMs = Math.max(0, this.corvidSurgeCooldownMs - dtMs);
    if (this.backAttackScoreCooldownMs > 0) {
      this.backAttackScoreCooldownMs = Math.max(0, this.backAttackScoreCooldownMs - dtMs);
    }
    if (this.weaponFireCooldownMs > 0) this.weaponFireCooldownMs = Math.max(0, this.weaponFireCooldownMs - dtMs);
    if (this.weaponRecoilMs > 0) this.weaponRecoilMs = Math.max(0, this.weaponRecoilMs - dtMs);
    if (this.weaponFlourishMs > 0) this.weaponFlourishMs = Math.max(0, this.weaponFlourishMs - dtMs);
    if (this.grappleKneeMs > 0) this.grappleKneeMs = Math.max(0, this.grappleKneeMs - dtMs);
    if (this.grabLungeMs > 0) this.grabLungeMs = Math.max(0, this.grabLungeMs - dtMs);
    if (this.landingCushionMs > 0) {
      this.landingCushionMs = Math.max(0, this.landingCushionMs - dtMs);
      if (this.landingCushionMs === 0 && this.state === 'idle' && this.isV2Hero) {
        this.playAnim('idle', true);
      }
    }
    if (this.state === 'idle' && this.z <= 0) {
      this.idleElapsedMs += dtMs;
    } else {
      this.idleElapsedMs = 0;
    }

    this.updateCasings(dtSec, dtMs);

    // Always accumulate stateElapsedMs so untimed states (jump, grapple) can measure exact elapsed ms
    this.stateElapsedMs =
      this.stateDurationMs > 0 ? Math.min(this.stateDurationMs, this.stateElapsedMs + dtMs) : this.stateElapsedMs + dtMs;

    if (this.hitFlashMs > 0) {
      this.hitFlashMs -= dtMs;
      if (this.hitFlashMs <= 0) {
        this.sprite.clearTint();
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      } else if (this.hitFlashMs <= 55 && this.state !== 'dodge') {
        this.sprite.setTint(0xffb48a);
        this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      }
    }

    const p = this.getStateProgress();

    if (this.state === 'dodge') {
      const speedFactor = p > 0.65 ? 0.55 : 1.0;
      this.worldX += this.vx * speedFactor * dtSec;
      this.groundY += this.vy * speedFactor * dtSec;
      if (this.dodgeDustCount === 0 && p >= 0.04) {
        this.dodgeDustCount = 1;
        this.spawnFootDust(0.55);
      } else if (this.dodgeDustCount === 1 && p >= 0.45) {
        this.dodgeDustCount = 2;
        this.spawnFootDust(0.55);
      } else if (this.dodgeDustCount === 2 && p >= 0.88) {
        this.dodgeDustCount = 3;
        this.spawnFootDust(0.55);
      }
      if (!this.isV2Hero) {
        this.sprite.stop();
        this.sprite.setFrame(p < 0.72 ? HERO_FRAMES.pickup[0] : HERO_FRAMES.walk[2]);
        const ds = this.sizeProfile.displayScale;
        if (p >= 0.12 && p <= 0.78) {
          this.sprite.setScale(ds * 1.14, ds * 0.84);
        } else {
          this.sprite.setScale(ds, ds);
        }
      }
    }

    if ((this.state === 'walk' || this.state === 'sprint') && this.prevFacing !== this.facing) {
      this.spawnFootDust(0.45);
    }
    const turned = this.prevFacing !== this.facing;
    this.prevFacing = this.facing;

    // Productized P15: finisher_echo afterimages
    const heavyGhostState =
      this.state === 'finisher' ||
      this.state === 'blitz' ||
      this.state === 'weapon_blitz' ||
      this.state === 'weapon_swing_3' ||
      this.state === 'special_off' ||
      this.state === 'special_def';
    if (heavyGhostState) {
      this.momentumGhostAccumMs += dtMs;
      if (this.momentumGhostAccumMs >= 55) {
        this.momentumGhostAccumMs = 0;
        const mg = this.scene.add.sprite(
          this.sprite.x,
          this.sprite.y,
          this.def.textureKey,
          this.sprite.frame?.name ?? HERO_FRAMES.idle[0]
        );
        mg.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
        mg.setFlipX(this.sprite.flipX);
        mg.setScale(this.sprite.scaleX, this.sprite.scaleY);
        mg.setTint(this.def.accentColor);
        mg.setAlpha(0.38);
        mg.setDepth(this.groundY - 0.5);
        this.scene.tweens.add({
          targets: mg,
          alpha: 0,
          duration: 150,
          onComplete: () => mg.destroy()
        });
      }
    } else {
      this.momentumGhostAccumMs = 0;
    }

    if (this.state === 'sprint') {
      this.sprintDustAccumMs += dtMs;
      if (this.sprintDustAccumMs >= 175) {
        this.sprintDustAccumMs = 0;
        this.spawnFootDust(0.55);
        fmSynth.sfx('sprint_step');
      }
      this.sprite.setAngle(this.isV2Hero ? 0 : this.facing * 6);
    } else if (this.state === 'dodge') {
      this.sprite.setAngle(0);
    } else {
      if (this.state === 'knockdown' && this.z > 2) {
        const pitch = Phaser.Math.Clamp(-this.vz * 0.055, -14, 12) * this.facing;
        this.sprite.setAngle(pitch);
      } else if (this.sprite.angle !== 0) {
        this.sprite.setAngle(0);
      }
      if (this.state === 'blitz' || this.state === 'weapon_blitz') {
        this.worldX += this.vx * dtSec;
        this.dustAccumMs += dtMs;
        if (this.dustAccumMs >= 85) {
          this.dustAccumMs = 0;
          this.spawnFootDust(0.55);
        }
      } else if (
        (this.state === 'jab1' ||
          this.state === 'jab2' ||
          this.state === 'finisher' ||
          this.state === 'weapon_swing_1' ||
          this.state === 'weapon_swing_2' ||
          this.state === 'weapon_swing_3') &&
        Math.abs(this.vx) > 1
      ) {
        // Carry the strike and its hitbox forward together.
        this.worldX += this.vx * dtSec;
        this.vx *= Math.pow(0.015, dtSec);
        if (this.activeHitbox) {
          this.activeHitbox.x = this.worldX + this.activeHitbox.facing * (this.activeHitbox.reachX * 0.52);
          this.activeHitbox.groundY = this.groundY;
        }
      } else if (this.state === 'hurt' || this.state === 'knockdown' || this.state === 'ko') {
        this.worldX += this.vx * dtSec;
        this.vx *= Math.pow(0.08, dtSec);
      } else if (this.state === 'jump' || this.state === 'jump_kick' || this.state === 'weapon_jump') {
        this.worldX += this.vx * dtSec;
        this.groundY += this.vy * dtSec;
      }
    }

    // ---- DETERMINISTIC PROGRESS-DRIVEN FRAMES (Zero Telekinetic Weapon Drift!) ----
    if (this.state === 'grapple' && this.isV4Hero) {
      this.sprite.stop();
      if (this.grappleKneeMs > 0) {
        this.sprite.setFrame(this.grappleKneeMs > 60 ? HERO_V4_FRAMES.grapple_knee[0] : HERO_V4_FRAMES.grapple_knee[1]);
      } else {
        this.sprite.setFrame(this.stateElapsedMs < 65 ? HERO_V4_FRAMES.grapple[0] : HERO_V4_FRAMES.grapple[1]);
      }
    } else if (this.state === 'throw' && this.isV4Hero) {
      this.sprite.stop();
      const tf =
        p < 0.38
          ? HERO_V4_FRAMES.throw[1]
          : p < 0.68
            ? HERO_V4_FRAMES.throw[2]
            : p < 0.88
              ? HERO_V4_FRAMES.throw[3]
              : HERO_V4_FRAMES.throw[4];
      this.sprite.setFrame(tf);
    } else if (this.state === 'jump' && this.isV2Hero) {
      this.sprite.stop();
      if (this.isV4Hero) {
        const jumpFrame =
          this.stateElapsedMs < 55
            ? 32
            : this.vz > 165
              ? 11
              : this.vz > 65
                ? 70
                : Math.abs(this.vz) <= 65
                  ? 33
                  : this.vz > -165
                    ? 71
                    : 12;
        this.sprite.setFrame(jumpFrame);
      } else {
        const jumpFrame =
          this.stateElapsedMs < 55
            ? 32
            : this.vz > 85
              ? 11
              : Math.abs(this.vz) <= 85
                ? 33
                : 12;
        this.sprite.setFrame(jumpFrame);
      }
    } else if (this.state === 'idle' && this.isV2Hero && this.landingCushionMs > 0) {
      this.sprite.stop();
      this.sprite.setFrame(32);
    } else if (this.state === 'pickup' && this.isV3Hero && this.weaponFlourishMs > 0 && this.equippedWeapon) {
      this.sprite.stop();
      const fFrame = this.isV4Hero
        ? this.pickSeqFrame(HERO_V4_FRAMES.pickup, p)
        : p < 0.34
          ? 14
          : p < 0.68
            ? 62
            : 63;
      this.sprite.setFrame(fFrame);
    } else if (this.isV2Hero && this.isWeaponAttackState()) {
      this.sprite.stop();
      if (this.isV4Hero) {
        if (this.state === 'weapon_swing_1' || this.state === 'weapon_swing') {
          this.sprite.setFrame(this.pickSeqFrame(HERO_V4_FRAMES.weapon_swing_1, p));
        } else if (this.state === 'weapon_swing_2') {
          this.sprite.setFrame(this.pickSeqFrame(HERO_V4_FRAMES.weapon_swing_2, p));
        } else if (this.state === 'weapon_swing_3') {
          this.sprite.setFrame(this.pickSeqFrame(HERO_V4_FRAMES.weapon_swing_3, p));
        } else if (this.state === 'weapon_jump') {
          this.sprite.setFrame(this.pickSeqFrame(HERO_V4_FRAMES.weapon_jump, p));
        } else if (this.state === 'weapon_blitz') {
          this.sprite.setFrame(this.pickSeqFrame(HERO_V4_FRAMES.weapon_blitz, p));
        } else if (this.state === 'weapon_throw') {
          this.sprite.setFrame(this.pickSeqFrame(HERO_V4_FRAMES.weapon_throw, p));
        } else if (this.state === 'weapon_shoot') {
          this.sprite.setFrame(this.weaponRecoilMs > 0 ? 59 : this.pickSeqFrame(HERO_V4_FRAMES.weapon_shoot, p));
        }
      } else if (this.state === 'weapon_swing_1' || this.state === 'weapon_swing') {
        this.sprite.setFrame(p < 0.24 ? 22 : p < 0.44 ? 46 : p < 0.72 ? 23 : 49);
      } else if (this.state === 'weapon_swing_2') {
        this.sprite.setFrame(p < 0.24 ? 23 : p < 0.5 ? 46 : p < 0.78 ? 22 : 49);
      } else if (this.state === 'weapon_swing_3') {
        this.sprite.setFrame(p < 0.16 ? 19 : p < 0.34 ? 22 : p < 0.5 ? 46 : p < 0.78 ? 23 : 45);
      } else if (this.state === 'weapon_jump') {
        this.sprite.setFrame(p < 0.22 ? 33 : p < 0.48 ? 46 : 23);
      } else if (this.state === 'weapon_blitz') {
        if (this.isV3Hero) {
          this.sprite.setFrame(p < 0.28 ? 62 : 63);
        } else {
          this.sprite.setFrame(p < 0.25 ? 34 : p < 0.55 ? 21 : p < 0.78 ? 37 : 21);
        }
      } else if (this.state === 'weapon_throw') {
        if (this.isV3Hero) {
          this.sprite.setFrame(p < 0.28 ? 60 : 61);
        } else {
          this.sprite.setFrame(p < 0.28 ? 22 : p < 0.58 ? 46 : 17);
        }
      } else if (this.state === 'weapon_shoot') {
        if (this.isV3Hero) {
          this.sprite.setFrame(this.weaponRecoilMs > 0 ? 59 : 58);
        } else {
          this.sprite.setFrame(this.weaponRecoilMs > 0 ? 17 : 16);
        }
      }
    }

    // Keep moving hitbox anchored cleanly to fighter during blitz/air strikes
    if (this.activeHitbox && (this.state === 'blitz' || this.state === 'weapon_blitz' || this.state === 'jump_kick' || this.state === 'weapon_jump')) {
      this.activeHitbox.x = this.worldX + this.activeHitbox.facing * (this.activeHitbox.reachX * 0.52);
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
          this.triggerSquash(1.13, 0.87, 100);
          this.setState('idle', 0);
          if (this.isV2Hero) {
            this.landingCushionMs = 55;
            this.sprite.stop();
            this.sprite.setFrame(32);
          } else {
            this.playAnim('idle', true);
          }
        } else if ((this.state === 'knockdown' || this.state === 'ko') && !this.knockedDownFlat) {
          if (this.knockdownBounces === 0) {
            this.knockdownBounces = 1;
            this.vz = 112;
            this.vx *= 0.45;
            this.sprite.setFrame(HERO_FRAMES.knockdown[0]);
            for (let s = 0; s < 2; s++) {
              const sd = this.scene.add
                .rectangle(
                  Math.round(this.worldX - Math.sign(this.vx || this.facing) * (6 + s * 6)),
                  Math.round(this.groundY - 2),
                  6,
                  3,
                  0xdbe4f5,
                  0.56
                )
                .setDepth(this.groundY - 0.3);
              this.scene.tweens.add({
                targets: sd,
                x: Math.round(sd.x - Math.sign(this.vx || this.facing) * 14),
                alpha: 0,
                duration: 180,
                onComplete: () => sd.destroy()
              });
            }
            this.onGroundImpact?.(this.worldX, this.groundY, true);
          } else {
            this.vz = 0;
            this.knockedDownFlat = true;
            this.sprite.setFrame(HERO_FRAMES.knockdown[0]);
            this.vx = 0;
            this.getUpRiseMs = 150;
            this.onGroundImpact?.(this.worldX, this.groundY, false);
          }
        } else {
          this.vz = 0;
        }
      }
    }

    this.worldX = Math.max(minX, Math.min(maxX, this.worldX));
    this.groundY = Math.max(walkMinY, Math.min(walkMaxY, this.groundY));

    // ---- VELOCITY-COUPLED WALK & SPRINT STRIDE LOCK (Calibrated #167 Sec 3: 74px Danny/Arin, 80px Brian, 1.45x Sprint!) ----
    if (this.sprite?.anims) {
      if ((this.state === 'walk' || this.state === 'sprint') && dtSec > 0.0001) {
        const dx = this.worldX - this.prevWorldX;
        const dy = this.groundY - this.prevGroundY;
        const effSpeed = Math.hypot(dx, dy * 1.35) / dtSec;
        const rawStride = this.def.strideCyclePx ?? this.sizeProfile.strideCyclePx;
        const baseStride =
          this.fighterId === 'brian' ? 80 : this.fighterId === 'danny' || this.fighterId === 'arin' ? 74 : rawStride;
        const stridePx = baseStride * (this.state === 'sprint' ? 1.45 : 1.0);
        this.stridePhase = motion.advanceStride(this.stridePhase, effSpeed * dtSec, stridePx);
        const animFrames = this.sprite.anims.currentAnim?.frames.length || HERO_FRAMES.walk.length;
        const baseFps = this.sprite.anims.currentAnim?.frameRate || 15;
        const targetFps = (effSpeed / Math.max(1, stridePx)) * animFrames;
        const maxScale = this.state === 'sprint' ? 1.45 : 1.4;
        const minScale = this.state === 'sprint' ? 0.65 : 0.55;
        this.sprite.anims.timeScale = Phaser.Math.Clamp(targetFps / baseFps, minScale, maxScale);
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

    // Productized P10 minimal_rim pedestal & facing toe chevron
    if (this.state === 'ko') {
      if (this.pedestalGfx) {
        this.pedestalGfx.clear();
        this.pedestalGfx.setVisible(false);
      }
    } else {
      if (!this.pedestalGfx) {
        this.pedestalGfx = this.scene.add.graphics();
      }
      const pg = this.pedestalGfx;
      pg.clear();
      pg.setVisible(true);
      pg.setDepth(this.groundY - 0.88);
      const col = this.playerIndex === 0 ? 0xffcf44 : 0x48e0f0;
      const movePulse = this.state === 'walk' || this.state === 'sprint' ? 1 + 0.06 * Math.sin(this.scene.time.now * 0.015) : 1;
      const rw = (this.sizeProfile.shadowWidth + 12) * shadowScale * movePulse;
      const rh = (this.sizeProfile.shadowHeight + 5) * shadowScale * movePulse;
      const chevX = rx + this.facing * Math.round(rw * 0.52 + 4);
      pg.lineStyle(1.5, 0x05060e, 0.7);
      pg.strokeEllipse(rx, ry + 2, rw * 0.92, rh * 0.88);
      pg.lineStyle(1, col, 0.65);
      pg.strokeEllipse(rx, ry + 2, rw * 0.84, rh * 0.78);
      pg.lineStyle(1.5, col, 0.9);
      pg.lineBetween(chevX - this.facing * 2, ry - 2, chevX + this.facing * 3, ry + 2);
      pg.lineBetween(chevX + this.facing * 3, ry + 2, chevX - this.facing * 2, ry + 6);
    }

    // Single composed scale pass: P05 squash-stretch -> P14 get-up rise -> P13 very subtle idle breathing
    const ds = this.sizeProfile.displayScale;
    if (this.getUpRiseMs > 0) this.getUpRiseMs = Math.max(0, this.getUpRiseMs - dtMs);

    if (this.squashMs > 0) {
      this.squashMs = Math.max(0, this.squashMs - dtMs);
      const t = this.squashMs / this.squashDurMs;
      this.sprite.setScale(ds * (1 + (this.squashX - 1) * t), ds * (1 + (this.squashY - 1) * t));
    } else if (this.getUpRiseMs > 0 && this.state === 'idle') {
      const u = this.getUpRiseMs / 150;
      this.sprite.setScale(ds * (1 + 0.12 * u), ds * (1 - 0.2 * u));
    } else if (this.state === 'idle' && this.z <= 0 && this.landingCushionMs <= 0) {
      const wave = Math.sin(this.scene.time.now * 0.001 * 3.2 + this.playerIndex * 1.4);
      this.sprite.setScale(ds * (1 - wave * 0.005), ds * (1 + wave * 0.009));
    } else if (this.state !== 'dodge' || this.isV2Hero) {
      if (Math.abs(this.sprite.scaleX - ds) > 0.001 || Math.abs(this.sprite.scaleY - ds) > 0.001) {
        this.sprite.setScale(ds, ds);
      }
    }

    if (this.swapEntryOffsetY < 0) {
      this.swapEntryOffsetY = Math.min(0, this.swapEntryOffsetY + (56 / Math.max(1, this.swapEntryDurMs)) * dtMs);
    }

    // Crisp integer forward/backward lunge scaled for 480x360
    let lungeX = 0;
    if (this.state === 'jab1' || this.state === 'jab2') {
      lungeX = this.facing * 4;
    } else if (this.state === 'finisher') {
      lungeX = this.facing * 7;
    } else if (this.state === 'back_attack') {
      lungeX = p >= 0.14 && p <= 0.76 ? -this.facing * 6 : 0;
    } else if (this.state === 'weapon_swing_1' || this.state === 'weapon_swing') {
      lungeX = Math.round(this.facing * (p < 0.24 ? -3 : 5 * easeOutExpo((p - 0.24) / 0.76)));
    } else if (this.state === 'weapon_swing_2') {
      lungeX = Math.round(this.facing * (p < 0.24 ? -2 : 7 * easeOutExpo((p - 0.24) / 0.76)));
    } else if (this.state === 'weapon_swing_3') {
      lungeX = Math.round(this.facing * (p < 0.32 ? -5 : 10 * easeOutQuart((p - 0.32) / 0.68)));
    }

    const pose = this.sampleMotion(p, dtMs, turned);
    if (pose) {
      // The stride pass restores timeScale every tick. Hold this drawing through hitstop.
      this.sprite.anims.timeScale = 0;
      this.sprite.setFrame(pose.frame);
      lungeX = this.facing * pose.x;
      if (pose.tilt !== undefined) this.sprite.setAngle(pose.tilt * this.facing);
    }

    let superLiftY = 0;
    if (this.state === 'super_special') {
      this.sprite.stop();
      if (this.fighterId === 'danny' && this.scene.textures.exists('super-danny')) {
        if (!this.usingSuperSheet || this.sprite.texture.key !== 'super-danny') {
          this.usingSuperSheet = true;
          this.sprite.setTexture('super-danny', 0);
        }
        const sf =
          p < 0.14 ? 0
            : p < 0.28 ? 1
              : p < 0.42 ? 2
                : p < 0.54 ? 3
                  : p < 0.72 ? 4
                    : p < 0.82 ? 5
                      : p < 0.90 ? 6 : 7;
        this.sprite.setFrame(sf);
        if (p >= 0.24 && p <= 0.48) {
          superLiftY = -Math.round(Math.sin(((p - 0.24) / 0.24) * Math.PI) * 18);
        }
        if (p >= 0.50 && p <= 0.78) {
          lungeX = this.facing * 8;
        }
      } else {
        const fallback = [19, 25, 53, 24, 47, 28];
        this.sprite.setFrame(this.pickSeqFrame(fallback, p));
      }
    }

    const legacyBackFlip = this.state === 'back_attack' && !this.isV2Hero && p >= 0.14 && p <= 0.76;
    const shiftY = this.state === 'jump' || this.state === 'jump_kick'
      ? motion.airShift(this.fighterId, Number(this.sprite.frame.name), this.z)
      : pose?.y ?? 0;
    const visualY = Math.round(this.groundY - this.z + this.swapEntryOffsetY + shiftY + superLiftY);
    this.sprite.setPosition(rx + lungeX, visualY);
    this.sprite.setFlipX(legacyBackFlip ? this.facing === 1 : this.facing === -1);
    this.sprite.setDepth(this.state === 'grapple' || this.state === 'throw' ? this.groundY + 0.35 : this.groundY);

    if (this.state === 'dodge' && this.invulnMs > 0) {
      this.sprite.setAlpha(1);
    } else if (this.invulnMs > 0 && this.state !== 'special_def' && this.state !== 'super_special' && this.state !== 'hurt') {
      this.sprite.setAlpha(Math.floor(this.invulnMs / 55) % 2 === 0 ? 0.55 : 1);
    } else if (this.respawnBlinkMs > 0) {
      this.sprite.setAlpha(Math.floor(this.respawnBlinkMs / 50) % 2 === 0 ? 0.45 : 1);
    } else {
      this.sprite.setAlpha(1);
    }

    // ---- 3-LAYER FRAME-LOCKED WEAPON & FOREGROUND HAND-CLASP RIG (resolveWeaponRigTransform) ----
    const forceHideWeapon =
      !this.weaponSprite ||
      !this.equippedWeapon ||
      this.state === 'back_attack' ||
      this.state === 'super_special' ||
      (this.state === 'weapon_throw' && this.weaponThrowFired);

    if (!forceHideWeapon && this.weaponSprite && this.equippedWeapon) {
      const wDef = ITEM_DEFS[this.equippedWeapon];
      const arch: WeaponGripArchetype = wDef.gripArchetype ?? 'melee_light';
      const slashColor = wDef.slashColor ?? 0x48e0f0;
      const rawFrame = Number(this.sprite.frame?.name);
      const displayedFrame = Number.isFinite(rawFrame) ? rawFrame : 8;

      const inp = this.rigInputScratch;
      inp.heroId = this.fighterId;
      inp.state = this.state;
      inp.frameIdx = displayedFrame;
      inp.progress = p;
      inp.swingAngleDeg = pose?.wrist;
      inp.timeMs = this.scene.time.now;
      inp.facing = this.facing;
      inp.anchorX = rx + lungeX;
      inp.anchorY = Math.round(this.groundY - this.z + shiftY);
      inp.spriteScale = this.sizeProfile.displayScale;
      inp.gripArchetype = arch;
      inp.weaponId = this.equippedWeapon;
      inp.gripX = wDef.gripX;
      inp.gripY = wDef.gripY;
      inp.muzzleX = wDef.muzzleX;
      inp.muzzleY = wDef.muzzleY;
      inp.weaponScale = 1;
      inp.recoilPx = this.weaponRecoilMs > 0 ? (wDef.rangedProfile?.recoilPx ?? 3) : 0;

      const rig = resolveWeaponRigTransform(inp, this.rigOutScratch);
      this.lastMuzzleX = rig.muzzleX;
      this.lastMuzzleY = rig.muzzleY;

      if (rig.visible) {
        const gripX = wDef.gripX ?? (arch === 'ranged_gun' ? 16 : arch === 'thrown_pack' ? 18 : HELD_WEAPONS_SHEET.gripX);
        const gripY = wDef.gripY ?? (arch === 'ranged_gun' ? 38 : arch === 'thrown_pack' ? 44 : HELD_WEAPONS_SHEET.gripY);
        const gripRight = gripX / HELD_WEAPONS_SHEET.frameWidth;
        const gripYNorm = gripY / HELD_WEAPONS_SHEET.frameHeight;

        // Layer 2: Held Weapon (supports behindBody = -0.15 for Arin's heavy shoulder-rest!)
        const idleWeaponSwayY =
          this.state === 'idle' &&
          this.z <= 0 &&
          (displayedFrame === 56 || displayedFrame === 57 || displayedFrame === 58)
            ? Math.round(Math.sin(this.scene.time.now * 0.001 * 3.2 + this.playerIndex * 1.4))
            : 0;
        const weaponY = Math.round(rig.y + this.swapEntryOffsetY + idleWeaponSwayY);
        this.weaponSprite.setVisible(true);
        this.weaponSprite.setOrigin(this.facing === 1 ? gripRight : 1 - gripRight, gripYNorm);
        this.weaponSprite.setFlipX(this.facing === -1);
        this.weaponSprite.setPosition(rig.x, weaponY);
        this.weaponSprite.setAngle(rig.worldAngleDeg);
        this.weaponSprite.setScale(this.sizeProfile.displayScale);
        this.weaponSprite.setAlpha(this.sprite.alpha);
        this.weaponSprite.setDepth(this.groundY + rig.weaponDepthOff);

        const lowAmmo =
          arch === 'ranged_gun'
            ? this.weaponUses > 0 && this.weaponUses <= Math.max(2, Math.ceil((wDef.durability ?? 16) * 0.2))
            : this.weaponUses === 1;
        if (lowAmmo) {
          if (Math.floor(this.scene.time.now / 160) % 2 === 0) {
            this.weaponSprite.setTint(0xffb84d);
          } else {
            this.weaponSprite.clearTint();
          }
        } else {
          this.weaponSprite.clearTint();
        }

        // Layer 3: Foreground Hand/Glove Clasp Overlay locked 1:1 to handle at weapon.depth + 0.1
        if (this.handClaspSprite) {
          if (rig.claspVisible) {
            this.handClaspSprite.setVisible(true);
            this.handClaspSprite.setFrame(rig.claspFrame);
            this.handClaspSprite.setFlipX(this.facing === -1);
            this.handClaspSprite.setPosition(rig.x, weaponY);
            this.handClaspSprite.setAngle(rig.worldAngleDeg);
            this.handClaspSprite.setScale(this.sizeProfile.displayScale);
            this.handClaspSprite.setAlpha(this.sprite.alpha);
            this.handClaspSprite.setDepth(this.weaponSprite.depth + 0.1);
          } else {
            this.handClaspSprite.setVisible(false);
          }
        }

        // Slash arcs & weapon echoes for melee swings / melee blitz / weapon jump
        const isMeleeSwing = arch === 'melee_light' || arch === 'melee_heavy';
        if (!this.slashTrailSpawned) {
          if ((this.state === 'weapon_swing_1' || this.state === 'weapon_swing') && p >= 0.24) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx + lungeX, rig.y, 'forehand', slashColor);
          } else if (this.state === 'weapon_swing_2' && p >= 0.24) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx + lungeX, rig.y, 'backhand', slashColor);
          } else if (this.state === 'weapon_swing_3' && p >= 0.34) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx + lungeX, Math.round(this.groundY - this.z - 52), 'cleave', slashColor);
          } else if (this.state === 'weapon_jump' && p >= 0.16) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx, rig.y, 'jump', slashColor);
          } else if (this.state === 'weapon_blitz' && isMeleeSwing && p >= 0.26) {
            this.slashTrailSpawned = true;
            this.spawnSlashArc(rx, rig.y, 'blitz', slashColor);
          }
        }

        if (
          this.isWeaponAttackState() &&
          this.state !== 'weapon_throw' &&
          this.state !== 'weapon_shoot' &&
          (isMeleeSwing || this.state !== 'weapon_blitz')
        ) {
          if (this.weaponEchoCount === 0 && p >= 0.3) {
            this.weaponEchoCount = 1;
            this.spawnWeaponEcho(rig.x, rig.y, rig.worldAngleDeg, slashColor);
          } else if (this.weaponEchoCount === 1 && p >= 0.48) {
            this.weaponEchoCount = 2;
            this.spawnWeaponEcho(rig.x, rig.y, rig.worldAngleDeg, slashColor);
          }
        }
      } else {
        this.weaponSprite.setVisible(false);
        this.handClaspSprite?.setVisible(false);
      }
    } else {
      this.weaponSprite?.setVisible(false);
      this.handClaspSprite?.setVisible(false);
    }

    // Hold-Special power-up charge ring (visible from 85ms..220ms) + Batch 09 P92 superChargeCue
    const charging = this.specialHoldMs >= 85 && !this.specialChargeTriggered && this.state !== 'ko';
    if (charging) {
      const chargeT = Math.min(1, (this.specialHoldMs - 85) / 135);
      if (!this.chargeRing) {
        this.chargeRing = this.scene.add
          .ellipse(rx, ry + 2, 44, 14, 0xffcf44, 0.16)
          .setStrokeStyle(2, 0xffcf44, 0.92);
      }
      this.chargeRing
        .setVisible(true)
        .setPosition(rx, ry + 2)
        .setScale(1.3 - chargeT * 0.45, 1.25 - chargeT * 0.38)
        .setAlpha(0.45 + chargeT * 0.5)
        .setDepth(this.groundY - 0.72);

      const cueMode = visualFlags.get('superChargeCue');
      if (cueMode !== 'off') {
        this.chargeCueAccumMs += dtMs;
        if (this.chargeCueAccumMs >= 36) {
          this.chargeCueAccumMs = 0;
          if (cueMode === 'converge_ring') {
            for (let i = 0; i < 6; i++) {
              const ang = (i / 6) * Math.PI * 2 + this.scene.time.now * 0.01;
              const sx = Math.round(rx + Math.cos(ang) * (36 - chargeT * 10));
              const sy = Math.round(ry - 34 + Math.sin(ang) * (28 - chargeT * 8));
              const spark = this.scene.add
                .rectangle(sx, sy, 4, 2, i % 2 === 0 ? 0xffcf44 : 0x48e0f0, 0.95)
                .setBlendMode(Phaser.BlendModes.ADD)
                .setDepth(this.groundY + 2);
              this.scene.tweens.add({
                targets: spark,
                x: rx,
                y: ry - 34,
                alpha: 0,
                duration: 120,
                ease: 'Quad.easeIn',
                onComplete: () => spark.destroy()
              });
            }
          } else if (cueMode === 'pillar_build') {
            const col = this.scene.add
              .rectangle(rx, ry - 48, 12 + Math.round(chargeT * 26), 96, chargeT > 0.65 ? 0xffcf44 : 0x48e0f0, 0.24)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(this.groundY - 0.65);
            this.scene.tweens.add({
              targets: col,
              alpha: 0,
              duration: 90,
              onComplete: () => col.destroy()
            });
          }
        }
      }
    } else if (this.chargeRing) {
      this.chargeRing.setVisible(false);
      this.chargeCueAccumMs = 0;
    }

    // Batch 09 P94: heroCapeFlow velocity ribbons & peak attack rim glint
    const capeMode = visualFlags.get('heroCapeFlow');
    if (capeMode === 'velocity_echo' && (this.state === 'sprint' || this.state === 'jump_kick' || this.state === 'blitz' || this.state === 'weapon_blitz')) {
      this.capeFlowAccumMs += dtMs;
      if (this.capeFlowAccumMs >= 42) {
        this.capeFlowAccumMs = 0;
        const rib = this.scene.add
          .rectangle(rx - this.facing * 12, visualY - 38, 18, 8, this.def.accentColor, 0.42)
          .setBlendMode(Phaser.BlendModes.ADD)
          .setDepth(this.groundY - 0.45);
        this.scene.tweens.add({
          targets: rib,
          scaleX: 0.2,
          x: rib.x - this.facing * 16,
          alpha: 0,
          duration: 140,
          onComplete: () => rib.destroy()
        });
      }
    } else if (capeMode === 'hero_rim' && (this.state === 'finisher' || this.state === 'blitz' || this.state === 'weapon_swing_3') && p >= 0.28 && p <= 0.42) {
      this.capeFlowAccumMs += dtMs;
      if (this.capeFlowAccumMs >= 60) {
        this.capeFlowAccumMs = 0;
        const rim = this.scene.add.sprite(this.sprite.x, this.sprite.y, this.sprite.texture.key, this.sprite.frame?.name ?? 0);
        rim.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
        rim.setFlipX(this.sprite.flipX);
        rim.setScale(this.sprite.scaleX * 1.03, this.sprite.scaleY * 1.03);
        rim.setTint(0xffffff);
        rim.setBlendMode(Phaser.BlendModes.ADD);
        rim.setAlpha(0.32);
        rim.setDepth(this.groundY + 0.5);
        this.scene.tweens.add({ targets: rim, alpha: 0, duration: 70, onComplete: () => rim.destroy() });
      }
    } else {
      this.capeFlowAccumMs = 0;
    }

    // Visibly super-powered Encore Groove ground halo, silhouette afterimages & star motes (+ P91 superAuraStyle)
    if (this.encoreBuffMs > 0 && this.state !== 'ko') {
      const auraStyle = visualFlags.get('superAuraStyle');
      if (!this.encoreRing) {
        this.encoreRing = this.scene.add
          .ellipse(rx, ry + 2, 54, 16, 0xffcf44, 0.2)
          .setStrokeStyle(2, 0xffcf44, 0.88);
      }
      const et = this.scene.time.now * 0.008;
      this.encoreRing
        .setVisible(true)
        .setPosition(rx, ry + 2)
        .setScale(0.95 + Math.sin(et) * 0.1, 0.92 + Math.cos(et) * 0.1)
        .setAlpha(0.45 + 0.25 * Math.sin(et * 1.5))
        .setDepth(this.groundY - 0.78);

      this.encoreGhostAccumMs += dtMs;
      if (this.encoreGhostAccumMs >= 85 && this.state !== 'idle') {
        this.encoreGhostAccumMs = 0;
        const eg = this.scene.add.sprite(this.sprite.x, this.sprite.y, this.sprite.texture.key, this.sprite.frame?.name ?? 0);
        eg.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
        eg.setFlipX(this.sprite.flipX);
        eg.setScale(this.sprite.scaleX, this.sprite.scaleY);
        eg.setTint(Math.floor(this.scene.time.now / 90) % 2 === 0 ? 0xffcf44 : 0x48e0f0);
        eg.setAlpha(auraStyle === 'star_sovereign' ? 0.5 : 0.42);
        eg.setDepth(this.groundY - 0.52);
        this.scene.tweens.add({ targets: eg, alpha: 0, duration: 145, onComplete: () => eg.destroy() });
      }

      this.encoreMoteAccumMs += dtMs;
      if (this.encoreMoteAccumMs >= 90) {
        this.encoreMoteAccumMs = 0;
        const mx = rx + Math.round((Math.random() - 0.5) * 38);
        const my = ry - 4 - Math.round(Math.random() * 24);
        const col = Math.random() < 0.55 ? 0xffcf44 : 0xffffff;
        const mote = this.scene.add.rectangle(mx, my, 3, 3, col, 0.95).setBlendMode(Phaser.BlendModes.ADD).setDepth(this.groundY + 1.1);
        this.scene.tweens.add({
          targets: mote,
          y: my - 24,
          alpha: 0,
          duration: 380,
          ease: 'Quad.easeOut',
          onComplete: () => mote.destroy()
        });
        if (auraStyle === 'star_sovereign') {
          for (let s = 0; s < 4; s++) {
            const ang = et * 0.9 + s * (Math.PI * 0.5);
            const st = this.scene.add
              .rectangle(Math.round(rx + Math.cos(ang) * 26), Math.round(visualY - 46 + Math.sin(ang) * 14), 4, 4, s % 2 === 0 ? 0xffcf44 : 0x48e0f0, 0.92)
              .setAngle(45)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setDepth(this.groundY + 1.3);
            this.scene.tweens.add({ targets: st, alpha: 0, scale: 0.4, duration: 120, onComplete: () => st.destroy() });
          }
        } else if (auraStyle === 'flame_stride' && (this.state === 'walk' || this.state === 'sprint')) {
          const streak = this.scene.add
            .rectangle(rx - this.facing * 10, ry, 18, 4, 0xffcf44, 0.85)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(this.groundY - 0.35);
          this.scene.tweens.add({ targets: streak, scaleX: 0.2, y: ry - 10, alpha: 0, duration: 220, onComplete: () => streak.destroy() });
        }
      }
    } else {
      this.encoreMoteAccumMs = 0;
      this.encoreGhostAccumMs = 0;
      if (this.encoreRing) this.encoreRing.setVisible(false);
    }

    // Batch 09 P102: compact_crest underfoot hero 3-pip micro-meter / Encore bar
    const showUnderfootPower = visualFlags.get('heroPowerHud') === 'compact_crest' && this.state !== 'ko';
    if (!showUnderfootPower) {
      for (let i = 0; i < this.underfootPowerPips.length; i++) {
        this.underfootPowerPips[i].setVisible(false);
      }
      if (this.underfootEncoreBar) this.underfootEncoreBar.setVisible(false);
    } else {
      if (this.underfootPowerPips.length === 0) {
        for (let i = 0; i < 3; i++) {
          const pip = this.scene.add
            .rectangle(rx, ry + 7, 7, 2, 0x1a2036, 0.95)
            .setStrokeStyle(1, 0x05060e, 0.95)
            .setDepth(this.groundY + 0.18);
          this.underfootPowerPips.push(pip);
        }
      }
      if (!this.underfootEncoreBar) {
        this.underfootEncoreBar = this.scene.add
          .rectangle(rx - 12, ry + 7, 24, 2, 0xffcf44, 0.98)
          .setOrigin(0, 0.5)
          .setDepth(this.groundY + 0.18);
      }
      if (this.encoreBuffMs > 0) {
        for (let i = 0; i < this.underfootPowerPips.length; i++) {
          this.underfootPowerPips[i].setVisible(false);
        }
        const ew = Math.max(1, Math.round(24 * Math.min(1, this.encoreBuffMs / 8000)));
        this.underfootEncoreBar
          .setVisible(true)
          .setPosition(rx - 12, ry + 7)
          .setSize(ew, 2)
          .setFillStyle(Math.floor(this.scene.time.now / 120) % 2 === 0 ? 0xffcf44 : 0x48e0f0, 0.98)
          .setDepth(this.groundY + 0.18);
      } else {
        this.underfootEncoreBar.setVisible(false);
        const fullReady = this.hudSuperRatio >= this.hudSuperThreshold;
        const pulse = Math.floor(this.scene.time.now / 180) % 2 === 0;
        for (let i = 0; i < this.underfootPowerPips.length; i++) {
          const pip = this.underfootPowerPips[i];
          const lit = this.hudSuperRatio >= (i + 1) / 3 - 0.001;
          pip
            .setVisible(true)
            .setPosition(rx - 9 + i * 9, ry + 7)
            .setFillStyle(fullReady ? (pulse ? 0xffcf44 : 0xffffff) : lit ? 0x48e0f0 : 0x1a2036, 0.96)
            .setDepth(this.groundY + 0.18);
        }
      }
    }

    // ---- PERSISTENT CORVID SPIRIT AURA (Generic for ALL heroes #1-#6!) ----
    const auraOn = sessionStore.getTeamModifiers().corvidAura && this.state !== 'ko';
    this.corvidRing.setVisible(auraOn);
    if (auraOn) {
      const piPerf = false;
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
          this.state === 'walk' ||
          this.state === 'sprint' ||
          this.state === 'dodge' ||
          this.state === 'blitz' ||
          this.state === 'weapon_blitz' ||
          this.state === 'finisher' ||
          this.state === 'weapon_swing_3'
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
    for (let i = 0; i < this.activeCasings.length; i++) {
      this.activeCasings[i].sprite.destroy();
    }
    this.activeCasings.length = 0;
    this.sprite.destroy();
    this.shadow.destroy();
    this.pedestalGfx?.destroy();
    this.pedestalGfx = null;
    this.chargeRing?.destroy();
    this.chargeRing = null;
    this.encoreRing?.destroy();
    this.encoreRing = null;
    for (let i = 0; i < this.underfootPowerPips.length; i++) {
      this.underfootPowerPips[i].destroy();
    }
    this.underfootPowerPips.length = 0;
    this.underfootEncoreBar?.destroy();
    this.underfootEncoreBar = null;
    this.corvidRing.destroy();
    for (let i = 0; i < this.corvidFeathers.length; i++) {
      this.corvidFeathers[i].destroy();
    }
    this.weaponSprite?.destroy();
    this.handClaspSprite?.destroy();
  }
}
