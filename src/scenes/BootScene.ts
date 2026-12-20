import Phaser from 'phaser';
import { CENTER_X, CENTER_Y, FONT_MED, FONT_SMALL } from '../config/display';
import { ROSTER_SLOTS } from '../data/characters';
import { ENEMY_DEFS } from '../data/enemies';
import { resolveEntitySize } from '../data/entitySizes';
import {
  BIKER_FRAMES,
  BIKER_SHEET,
  BOSS_EXTENDED_FRAMES,
  CORVID_ELDER_FRAMES,
  CORVID_ELDER_SHEET,
  CORVID_FX_SHEET,
  CORVID_SANCTUARY_FRAMES,
  CORVID_SANCTUARY_SHEET,
  CORVID_SHEET,
  ENEMY_EXTENDED_FRAMES,
  ENEMY_FRAMES,
  FX_FRAMES,
  FX_SHEET,
  FX_WEAPON_ANIMS,
  FX_WEAPONS_SHEET,
  GO_ARROW_SHEET,
  HAND_CLASPS_SHEET,
  HELD_WEAPONS_SHEET,
  HERO_FRAMES,
  HERO_PORTRAIT_ANIM_SHEET,
  HERO_SHEET,
  HERO_V2_FRAMES,
  HERO_V3_FRAMES,
  ITEMS_SHEET,
  PROPS_SHEET,
  RACE_BIKES_SHEET,
  RACE_HAZARDS_SHEET,
  SEAGULL_SHEET
} from '../data/spriteFrames';
import { sessionStore } from '../systems/SessionStore';
import { applyRetroCameraFilters } from '../systems/CameraEffects';
import { launchStage } from '../systems/StageRouter';
import type { FighterId } from '../types/game';

declare global {
  interface Window {
    __SOG_INLINE_ASSETS__?: Record<string, { mime: string; b64: string }>;
  }
}

const blobUrlCache = new Map<string, string>();

function resolveAsset(path: string): string {
  const inline = window.__SOG_INLINE_ASSETS__?.[path];
  if (!inline) return path;
  const cached = blobUrlCache.get(path);
  if (cached) return cached;
  const bin = atob(inline.b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const url = URL.createObjectURL(new Blob([bytes], { type: inline.mime }));
  blobUrlCache.set(path, url);
  return url;
}

function releaseInlineAssets(): void {
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
  if (typeof window !== 'undefined' && window.__SOG_INLINE_ASSETS__) {
    delete window.__SOG_INLINE_ASSETS__;
  }
}

const PORTRAIT_IDS = [
  'danny',
  'brian',
  'arin',
  'jk',
  'boss_cone',
  'boss_sven',
  'boss_baki',
  'boss_yujiro',
  'corvid_elder'
] as const;

const BOSS_ELDER_ANIM_PORTRAIT_KEYS = [
  'portrait-boss-conehead-anim',
  'portrait-boss-sven-anim',
  'portrait-boss-baki-anim',
  'portrait-boss-yujiro-anim',
  'portrait-boss-jk-anim',
  'portrait-corvid-elder-anim'
] as const;

const KEY_ART_KEYS = [
  'title-bg',
  'ending-birthday',
  'bg-corvid-sanctuary',
  'world-map-bg',
  'cutscene-intro',
  'cutscene-berlin',
  'cutscene-baki',
  'cutscene-fantasy'
] as const;

const STAGE_PARALLAX_KEYS = [
  // Layer 0 Skies (768x156)
  'sky-glasgow-night',
  'sky-glasgow-rift',
  'sky-berlin-night',
  'sky-berlin-underground',
  'sky-rift-highway',
  'sky-fantasy-meadow',
  'sky-fantasy-clouds',
  'sky-fantasy-storm',
  // Layer 1 Far Landmarks (768x164 & 768x120 train)
  'far-glasgow-skyline',
  'far-berlin-skyline',
  'far-berlin-ubahn-train',
  'far-baki-crowd',
  'far-fantasy-castle',
  'far-fantasy-islands',
  'far-fantasy-spires',
  // Layer 2 Midground Architecture (960x166 RGBA)
  'mid-glasgow-street',
  'mid-glasgow-subway',
  'mid-glasgow-docks',
  'mid-berlin-street',
  'mid-berlin-ubahn',
  'mid-baki-arena',
  'mid-fantasy-zelda',
  'mid-fantasy-airship',
  'mid-fantasy-throne',
  // Layer 3 Seamless Roads (256x150 / 256x158 RGB) + W3-R Vertical Spire Corridor (320x256 RGB & 96x256 RGBA)
  'road-glasgow',
  'road-subway',
  'road-docks',
  'road-berlin',
  'road-ubahn',
  'road-baki-arena',
  'road-rift-highway',
  'road-zelda',
  'road-airship',
  'road-spire-ascent',
  'wall-spire-ascent',
  'road-throne',
  // Layer 4 Sparse Foreground Parallax (960x360 RGBA)
  'fg-glasgow-street',
  'fg-glasgow-docks',
  'fg-berlin-urban',
  'fg-fantasy-ruins',
  'fg-fantasy-airship',
  'fg-fantasy-throne'
] as const;

export class BootScene extends Phaser.Scene {
  private failedAssets = new Set<string>();

  constructor() {
    super({ key: 'BootScene' });
  }

  public preload(): void {
    this.failedAssets.clear();
    const barW = 240;
    const barH = 18;
    const border = this.add.rectangle(CENTER_X, CENTER_Y, barW, barH, 0x0b0c14);
    border.setStrokeStyle(2, 0xf5b942);
    const fill = this.add.rectangle(CENTER_X - barW / 2 + 4, CENTER_Y, 0, barH - 6, 0x48c9d6).setOrigin(0, 0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => {
      fill.width = Math.round((barW - 8) * v);
    });
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      // Animated portraits have static fallbacks, and foreground art is optional.
      if ((file.key.startsWith('portrait-') && file.key.endsWith('-anim')) || file.key.startsWith('fg-')) {
        console.warn(`[BootScene] Optional art unavailable: ${file.key}`);
      } else {
        this.failedAssets.add(file.key);
      }
    });

    // Key art, cutscenes, world map & sanctuary (480x360 / 480x168)
    for (const k of KEY_ART_KEYS) {
      this.load.image(k, resolveAsset(`assets/art/${k}.png`));
    }

    // All 9 static portraits (96x96) & HUD icons (36x36)
    for (const id of PORTRAIT_IDS) {
      this.load.image(`portrait-${id}`, resolveAsset(`assets/art/portrait-${id}.png`));
      this.load.image(`hud-${id}`, resolveAsset(`assets/art/hud-${id}.png`));
    }

    // 6 3-frame animated Boss & Elder Corvid portraits (288x96 = 3x 96x96)
    for (const animKey of BOSS_ELDER_ANIM_PORTRAIT_KEYS) {
      this.load.spritesheet(animKey, resolveAsset(`assets/art/${animKey}.png`), {
        frameWidth: HERO_PORTRAIT_ANIM_SHEET.frameWidth,
        frameHeight: HERO_PORTRAIT_ANIM_SHEET.frameHeight
      });
    }

    // Multi-layer 5-band stage parallax & Rift Highway textures
    for (const k of STAGE_PARALLAX_KEYS) {
      this.load.image(k, resolveAsset(`assets/art/${k}.png`));
    }

    // Dynamic unlocked hero spritesheets (120x120: 32f v1.2 or 56f v2.0 HD auto-detected!) + 3-frame animated portraits
    const unlockedHeroes = ROSTER_SLOTS.filter((slot) => slot.unlocked);
    for (const slot of unlockedHeroes) {
      const size = resolveEntitySize(slot);
      this.load.spritesheet(slot.textureKey, resolveAsset(`assets/sprites/${slot.textureKey}.png`), {
        frameWidth: size.frameWidth || HERO_SHEET.frameWidth,
        frameHeight: size.frameHeight || HERO_SHEET.frameHeight
      });
      const animPortraitKey = slot.portraitAnimKey ?? `portrait-${slot.id}-anim`;
      this.load.spritesheet(animPortraitKey, resolveAsset(`assets/art/${animPortraitKey}.png`), {
        frameWidth: HERO_PORTRAIT_ANIM_SHEET.frameWidth,
        frameHeight: HERO_PORTRAIT_ANIM_SHEET.frameHeight
      });
    }

    // All 14 Enemy & Boss sheets sized via unified EntitySizeProfile (120 / 144 / 160 / 208)
    for (const def of Object.values(ENEMY_DEFS)) {
      const size = resolveEntitySize(def);
      this.load.spritesheet(def.textureKey, resolveAsset(`assets/sprites/${def.textureKey}.png`), {
        frameWidth: size.frameWidth,
        frameHeight: size.frameHeight
      });
    }

    // Mounted Biker / Scooter / War-Boar sheets (144x120, 4 poses)
    for (const bk of ['biker-glasgow', 'biker-berlin', 'biker-fantasy']) {
      this.load.spritesheet(bk, resolveAsset(`assets/sprites/${bk}.png`), {
        frameWidth: BIKER_SHEET.frameWidth,
        frameHeight: BIKER_SHEET.frameHeight
      });
    }

    // Cohesive modern-retro world assets (props, items, held weapons, FX, birds, sanctuary, race, GO arrow)
    this.load.spritesheet('props', resolveAsset('assets/sprites/props.png'), {
      frameWidth: PROPS_SHEET.frameWidth,
      frameHeight: PROPS_SHEET.frameHeight
    });
    this.load.spritesheet('items', resolveAsset('assets/sprites/items.png'), {
      frameWidth: ITEMS_SHEET.frameWidth,
      frameHeight: ITEMS_SHEET.frameHeight
    });
    this.load.spritesheet('held-weapons', resolveAsset('assets/sprites/held-weapons.png'), {
      frameWidth: HELD_WEAPONS_SHEET.frameWidth,
      frameHeight: HELD_WEAPONS_SHEET.frameHeight
    });
    this.load.spritesheet('hand-clasps', resolveAsset('assets/sprites/hand-clasps.png'), {
      frameWidth: HAND_CLASPS_SHEET.frameWidth,
      frameHeight: HAND_CLASPS_SHEET.frameHeight
    });
    this.load.spritesheet('fx-weapons', resolveAsset('assets/sprites/fx-weapons.png'), {
      frameWidth: FX_WEAPONS_SHEET.frameWidth,
      frameHeight: FX_WEAPONS_SHEET.frameHeight
    });
    this.load.spritesheet('fx', resolveAsset('assets/sprites/fx.png'), {
      frameWidth: FX_SHEET.frameWidth,
      frameHeight: FX_SHEET.frameHeight
    });
    this.load.spritesheet('seagull', resolveAsset('assets/sprites/seagull.png'), {
      frameWidth: SEAGULL_SHEET.frameWidth,
      frameHeight: SEAGULL_SHEET.frameHeight
    });
    this.load.spritesheet('corvid', resolveAsset('assets/sprites/corvid.png'), {
      frameWidth: CORVID_SHEET.frameWidth,
      frameHeight: CORVID_SHEET.frameHeight
    });
    this.load.spritesheet('corvid-sanctuary', resolveAsset('assets/sprites/corvid-sanctuary.png'), {
      frameWidth: CORVID_SANCTUARY_SHEET.frameWidth,
      frameHeight: CORVID_SANCTUARY_SHEET.frameHeight
    });
    this.load.spritesheet('corvid-elder', resolveAsset('assets/sprites/corvid-elder.png'), {
      frameWidth: CORVID_ELDER_SHEET.frameWidth,
      frameHeight: CORVID_ELDER_SHEET.frameHeight
    });
    this.load.spritesheet('corvid-fx', resolveAsset('assets/sprites/corvid-fx.png'), {
      frameWidth: CORVID_FX_SHEET.frameWidth,
      frameHeight: CORVID_FX_SHEET.frameHeight
    });
    this.load.spritesheet('race-bikes', resolveAsset('assets/sprites/race-bikes.png'), {
      frameWidth: RACE_BIKES_SHEET.frameWidth,
      frameHeight: RACE_BIKES_SHEET.frameHeight
    });
    this.load.spritesheet('race-hazards', resolveAsset('assets/sprites/race-hazards.png'), {
      frameWidth: RACE_HAZARDS_SHEET.frameWidth,
      frameHeight: RACE_HAZARDS_SHEET.frameHeight
    });
    this.load.spritesheet('vertical-bikes', resolveAsset('assets/sprites/vertical-bikes.png'), {
      frameWidth: 64,
      frameHeight: 64
    });
    this.load.spritesheet('vertical-hazards', resolveAsset('assets/sprites/vertical-hazards.png'), {
      frameWidth: 96,
      frameHeight: 96
    });
    this.load.spritesheet('go-arrow', resolveAsset('assets/sprites/go-arrow.png'), {
      frameWidth: GO_ARROW_SHEET.frameWidth,
      frameHeight: GO_ARROW_SHEET.frameHeight
    });

    // Dual integer BMFonts: native 8px ('arcade') + native 12px ('arcade12')
    this.load.bitmapFont(
      FONT_SMALL,
      resolveAsset('assets/font/arcade-font.png'),
      resolveAsset('assets/font/arcade-font.xml')
    );
    this.load.bitmapFont(
      FONT_MED,
      resolveAsset('assets/font/arcade-font-12.png'),
      resolveAsset('assets/font/arcade-font-12.xml')
    );
  }

  public create(): void {
    if (this.failedAssets.size) {
      releaseInlineAssets();
      // System text remains readable even when the bitmap font itself failed.
      const names = [...this.failedAssets].slice(0, 3).join(', ');
      this.add.rectangle(CENTER_X, CENTER_Y, 450, 160, 0x0b0c14).setStrokeStyle(2, 0xf5b942);
      this.add.text(CENTER_X, CENTER_Y - 15, 'Could not load game assets\n' + names, {
        fontFamily: 'monospace', fontSize: '14px', color: '#ffffff', align: 'center', wordWrap: { width: 410 }
      }).setOrigin(0.5);
      const retry = this.add.text(CENTER_X, CENTER_Y + 45, 'CLICK OR PRESS ENTER TO RETRY', {
        fontFamily: 'monospace', fontSize: '15px', color: '#ffcf44'
      }).setOrigin(0.5).setInteractive({ useHandCursor: true });
      const reload = () => window.location.reload();
      retry.once(Phaser.Input.Events.POINTER_DOWN, reload);
      this.input.keyboard?.once('keydown-ENTER', reload);
      return;
    }
    this.createSoftShadowTexture();
    this.registerHeroAnimations();
    this.registerEnemyAnimations();
    this.registerFxAnimations();
    if (this.cameras?.main) applyRetroCameraFilters(this);

    // Free ~18-20MB of standalone inline base64 strings & Blob URLs now that all textures are uploaded
    releaseInlineAssets();

    // Optional deep-link routing for Dev Studio quick testing (?stage=w2-r, ?stage=w3-r&boss=1&corvid=1, ?scene=..., ?cutscene=...)
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get('stage');
    const sceneParam = params.get('scene');
    const cutsceneParam = params.get('cutscene');
    const bossParam = params.get('boss') === '1';
    const corvidParam = params.get('corvid') === '1';
    const rawHero = params.get('hero');
    const heroLead: FighterId =
      rawHero === 'danny' || rawHero === 'brian' || rawHero === 'arin' ? rawHero : 'danny';
    const p2Lead: FighterId = heroLead === 'brian' ? 'danny' : 'brian';
    const weaponParam = params.get('weapon') ?? undefined;
    const rawDemoHp = params.get('demoHp');
    const parsedDemoHp = rawDemoHp !== null && rawDemoHp !== '' ? Number(rawDemoHp) : NaN;
    const demoHp = Number.isFinite(parsedDemoHp) ? Math.max(1, Math.min(100, Math.round(parsedDemoHp))) : undefined;
    const rawDemoRegen = params.get('demoRegen');
    const parsedDemoRegen = rawDemoRegen !== null && rawDemoRegen !== '' ? Number(rawDemoRegen) : NaN;
    const demoRegen = Number.isFinite(parsedDemoRegen) ? Math.max(0, Math.min(30, Math.round(parsedDemoRegen))) : undefined;

    if (stageParam || sceneParam || cutsceneParam) {
      const initialStageId =
        stageParam ??
        (sceneParam === 'HorizontalRaceScene'
          ? 'w2-r'
          : sceneParam === 'VerticalRaceScene'
            ? 'w3-r'
            : 'w2-2');
      sessionStore.startNewCampaign(false, heroLead, p2Lead, initialStageId);
      if (corvidParam) {
        sessionStore.unlockStoryNode('berlin_corvid_ritual', 'corvid_awakening');
      }
      if (sceneParam === 'TitleScene') {
        this.scene.start('TitleScene');
        return;
      }
      if (sceneParam === 'CharacterSelectScene') {
        this.scene.start('CharacterSelectScene', { twoPlayer: false });
        return;
      }
      if (sceneParam === 'CorvidRitualScene') {
        this.scene.start('CorvidRitualScene', { defeatedFighterIds: [heroLead], stageId: 'w2-2' });
        return;
      }
      if (sceneParam === 'HorizontalRaceScene') {
        launchStage(
          this,
          stageParam ?? 'w2-r',
          { stageId: stageParam ?? 'w2-r', startAtBoss: bossParam, hero: heroLead },
          { transitionMs: 0 }
        );
        return;
      }
      if (sceneParam === 'VerticalRaceScene') {
        launchStage(
          this,
          stageParam ?? 'w3-r',
          { stageId: stageParam ?? 'w3-r', startAtBoss: bossParam, hero: heroLead },
          { transitionMs: 0 }
        );
        return;
      }
      if (cutsceneParam) {
        this.scene.start('CutsceneScene', { cutsceneId: cutsceneParam });
        return;
      }
      if (stageParam) {
        launchStage(
          this,
          stageParam,
          {
            stageId: stageParam,
            startAtBoss: bossParam,
            hero: heroLead,
            startWeapon: weaponParam,
            demoHp,
            demoRegen
          },
          { transitionMs: 0 }
        );
        return;
      }
    }

    this.scene.start('TitleScene');
  }

  /**
   * Builds a shared procedural 64x24 3-ring feathered contact shadow texture (`shadow-soft`)
   * used across heroes, enemies, bosses, bikers, props, pickups, and non-stage scenes (1 draw call, Pi-safe).
   */
  private createSoftShadowTexture(): void {
    if (this.textures.exists('shadow-soft')) return;
    const canvasTex = this.textures.createCanvas('shadow-soft', 64, 24);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    ctx.clearRect(0, 0, 64, 24);

    const rings: Array<[number, number, string]> = [
      [31, 11, 'rgba(5, 5, 10, 0.14)'],
      [23, 8, 'rgba(5, 5, 10, 0.24)'],
      [15, 5.5, 'rgba(5, 5, 10, 0.35)']
    ];
    for (const [rx, ry, fill] of rings) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(32, 12, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    canvasTex.refresh();
  }

  private registerHeroAnimations(): void {
    for (const slot of ROSTER_SLOTS) {
      if (!slot.unlocked) continue;
      const key = slot.textureKey;
      if (!this.textures.exists(key)) continue;
      const tex = this.textures.get(key);
      const total = tex.frameTotal - 1;
      const isV3Hero = total >= 64;
      const isV2Hero = total >= 56;

      if (isV2Hero) {
        this.makeAnim(key, 'idle', HERO_V2_FRAMES.idle, 5.5, -1);
        this.makeAnim(key, 'walk', HERO_V2_FRAMES.walk, 18, -1);
        this.makeAnim(key, 'sprint', HERO_V2_FRAMES.sprint, 12.5, -1);
        this.makeAnim(key, 'dodge', HERO_V2_FRAMES.dodge, 16, 0);
        this.makeAnim(key, 'jump', HERO_V2_FRAMES.jump, 8, 0);
        this.makeAnim(key, 'jump_takeoff', HERO_V2_FRAMES.jump_takeoff, 8, 0);
        this.makeAnim(key, 'jump_rise', HERO_V2_FRAMES.jump_rise, 8, 0);
        this.makeAnim(key, 'jump_apex', HERO_V2_FRAMES.jump_apex, 8, 0);
        this.makeAnim(key, 'jump_fall', HERO_V2_FRAMES.jump_fall, 8, 0);
        this.makeAnim(key, 'jump_kick', HERO_V2_FRAMES.jump_kick, 14, 0);
        this.makeAnim(key, 'jab1', HERO_V2_FRAMES.jab1, 22, 0);
        this.makeAnim(key, 'jab2', HERO_V2_FRAMES.jab2, 20, 0);
        this.makeAnim(key, 'finisher', HERO_V2_FRAMES.finisher, 17, 0);
        this.makeAnim(key, 'back_attack', HERO_V2_FRAMES.back_attack, 17, 0);
        this.makeAnim(key, 'blitz', HERO_V2_FRAMES.blitz, 18, 0);
        this.makeAnim(key, 'special_def', HERO_V2_FRAMES.special_def, 14, 0);
        this.makeAnim(key, 'special_off', HERO_V2_FRAMES.special_off, 12, 0);
        this.makeAnim(key, 'grapple', HERO_V2_FRAMES.grapple, 6, 0);
        this.makeAnim(key, 'throw', HERO_V2_FRAMES.throw, 11, 0);
        this.makeAnim(key, 'hurt', HERO_V2_FRAMES.hurt, 10, 0);
        this.makeAnim(key, 'knockdown', HERO_V2_FRAMES.knockdown, 5, 0);
        this.makeAnim(key, 'pickup', HERO_V2_FRAMES.pickup, 8, 0);
        this.makeAnim(key, 'victory', HERO_V2_FRAMES.victory, 4, -1);
        this.makeAnim(key, 'weapon_swing_1', HERO_V2_FRAMES.weapon_swing_1, 20, 0);
        this.makeAnim(key, 'weapon_swing_2', HERO_V2_FRAMES.weapon_swing_2, 20, 0);
        this.makeAnim(key, 'weapon_swing_3', HERO_V2_FRAMES.weapon_swing_3, 18, 0);
        this.makeAnim(key, 'weapon_jump', HERO_V2_FRAMES.weapon_jump, 16, 0);
        this.makeAnim(key, 'weapon_swing', HERO_V2_FRAMES.weapon_swing, 20, 0);

        if (isV3Hero) {
          this.makeAnim(key, 'weapon_idle_ready', HERO_V3_FRAMES.weapon_idle_ready, 5.5, -1);
          this.makeAnim(key, 'weapon_heavy_rest', HERO_V3_FRAMES.weapon_heavy_rest, 5.5, -1);
          this.makeAnim(key, 'weapon_aim', HERO_V3_FRAMES.weapon_aim, 6, -1);
          this.makeAnim(key, 'weapon_fire_recoil', HERO_V3_FRAMES.weapon_fire_recoil, 14, 0);
          this.makeAnim(key, 'weapon_shoot', HERO_V3_FRAMES.weapon_shoot, 14, 0);
          this.makeAnim(key, 'weapon_throw_windup', HERO_V3_FRAMES.weapon_throw_windup, 10, 0);
          this.makeAnim(key, 'weapon_throw_release', HERO_V3_FRAMES.weapon_throw_release, 12, 0);
          this.makeAnim(key, 'weapon_throw', HERO_V3_FRAMES.weapon_throw, 14, 0);
          this.makeAnim(key, 'weapon_special', HERO_V3_FRAMES.weapon_special, 10, 0);
          this.makeAnim(key, 'weapon_blitz', HERO_V3_FRAMES.weapon_special, 10, 0);
        } else {
          this.makeAnim(key, 'weapon_blitz', HERO_V2_FRAMES.weapon_blitz, 18, 0);
          this.makeAnim(key, 'weapon_throw', HERO_V2_FRAMES.weapon_throw, 18, 0);
        }
      } else {
        this.makeAnim(key, 'idle', HERO_FRAMES.idle, 5, -1);
        this.makeAnim(key, 'walk', HERO_FRAMES.walk, 15, -1);
        // Safe v2.0 fallbacks for 32-frame heroes
        this.makeAnim(key, 'sprint', HERO_FRAMES.walk, 21, -1);
        this.makeAnim(key, 'dodge', [HERO_FRAMES.pickup[0], HERO_FRAMES.walk[2]], 8, 0);
        this.makeAnim(key, 'back_attack', [HERO_FRAMES.finisher[1]], 10, 0);
        this.makeAnim(key, 'jab1', HERO_FRAMES.jab1, 18, 0);
        this.makeAnim(key, 'jab2', HERO_FRAMES.jab2, 18, 0);
        this.makeAnim(key, 'finisher', HERO_FRAMES.finisher, 14, 0);
        this.makeAnim(key, 'jump', HERO_FRAMES.jump, 6, 0);
        this.makeAnim(key, 'jump_kick', HERO_FRAMES.jump_kick, 8, 0);
        this.makeAnim(key, 'blitz', HERO_FRAMES.blitz, 14, 0);
        this.makeAnim(key, 'special_def', HERO_FRAMES.special_def, 10, 0);
        this.makeAnim(key, 'special_off', HERO_FRAMES.special_off, 10, 0);
        this.makeAnim(key, 'grapple', HERO_FRAMES.grapple, 6, 0);
        this.makeAnim(key, 'throw', HERO_FRAMES.throw, 10, 0);
        this.makeAnim(key, 'hurt', HERO_FRAMES.hurt, 8, 0);
        this.makeAnim(key, 'knockdown', HERO_FRAMES.knockdown, 5, 0);
        this.makeAnim(key, 'pickup', HERO_FRAMES.pickup, 8, 0);
        this.makeAnim(key, 'victory', HERO_FRAMES.victory, 4, -1);
        this.makeAnim(key, 'weapon_swing_1', HERO_FRAMES.weapon_swing_1, 16, 0);
        this.makeAnim(key, 'weapon_swing_2', HERO_FRAMES.weapon_swing_2, 16, 0);
        this.makeAnim(key, 'weapon_swing_3', HERO_FRAMES.weapon_swing_3, 14, 0);
        this.makeAnim(key, 'weapon_blitz', HERO_FRAMES.weapon_blitz, 14, 0);
        this.makeAnim(key, 'weapon_jump', HERO_FRAMES.weapon_jump, 12, 0);
        this.makeAnim(key, 'weapon_throw', HERO_FRAMES.weapon_throw, 14, 0);
        this.makeAnim(key, 'weapon_swing', HERO_FRAMES.weapon_swing, 14, 0);
      }
    }
  }

  private registerEnemyAnimations(): void {
    for (const def of Object.values(ENEMY_DEFS)) {
      const k = def.textureKey;
      if (!this.textures.exists(k)) continue;
      const tex = this.textures.get(k);
      const is16f = tex.frameTotal - 1 >= 16;
      // 5 main bosses use BOSS_EXTENDED_FRAMES ([8..13,1,2] walk, f3 idle2, f14 guard, f15 roar);
      // 9 regular enemies + miniboss-jock use ENEMY_EXTENDED_FRAMES ([8..15] walk, f1 idle2, f2 guard)!
      const isBossSheet = def.isBoss && !def.isMidBoss;
      if (is16f && isBossSheet) {
        this.makeAnim(k, 'idle', BOSS_EXTENDED_FRAMES.idle, 4, -1);
        this.makeAnim(k, 'walk', BOSS_EXTENDED_FRAMES.walk, 10, -1);
        this.makeAnim(k, 'attack1', BOSS_EXTENDED_FRAMES.attack1, 8, 0);
        this.makeAnim(k, 'attack2', BOSS_EXTENDED_FRAMES.attack2, 8, 0);
        this.makeAnim(k, 'guard', BOSS_EXTENDED_FRAMES.guard, 6, 0);
        this.makeAnim(k, 'roar', BOSS_EXTENDED_FRAMES.roar, 6, 0);
        this.makeAnim(k, 'hurt', BOSS_EXTENDED_FRAMES.hurt, 8, 0);
        this.makeAnim(k, 'knockdown', BOSS_EXTENDED_FRAMES.knockdown, 5, 0);
      } else if (is16f) {
        this.makeAnim(k, 'idle', ENEMY_EXTENDED_FRAMES.idle, 4, -1);
        this.makeAnim(k, 'walk', ENEMY_EXTENDED_FRAMES.walk, 10, -1);
        this.makeAnim(k, 'attack1', ENEMY_EXTENDED_FRAMES.attack1, 8, 0);
        this.makeAnim(k, 'attack2', ENEMY_EXTENDED_FRAMES.attack2, 8, 0);
        this.makeAnim(k, 'guard', ENEMY_EXTENDED_FRAMES.guard, 6, 0);
        this.makeAnim(k, 'hurt', ENEMY_EXTENDED_FRAMES.hurt, 8, 0);
        this.makeAnim(k, 'knockdown', ENEMY_EXTENDED_FRAMES.knockdown, 5, 0);
      } else {
        this.makeAnim(k, 'idle', ENEMY_FRAMES.idle, 4, -1);
        this.makeAnim(k, 'walk', ENEMY_FRAMES.walk, 8, -1);
        this.makeAnim(k, 'attack1', ENEMY_FRAMES.attack1, 8, 0);
        this.makeAnim(k, 'attack2', ENEMY_FRAMES.attack2, 8, 0);
        this.makeAnim(k, 'guard', ENEMY_FRAMES.guard, 6, 0);
        this.makeAnim(k, 'hurt', ENEMY_FRAMES.hurt, 8, 0);
        this.makeAnim(k, 'knockdown', ENEMY_FRAMES.knockdown, 5, 0);
      }
    }
    for (const bk of ['biker-glasgow', 'biker-berlin', 'biker-fantasy']) {
      if (!this.textures.exists(bk)) continue;
      this.makeAnim(bk, 'ride', BIKER_FRAMES.ride, 12, -1);
      this.makeAnim(bk, 'attack', BIKER_FRAMES.attack, 8, 0);
      this.makeAnim(bk, 'hurt', BIKER_FRAMES.hurt, 8, 0);
    }
  }

  private registerFxAnimations(): void {
    if (this.textures.exists('fx')) {
      this.makeAnim('fx', 'hit_light', FX_FRAMES.hit_light, 20, 0);
      this.makeAnim('fx', 'hit_heavy', FX_FRAMES.hit_heavy, 18, 0);
      this.makeAnim('fx', 'smoke', FX_FRAMES.smoke, 12, 0);
      this.makeAnim('fx', 'star_burst', FX_FRAMES.star_burst, 14, 0);
      this.makeAnim('fx', 'rage_ring', FX_FRAMES.rage_ring, 14, 0);
      this.makeAnim('fx', 'death_glare', FX_FRAMES.death_glare, 16, 0);
      this.makeAnim('fx', 'swap_warp', FX_FRAMES.swap_warp, 16, 0);
      this.makeAnim('fx', 'slash_arc', FX_FRAMES.slash_arc, 18, 0);
      this.makeAnim('fx', 'debris_wood', FX_FRAMES.debris_wood, 14, 0);
      this.makeAnim('fx', 'debris_glass', FX_FRAMES.debris_glass, 14, 0);
      this.makeAnim('fx', 'debris_crystal', FX_FRAMES.debris_crystal, 14, 0);
      this.makeAnim('fx', 'dust_puff', FX_FRAMES.dust_puff, 14, 0);
      this.makeAnim('fx', 'shock_ring', FX_FRAMES.shock_ring, 14, 0);
    }
    if (this.textures.exists('fx-weapons')) {
      this.makeAnim('fx-weapons', 'fizz_bomb', FX_WEAPON_ANIMS.fizz_bomb, 12, -1);
      this.makeAnim('fx-weapons', 'fizz_splash', FX_WEAPON_ANIMS.fizz_splash, 12, 0);
    }
    if (this.textures.exists('go-arrow')) this.makeAnim('go-arrow', 'flash', [0, 1], 4, -1);
    if (this.textures.exists('seagull')) this.makeAnim('seagull', 'flap', [0, 1, 2, 1], 9, -1);
    if (this.textures.exists('corvid')) {
      this.makeAnim('corvid', 'perch', [0, 0, 0, 1], 2, -1);
      this.makeAnim('corvid', 'fly', [2, 3], 10, -1);
    }
    if (this.textures.exists('corvid-sanctuary')) {
      this.makeAnim('corvid-sanctuary', 'idle', CORVID_SANCTUARY_FRAMES.idle, 3, -1);
      this.makeAnim('corvid-sanctuary', 'tilt', CORVID_SANCTUARY_FRAMES.tilt, 4, 0);
      this.makeAnim('corvid-sanctuary', 'ruffle', CORVID_SANCTUARY_FRAMES.ruffle, 6, 0);
      this.makeAnim('corvid-sanctuary', 'caw', CORVID_SANCTUARY_FRAMES.caw, 7, 0);
      this.makeAnim('corvid-sanctuary', 'hop', CORVID_SANCTUARY_FRAMES.hop, 10, 0);
      this.makeAnim('corvid-sanctuary', 'liftoff', CORVID_SANCTUARY_FRAMES.liftoff, 11, 0);
      this.makeAnim('corvid-sanctuary', 'land', CORVID_SANCTUARY_FRAMES.land, 10, 0);
      this.makeAnim('corvid-sanctuary', 'fly', CORVID_SANCTUARY_FRAMES.fly, 11, -1);
      this.makeAnim('corvid-sanctuary', 'soar', CORVID_SANCTUARY_FRAMES.soar, 8, -1);
    }
    if (this.textures.exists('corvid-elder')) {
      this.makeAnim('corvid-elder', 'idle', CORVID_ELDER_FRAMES.idle, 3, -1);
      this.makeAnim('corvid-elder', 'nod', CORVID_ELDER_FRAMES.nod, 5, 0);
      this.makeAnim('corvid-elder', 'speak', CORVID_ELDER_FRAMES.speak, 5, -1);
      this.makeAnim('corvid-elder', 'summon', CORVID_ELDER_FRAMES.summon, 6, -1);
      this.makeAnim('corvid-elder', 'hover', CORVID_ELDER_FRAMES.hover, 6, -1);
    }
    if (this.textures.exists('corvid-fx')) this.makeAnim('corvid-fx', 'burst', [2, 3], 12, 0);
  }

  private makeAnim(texture: string, name: string, frames: readonly number[], frameRate: number, repeat: number): void {
    const key = `${texture}:${name}`;
    if (this.anims.exists(key)) return;
    const tex = this.textures.get(texture);
    const maxFrame = Math.max(0, tex.frameTotal - 2); // frameTotal includes __BASE
    const safeFrames = frames.map((f) => Math.min(f, maxFrame));
    this.anims.create({
      key,
      frames: this.anims.generateFrameNumbers(texture, { frames: safeFrames }),
      frameRate,
      repeat
    });
  }
}
