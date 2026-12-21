import Phaser from 'phaser';
import { fmSynth } from '../audio/fmSynth';
import { FIGHTER_MAP } from '../data/characters';
import { resolveEntitySize } from '../data/entitySizes';
import { HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import { ProjectileEntity } from '../entities/Projectile';
import type { FighterId } from '../types/game';
import type { CombatSystem } from './CombatSystem';
import { sessionStore } from './SessionStore';
import { visualFlags } from './VisualFlags';

/**
 * Drive-By Tag Assist Strike System (v2.0 — gated by `teamAssist`).
 *
 * Summons a living benched partner for an invulnerable ~560ms cameo attack without
 * forcing a full character swap:
 *  - Danny: GLAM STAR BURST (3-way golden star fan behind hero, breaks guards)
 *  - Brian: SHADOW KUNAI FAN (blinks behind nearest enemy & slashes them TOWARD hero!)
 *  - Arin : GRUMP RAGE UPPERCUT (sky-drops ahead with seismic pop-up shockwave!)
 */

export const ASSIST_COOLDOWN_MS = 8000;

export interface TeamAssistCallbacks {
  getWalkBounds: () => { minX: number; maxX: number; minY: number; maxY: number };
  getNextLivingTeammate: (playerIndex: 0 | 1, current: FighterId) => FighterId | null;
  spawnProjectile: (proj: ProjectileEntity, armorDamage?: number) => void;
  onEnemyHit: (enemy: EnemyEntity, killed: boolean, playerIndex: 0 | 1) => void;
  onArmorBreak: (enemy: EnemyEntity, playerIndex: 0 | 1) => void;
  onComboHit: (playerIndex: 0 | 1) => void;
  onPlayerHitEvent: (playerIndex: 0 | 1, kind: 'lightHit' | 'heavyHit' | 'specialEvent') => void;
  onHitstop: (ms: number) => void;
  onShake: (intensity: number, durationMs: number) => void;
  onPopup: (text: string, x: number, y: number, color: number) => void;
  onBanter: (assistId: FighterId) => void;
}

interface ActiveAssist {
  playerIndex: 0 | 1;
  assistId: FighterId;
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
  shadowBaseScaleX: number;
  shadowBaseScaleY: number;
  worldX: number;
  groundY: number;
  z: number;
  vz: number;
  facing: 1 | -1;
  elapsedMs: number;
  durationMs: number;
  strikeDone: boolean;
  done: boolean;
}

export class TeamAssistSystem {
  private readonly scene: Phaser.Scene;
  private readonly combat: CombatSystem;
  private readonly cb: TeamAssistCallbacks;
  private readonly active: ActiveAssist[] = [];

  constructor(scene: Phaser.Scene, combat: CombatSystem, cb: TeamAssistCallbacks) {
    this.scene = scene;
    this.combat = combat;
    this.cb = cb;
  }

  public trySummon(fighter: FighterEntity, enemies: EnemyEntity[]): boolean {
    if (!true) return false;
    if (fighter.assistCooldownMs > 0) return false;
    if (fighter.state === 'ko' || fighter.state === 'knockdown' || fighter.state === 'victory') return false;
    if (this.active.some((a) => a.playerIndex === fighter.playerIndex && !a.done)) return false;

    const assistId = this.cb.getNextLivingTeammate(fighter.playerIndex, fighter.fighterId);
    if (!assistId) return false;

    const def = FIGHTER_MAP[assistId];
    const size = resolveEntitySize(def);
    const bounds = this.cb.getWalkBounds();
    const clampX = (x: number) => Math.max(bounds.minX, Math.min(bounds.maxX, x));
    const clampY = (y: number) => Math.max(bounds.minY, Math.min(bounds.maxY, y));

    let spawnX = clampX(fighter.worldX - fighter.facing * 34);
    let spawnY = clampY(fighter.groundY);
    let spawnZ = 0;
    let vz = 0;
    let facing: 1 | -1 = fighter.facing;
    let durationMs = 560;

    if (assistId === 'brian') {
      // Blink behind the nearest living grounded enemy within 260px so Brian knocks them back INTO the player's combo!
      let nearest: EnemyEntity | null = null;
      let bestDist = 260;
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (
          e.dead ||
          e.state === 'dying' ||
          e.state === 'teleport' ||
          e.state === 'knockdown' ||
          e.state === 'thrown' ||
          e.state === 'enter'
        ) {
          continue;
        }
        const d = Math.hypot(e.worldX - fighter.worldX, (e.groundY - fighter.groundY) * 1.35);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (nearest) {
        const sideFromHero: 1 | -1 = nearest.worldX >= fighter.worldX ? 1 : -1;
        spawnX = clampX(nearest.worldX + sideFromHero * 36);
        spawnY = clampY(nearest.groundY);
        facing = sideFromHero === 1 ? -1 : 1; // Face back toward the hero!
      } else {
        spawnX = clampX(fighter.worldX + fighter.facing * 104);
        facing = fighter.facing;
      }
      durationMs = 540;
    } else if (assistId === 'arin') {
      // Sky-drop ahead of the hero for a seismic Grump Rage uppercut slam!
      spawnX = clampX(fighter.worldX + fighter.facing * 52);
      spawnY = clampY(fighter.groundY);
      spawnZ = 140;
      vz = -720;
      facing = fighter.facing;
      durationMs = 590;
    }

    fighter.assistCooldownMs = ASSIST_COOLDOWN_MS;
    fmSynth.sfx('assist_call');
    this.combat.spawnFx(
      assistId === 'brian' ? 'smoke' : 'swap_warp',
      spawnX,
      Math.round(spawnY - spawnZ - 38),
      false,
      def.accentColor,
      spawnY + 8
    );
    this.cb.onPopup(`${def.shortName} ASSIST!`, spawnX, spawnY - 90, def.accentColor);
    if (Math.random() < 0.45) {
      this.cb.onBanter(assistId);
    }

    let shadow: Phaser.GameObjects.Image | Phaser.GameObjects.Ellipse;
    let shadowBaseScaleX = 1;
    let shadowBaseScaleY = 1;
    if (this.scene.textures.exists('shadow-soft')) {
      shadow = this.scene.add.image(Math.round(spawnX), Math.round(spawnY + 2), 'shadow-soft');
      shadowBaseScaleX = (size.shadowWidth + 6) / 64;
      shadowBaseScaleY = (size.shadowHeight + 4) / 24;
      shadow.setScale(shadowBaseScaleX, shadowBaseScaleY);
    } else {
      shadow = this.scene.add.ellipse(
        Math.round(spawnX),
        Math.round(spawnY + 2),
        size.shadowWidth,
        size.shadowHeight,
        0x05050a,
        0.54
      );
    }
    shadow.setDepth(spawnY - 1);

    const initFrame =
      assistId === 'arin' ? HERO_FRAMES.jump[1] : assistId === 'brian' ? HERO_FRAMES.blitz[1] : HERO_FRAMES.special_off[0];
    const sprite = this.scene.add.sprite(Math.round(spawnX), Math.round(spawnY - spawnZ), def.textureKey, initFrame);
    sprite.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
    sprite.setScale(size.displayScale);
    sprite.setFlipX(facing === -1);
    sprite.setDepth(spawnY + 0.5);

    const animKey =
      assistId === 'danny'
        ? `${def.textureKey}:special_off`
        : assistId === 'brian'
          ? `${def.textureKey}:finisher`
          : `${def.textureKey}:jump`;
    if (this.scene.anims.exists(animKey)) {
      sprite.play(animKey, false);
    }

    // Productized P24: dash-in ghosts
    for (let g = 0; g < 3; g++) {
      const ghost = this.scene.add.sprite(
        Math.round(spawnX - facing * (12 + g * 16)),
        Math.round(spawnY - spawnZ),
        def.textureKey,
        initFrame
      );
      ghost.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
      ghost.setScale(size.displayScale);
      ghost.setFlipX(facing === -1);
      ghost.setTint(def.accentColor);
      ghost.setAlpha(0.55 - g * 0.12);
      ghost.setDepth(spawnY - 0.2);
      this.scene.tweens.add({
        targets: ghost,
        x: Math.round(spawnX),
        alpha: 0,
        duration: 160 + g * 35,
        ease: 'Quad.easeOut',
        onComplete: () => ghost.destroy()
      });
    }

    // Visual Pitch P46: assistCallFlash
    const assistFlash = visualFlags.get('assistCallFlash');
    if (assistFlash === 'accent_beam') {
      const beamOuter = this.scene.add
        .rectangle(Math.round(spawnX), Math.round(spawnY - 62), 26, 130, def.accentColor, 0.56)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(spawnY + 6);
      const beamCore = this.scene.add
        .rectangle(Math.round(spawnX), Math.round(spawnY - 62), 8, 130, 0xffffff, 0.78)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(spawnY + 6.5);
      const ring = this.scene.add
        .ellipse(Math.round(spawnX), Math.round(spawnY + 1), 36, 12, 0x000000, 0)
        .setStrokeStyle(2, def.accentColor, 0.9)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(spawnY - 0.4);
      this.scene.tweens.add({
        targets: [beamOuter, beamCore],
        scaleX: 0.08,
        alpha: 0,
        duration: 220,
        ease: 'Quad.easeOut',
        onComplete: () => {
          beamOuter.destroy();
          beamCore.destroy();
        }
      });
      this.scene.tweens.add({
        targets: ring,
        scaleX: 1.75,
        scaleY: 1.75,
        alpha: 0,
        duration: 240,
        ease: 'Quad.easeOut',
        onComplete: () => ring.destroy()
      });
    } else if (assistFlash === 'twin_echo') {
      for (let e = 0; e < 2; e++) {
        const echo = this.scene.add.sprite(
          Math.round(spawnX - facing * (14 + e * 14)),
          Math.round(spawnY - spawnZ - (10 + e * 14)),
          def.textureKey,
          initFrame
        );
        echo.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
        echo.setScale(size.displayScale * (1 + e * 0.06));
        echo.setFlipX(facing === -1);
        echo.setTint(e === 0 ? def.accentColor : 0xffffff);
        echo.setAlpha(0.58 - e * 0.14);
        echo.setBlendMode(Phaser.BlendModes.ADD);
        echo.setDepth(spawnY - 0.35);
        this.scene.tweens.add({
          targets: echo,
          y: echo.y - 12,
          alpha: 0,
          duration: 260,
          ease: 'Quad.easeOut',
          onComplete: () => echo.destroy()
        });
      }
    }

    this.active.push({
      playerIndex: fighter.playerIndex,
      assistId,
      sprite,
      shadow,
      shadowBaseScaleX,
      shadowBaseScaleY,
      worldX: spawnX,
      groundY: spawnY,
      z: spawnZ,
      vz,
      facing,
      elapsedMs: 0,
      durationMs,
      strikeDone: false,
      done: false
    });
    return true;
  }

  private strikeEnemyArea(
    assist: ActiveAssist,
    enemies: EnemyEntity[],
    centerX: number,
    reachX: number,
    depthY: number,
    baseDmg: number,
    armorDmg: number,
    launchPopVz: number
  ): void {
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;
    const dmg = Math.max(1, Math.round(baseDmg * dmgScale));
    let anyHit = false;

    for (let i = 0; i < enemies.length; i++) {
      const en = enemies[i];
      if (en.dead || en.state === 'dying' || en.state === 'teleport') continue;
      if (en.state === 'knockdown' && en.wallBounceJuggleWindowMs <= 0) continue;
      const sp = en.sizeProfile;
      if (Math.abs(en.worldX - centerX) <= reachX * 0.5 + sp.hurtboxRadiusX && Math.abs(en.groundY - assist.groundY) <= depthY + sp.hurtboxDepthY * 0.5) {
        anyHit = true;
        const hitDir: 1 | -1 =
          assist.assistId === 'brian' ? assist.facing : en.worldX >= assist.worldX ? 1 : -1;
        const res = en.takeDamage(dmg, hitDir, true, true, armorDmg);
        const fxY = en.groundY + sp.hitFxOffsetY;
        const popY = en.groundY - sp.popupOffsetY;

        if (!res.killed && launchPopVz > 0 && en.state === 'knockdown') {
          en.vz = Math.max(en.vz, launchPopVz);
          en.vx = hitDir * (assist.assistId === 'brian' ? 120 : 62);
          en.wallBounceJuggleWindowMs = 650;
          en.wallJuggleCount = 0;
        }

        this.combat.spawnFx('hit_heavy', en.worldX, fxY, hitDir === -1, FIGHTER_MAP[assist.assistId].accentColor, en.groundY + 9, sp.hitFlashScale);
        this.combat.spawnImpactSparks(en.worldX, fxY, hitDir, FIGHTER_MAP[assist.assistId].accentColor, 6, true);
        this.combat.showDamageNumber(dmg, en.worldX, fxY - 12, true);
        this.cb.onComboHit(assist.playerIndex);

        if (res.armorBroken) {
          fmSynth.sfx('armor_break');
          if (true) {
            this.cb.onPopup('ARMOR BREAK!', en.worldX, popY, 0xfacc15);
          }
          this.cb.onArmorBreak(en, assist.playerIndex);
          this.cb.onPlayerHitEvent(assist.playerIndex, 'specialEvent');
        } else if (res.armored || res.poiseCounter) {
          fmSynth.sfx('armor_absorb');
          if (true) {
            this.cb.onPopup(res.poiseCounter ? 'POISE!' : 'ARMOR!', en.worldX, popY, res.poiseCounter ? 0xfacc15 : 0xf59e0b);
          }
        } else {
          this.cb.onPlayerHitEvent(assist.playerIndex, 'heavyHit');
        }

        if (res.killed) {
          this.combat.awardScoreAndCheck1Up(assist.playerIndex, en.def.scoreValue, en.worldX, en.groundY - 96);
          fmSynth.sfx('ko_groan');
        }
        this.cb.onEnemyHit(en, res.killed, assist.playerIndex);
      }
    }

    if (anyHit) {
      this.cb.onHitstop(56);
    }
  }

  private executeStrike(assist: ActiveAssist, enemies: EnemyEntity[]): void {
    const bounds = this.cb.getWalkBounds();
    const clampY = (y: number) => Math.max(bounds.minY, Math.min(bounds.maxY, y));
    const dmgScale = sessionStore.getTeamModifiers().damageMultiplier;

    if (assist.assistId === 'danny') {
      // 3-way golden glam Star Burst fan!
      fmSynth.sfx('special');
      this.combat.spawnFx('star_burst', assist.worldX + assist.facing * 20, assist.groundY - 40, assist.facing === -1, 0xffe066, assist.groundY + 8);
      const offsets = [-22, 0, 22];
      const dmg = Math.max(1, Math.round(14 * dmgScale));
      for (const oy of offsets) {
        this.cb.spawnProjectile(
          new ProjectileEntity(
            this.scene,
            'player',
            'star_blast',
            assist.playerIndex,
            assist.worldX + assist.facing * 24,
            clampY(assist.groundY + oy),
            40,
            assist.facing,
            dmg
          ),
          1
        );
      }
    } else if (assist.assistId === 'brian') {
      // Back-blink kunai fan slash pushing enemies toward the active player!
      fmSynth.sfx('weapon_cleave');
      this.combat.spawnFx('death_glare', assist.worldX + assist.facing * 22, assist.groundY - 40, assist.facing === -1, 0xe63946, assist.groundY + 8);
      this.strikeEnemyArea(assist, enemies, assist.worldX + assist.facing * 32, 82, 30, 24, 2, 200);
      this.cb.spawnProjectile(
        new ProjectileEntity(
          this.scene,
          'player',
          'kunai',
          assist.playerIndex,
          assist.worldX + assist.facing * 20,
          assist.groundY,
          40,
          assist.facing,
          Math.max(1, Math.round(16 * dmgScale))
        )
      );
    } else {
      // Arin sky-drop Grump Rage uppercut slam launching nearby foes upward!
      fmSynth.sfx('boss_slam');
      this.cb.onShake(3.2, 150);
      this.combat.spawnFx('rage_ring', assist.worldX, assist.groundY - 22, false, 0xf59e0b, assist.groundY + 9);
      this.combat.spawnFx('shock_ring', assist.worldX, assist.groundY - 8, false, 0xffcf44, assist.groundY + 7);
      const vicKey = `${FIGHTER_MAP.arin.textureKey}:victory`;
      if (this.scene.anims.exists(vicKey)) assist.sprite.play(vicKey, false);
      this.strikeEnemyArea(assist, enemies, assist.worldX, 92, 38, 28, 3, 265);
    }
  }

  public update(dtSec: number, dtMs: number, enemies: EnemyEntity[]): void {
    if (this.active.length === 0) return;

    for (let i = 0; i < this.active.length; i++) {
      const a = this.active[i];
      if (a.done) continue;
      a.elapsedMs += dtMs;

      if (a.z > 0) {
        a.z = Math.max(0, a.z + a.vz * dtSec);
      }

      if (!a.strikeDone) {
        if ((a.assistId === 'arin' && a.z <= 0) || (a.assistId !== 'arin' && a.elapsedMs >= 135)) {
          a.strikeDone = true;
          this.executeStrike(a, enemies);
        }
      }

      // Smooth fade-out during final 140ms
      const rem = a.durationMs - a.elapsedMs;
      if (rem < 140) {
        a.sprite.setAlpha(Math.max(0, rem / 140));
        a.shadow.setAlpha(Math.max(0, (rem / 140) * 0.6));
      }

      const rx = Math.round(a.worldX);
      const ry = Math.round(a.groundY);
      const sc = Math.max(0.45, 1 - a.z / 165);
      a.shadow.setPosition(rx, ry + 2);
      a.shadow.setScale(a.shadowBaseScaleX * sc, a.shadowBaseScaleY * sc);
      a.shadow.setDepth(a.groundY - 1);
      a.sprite.setPosition(rx, Math.round(a.groundY - a.z));
      a.sprite.setDepth(a.groundY + 0.5);

      if (a.elapsedMs >= a.durationMs) {
        const def = FIGHTER_MAP[a.assistId];
        const exitGhost = this.scene.add.sprite(rx, Math.round(ry - a.z), def.textureKey, a.sprite.frame?.name ?? HERO_FRAMES.jump[0]);
        exitGhost.setOrigin(0.5, HERO_SHEET.footAnchorY / HERO_SHEET.frameHeight);
        exitGhost.setScale(a.sprite.scaleX, a.sprite.scaleY);
        exitGhost.setFlipX(a.facing === -1);
        exitGhost.setTint(def.accentColor);
        exitGhost.setAlpha(0.72);
        exitGhost.setDepth(a.groundY + 1);
        this.scene.tweens.add({
          targets: exitGhost,
          x: Math.round(rx - a.facing * 26),
          y: Math.round(ry - a.z - 52),
          alpha: 0,
          duration: 210,
          ease: 'Quad.easeOut',
          onComplete: () => exitGhost.destroy()
        });
        this.combat.spawnFx(
          a.assistId === 'brian' ? 'smoke' : 'swap_warp',
          rx,
          Math.round(ry - 38),
          false,
          def.accentColor,
          a.groundY + 8
        );
        a.sprite.destroy();
        a.shadow.destroy();
        a.done = true;
      }
    }

    let write = 0;
    for (let i = 0; i < this.active.length; i++) {
      if (!this.active[i].done) this.active[write++] = this.active[i];
    }
    this.active.length = write;
  }

  public destroy(): void {
    for (let i = 0; i < this.active.length; i++) {
      this.active[i].sprite.destroy();
      this.active[i].shadow.destroy();
    }
    this.active.length = 0;
  }
}
