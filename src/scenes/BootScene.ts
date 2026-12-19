import Phaser from 'phaser';
import { ENEMY_DEFS } from '../data/enemies';
import { BIKER_FRAMES, ENEMY_FRAMES, FX_FRAMES, HERO_FRAMES, HERO_SHEET } from '../data/spriteFrames';
import { applyRetroCameraFilters } from '../systems/SettingsStore';
import { sessionStore } from '../systems/SessionStore';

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

export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  public preload(): void {
    const border = this.add.rectangle(160, 120, 164, 14, 0x0b0c14);
    border.setStrokeStyle(2, 0xf5b942);
    const fill = this.add.rectangle(82, 120, 0, 8, 0x48c9d6).setOrigin(0, 0.5);
    this.load.on(Phaser.Loader.Events.PROGRESS, (v: number) => { fill.width = Math.round(156 * v); });

    // Key art & endings
    for (const k of [
      'title-bg', 'ending-birthday', 'bg-corvid-sanctuary',
      'cutscene-intro', 'cutscene-berlin', 'cutscene-corvid', 'cutscene-baki', 'cutscene-fantasy', 'world-map-bg'
    ]) {
      this.load.image(k, resolveAsset(`assets/art/${k}.png`));
    }

    // All 9 portraits & HUD icons
    for (const id of ['danny', 'brian', 'arin', 'jk', 'boss_cone', 'boss_sven', 'boss_baki', 'boss_yujiro', 'corvid_elder']) {
      this.load.image(`portrait-${id}`, resolveAsset(`assets/art/portrait-${id}.png`));
      this.load.image(`hud-${id}`, resolveAsset(`assets/art/hud-${id}.png`));
    }

    // All 3 World backdrops & skylines
    for (const k of [
      'bg-glasgow-skyline', 'bg-glasgow-street', 'bg-glasgow-subway', 'bg-glasgow-docks',
      'bg-berlin-skyline', 'bg-berlin-street', 'bg-berlin-ubahn', 'bg-berlin-club', 'bg-baki-arena',
      'bg-fantasy-zelda', 'bg-fantasy-airship', 'bg-fantasy-throne',
      'road-glasgow', 'road-subway', 'road-docks', 'road-berlin', 'road-ubahn', 'road-zelda', 'road-airship', 'road-throne'
    ]) {
      this.load.image(k, resolveAsset(`assets/art/${k}.png`));
    }

    // High-detail AI Hero Sheets (80x80, 16 poses)
    for (const key of ['hero-danny', 'hero-brian', 'hero-arin']) {
      this.load.spritesheet(key, resolveAsset(`assets/sprites/${key}.png`), {
        frameWidth: HERO_SHEET.frameWidth,
        frameHeight: HERO_SHEET.frameHeight
      });
    }

    // All 14 Enemy & Boss Sheets (includes Baki & Yujiro!)
    for (const def of Object.values(ENEMY_DEFS)) {
      this.load.spritesheet(def.textureKey, resolveAsset(`assets/sprites/${def.textureKey}.png`), {
        frameWidth: def.frameWidth,
        frameHeight: def.frameHeight
      });
    }

    // Mounted Biker / Scooter / War-Boar Sheets (96x80, 4 poses)
    for (const bk of ['biker-glasgow', 'biker-berlin', 'biker-fantasy']) {
      this.load.spritesheet(bk, resolveAsset(`assets/sprites/${bk}.png`), { frameWidth: 96, frameHeight: 80 });
    }

    // Props, items, fist-grip held weapons, FX, seagull, corvid flock & GO arrow
    this.load.spritesheet('props', resolveAsset('assets/sprites/props.png'), { frameWidth: 48, frameHeight: 64 });
    this.load.spritesheet('items', resolveAsset('assets/sprites/items.png'), { frameWidth: 24, frameHeight: 24 });
    this.load.spritesheet('held-weapons', resolveAsset('assets/sprites/held-weapons.png'), { frameWidth: 40, frameHeight: 40 });
    this.load.spritesheet('fx', resolveAsset('assets/sprites/fx.png'), { frameWidth: 48, frameHeight: 48 });
    this.load.spritesheet('seagull', resolveAsset('assets/sprites/seagull.png'), { frameWidth: 32, frameHeight: 24 });
    this.load.spritesheet('corvid', resolveAsset('assets/sprites/corvid.png'), { frameWidth: 32, frameHeight: 24 });
    this.load.spritesheet('corvid-fx', resolveAsset('assets/sprites/corvid-fx.png'), { frameWidth: 24, frameHeight: 24 });
    this.load.spritesheet('go-arrow', resolveAsset('assets/sprites/go-arrow.png'), { frameWidth: 64, frameHeight: 32 });

    // Offline 8x8 arcade bitmap font
    this.load.bitmapFont('arcade', resolveAsset('assets/font/arcade-font.png'), resolveAsset('assets/font/arcade-font.xml'));
  }

  public create(): void {
    this.registerHeroAnimations();
    this.registerEnemyAnimations();
    this.registerFxAnimations();
    applyRetroCameraFilters(this, this.cameras.main);

    // Optional deep-link routing for Dev Studio quick testing (?stage=w2-3&boss=1&corvid=1, ?scene=CorvidRitualScene, ?cutscene=...)
    const params = new URLSearchParams(window.location.search);
    const stageParam = params.get('stage');
    const sceneParam = params.get('scene');
    const cutsceneParam = params.get('cutscene');
    const bossParam = params.get('boss') === '1';
    const corvidParam = params.get('corvid') === '1';

    if (stageParam || sceneParam || cutsceneParam) {
      sessionStore.startNewCampaign(false, 'danny', 'brian', stageParam ?? 'w2-2');
      if (corvidParam) {
        sessionStore.unlockStoryNode('berlin_corvid_ritual', 'corvid_awakening');
      }
      if (sceneParam === 'CorvidRitualScene') {
        this.scene.start('CorvidRitualScene', { defeatedFighterIds: ['danny'], stageId: 'w2-2' });
        return;
      }
      if (cutsceneParam) {
        this.scene.start('CutsceneScene', { cutsceneId: cutsceneParam });
        return;
      }
      if (stageParam) {
        this.scene.start('StageScene', { stageId: stageParam, startAtBoss: bossParam });
        return;
      }
    }

    this.scene.start('TitleScene');
  }

  private registerHeroAnimations(): void {
    for (const key of ['hero-danny', 'hero-brian', 'hero-arin']) {
      this.makeAnim(key, 'idle', HERO_FRAMES.idle, 4, -1);
      this.makeAnim(key, 'walk', HERO_FRAMES.walk, 9, -1);
      this.makeAnim(key, 'jab1', HERO_FRAMES.jab1, 14, 0);
      this.makeAnim(key, 'jab2', HERO_FRAMES.jab2, 14, 0);
      this.makeAnim(key, 'finisher', HERO_FRAMES.finisher, 12, 0);
      this.makeAnim(key, 'jump', HERO_FRAMES.jump, 6, 0);
      this.makeAnim(key, 'jump_kick', HERO_FRAMES.jump_kick, 8, 0);
      this.makeAnim(key, 'blitz', HERO_FRAMES.blitz, 10, 0);
      this.makeAnim(key, 'special_def', HERO_FRAMES.special_def, 10, 0);
      this.makeAnim(key, 'special_off', HERO_FRAMES.special_off, 10, 0);
      this.makeAnim(key, 'grapple', HERO_FRAMES.grapple, 6, 0);
      this.makeAnim(key, 'throw', HERO_FRAMES.throw, 10, 0);
      this.makeAnim(key, 'hurt', HERO_FRAMES.hurt, 8, 0);
      this.makeAnim(key, 'knockdown', HERO_FRAMES.knockdown, 5, 0);
      this.makeAnim(key, 'pickup', HERO_FRAMES.pickup, 8, 0);
      this.makeAnim(key, 'victory', HERO_FRAMES.victory, 4, -1);
      this.makeAnim(key, 'weapon_swing', HERO_FRAMES.weapon_swing, 12, 0);
    }
  }

  private registerEnemyAnimations(): void {
    for (const def of Object.values(ENEMY_DEFS)) {
      const k = def.textureKey;
      this.makeAnim(k, 'idle', ENEMY_FRAMES.idle, 4, -1);
      this.makeAnim(k, 'walk', ENEMY_FRAMES.walk, 8, -1);
      this.makeAnim(k, 'attack1', ENEMY_FRAMES.attack1, 8, 0);
      this.makeAnim(k, 'attack2', ENEMY_FRAMES.attack2, 8, 0);
      this.makeAnim(k, 'guard', ENEMY_FRAMES.guard, 6, 0);
      this.makeAnim(k, 'hurt', ENEMY_FRAMES.hurt, 8, 0);
      this.makeAnim(k, 'knockdown', ENEMY_FRAMES.knockdown, 5, 0);
    }
    for (const bk of ['biker-glasgow', 'biker-berlin', 'biker-fantasy']) {
      this.makeAnim(bk, 'ride', BIKER_FRAMES.ride, 10, -1);
    }
  }

  private registerFxAnimations(): void {
    this.makeAnim('fx', 'hit_light', FX_FRAMES.hit_light, 20, 0);
    this.makeAnim('fx', 'hit_heavy', FX_FRAMES.hit_heavy, 18, 0);
    this.makeAnim('fx', 'smoke', FX_FRAMES.smoke, 12, 0);
    this.makeAnim('fx', 'star_burst', FX_FRAMES.star_burst, 14, 0);
    this.makeAnim('fx', 'rage_ring', FX_FRAMES.rage_ring, 14, 0);
    this.makeAnim('fx', 'death_glare', FX_FRAMES.death_glare, 16, 0);
    this.makeAnim('fx', 'swap_warp', FX_FRAMES.swap_warp, 16, 0);
    this.makeAnim('go-arrow', 'flash', [0, 1], 4, -1);
    this.makeAnim('seagull', 'flap', [0, 1, 2, 1], 9, -1);
    this.makeAnim('corvid', 'perch', [0, 0, 0, 1], 2, -1);
    this.makeAnim('corvid', 'fly', [2, 3], 10, -1);
    this.makeAnim('corvid-fx', 'burst', [2, 3], 12, 0);
  }

  private makeAnim(texture: string, name: string, frames: readonly number[], frameRate: number, repeat: number): void {
    const key = `${texture}:${name}`;
    if (this.anims.exists(key)) return;
    this.anims.create({
      key,
      frames: this.anims.generateFrameNumbers(texture, { frames: [...frames] }),
      frameRate,
      repeat
    });
  }
}
