import Phaser from 'phaser';
import { assetUrl } from '../config/build';
import { PLAYABLE_IDS, ROSTER_SLOTS } from '../data/characters';
import { CUTSCENES } from '../data/cutscenes';
import { ENEMY_DEFS } from '../data/enemies';
import { resolveEntitySize } from '../data/entitySizes';
import {
  BIKER_FRAMES,
  BIKER_SHEET,
  BOSS_EXTENDED_FRAMES,
  BOSS_V4_FRAMES,
  CORVID_ELDER_FRAMES,
  CORVID_ELDER_SHEET,
  CORVID_FX_SHEET,
  CORVID_SANCTUARY_FRAMES,
  CORVID_SANCTUARY_SHEET,
  CORVID_SHEET,
  ENEMY_EXTENDED_FRAMES,
  ENEMY_FRAMES,
  ENEMY_V4_30_FRAMES,
  ENEMY_V4_36_FRAMES,
  ENEMY_V4_FRAMES,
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
  HERO_SUPER_FRAMES,
  HERO_SUPER_SHEET,
  HERO_V2_FRAMES,
  HERO_V3_FRAMES,
  HERO_V4_FRAMES,
  ITEMS_SHEET,
  PROPS_SHEET,
  RACE_BIKES_SHEET,
  RACE_HAZARDS_SHEET,
  SEAGULL_SHEET
} from '../data/spriteFrames';
import { PORTRAIT_ANIM_MAP } from './PortraitTalkController';
import { ALL_STAGES, getStageDef } from '../data/worlds';
import type { EnemyType, StageDef, StageVisualTemplate } from '../types/game';

export interface AssetSpec {
  kind: 'image' | 'spritesheet';
  key: string;
  path: string;
  frameWidth?: number;
  frameHeight?: number;
}


function imgSpec(key: string, path: string): AssetSpec {
  return { kind: 'image', key, path };
}

function sheetSpec(key: string, path: string, frameWidth: number, frameHeight: number): AssetSpec {
  return { kind: 'spritesheet', key, path, frameWidth, frameHeight };
}

const HERO_PORTRAIT_KEYS = PLAYABLE_IDS.map((id) => `portrait-${id}`);
/** Portrait id -> talking strip. Each id also has a still portrait and a HUD face. */
const STREAMABLE_PORTRAITS: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(PORTRAIT_ANIM_MAP)
    .filter(([key]) => !HERO_PORTRAIT_KEYS.includes(key))
    .map(([key, anim]) => [key.slice('portrait-'.length), anim])
);

const SCREEN_ART_KEYS = ['bg-alexanderplatz', 'ending-outline'] as const;

/** Every layer texture a stage look needs. */
function layerKeys(visuals: StageVisualTemplate): string[] {
  return [
    visuals.sky.textureKey,
    visuals.farLandmark.textureKey,
    visuals.midground.textureKey,
    visuals.road.textureKey,
    visuals.foreground?.textureKey,
    visuals.midDynamicKey
  ].filter((k): k is string => Boolean(k));
}

function raceKeys(stage: StageDef): string[] {
  const h = stage.horizontalRace;
  if (h) return [h.skyKey, h.roadKey, 'race-bikes', 'race-hazards', 'race-kraken', 'race-kraken-arms', h.bossHudKey ?? 'hud-jk'];
  const v = stage.verticalRace;
  if (v) return [v.skyKey, v.roadKey, v.wallKey, 'vertical-bikes', 'vertical-hazards', 'race-hazards', 'race-laserdino', 'race-lasershark', v.bossHudKey ?? 'hud-jk'];
  return [];
}

function buildCoreAssets(): AssetSpec[] {
  const specs: AssetSpec[] = [
    imgSpec('title-bg', 'assets/art/title-bg.png'),
    imgSpec('world-map-bg', 'assets/art/world-map-bg.png')
  ];

  for (const id of PLAYABLE_IDS) {
    specs.push(imgSpec(`portrait-${id}`, `assets/art/portrait-${id}.png`));
    specs.push(imgSpec(`hud-${id}`, `assets/art/hud-${id}.png`));
  }

  for (const slot of ROSTER_SLOTS) {
    if (!slot.unlocked) continue;
    const size = resolveEntitySize(slot);
    specs.push(
      sheetSpec(
        slot.textureKey,
        `assets/sprites/${slot.textureKey}.png`,
        size.frameWidth || HERO_SHEET.frameWidth,
        size.frameHeight || HERO_SHEET.frameHeight
      )
    );
    if (slot.armedTextureKey) {
      specs.push(sheetSpec(slot.armedTextureKey, `assets/sprites/${slot.armedTextureKey}.png`, size.frameWidth, size.frameHeight));
    }
    const animKey = slot.portraitAnimKey ?? `portrait-${slot.id}-anim`;
    specs.push(
      sheetSpec(
        animKey,
        `assets/art/${animKey}.png`,
        HERO_PORTRAIT_ANIM_SHEET.frameWidth,
        HERO_PORTRAIT_ANIM_SHEET.frameHeight
      )
    );
  }

  specs.push(
    sheetSpec('props', 'assets/sprites/props.png', PROPS_SHEET.frameWidth, PROPS_SHEET.frameHeight),
    sheetSpec('items', 'assets/sprites/items.png', ITEMS_SHEET.frameWidth, ITEMS_SHEET.frameHeight),
    sheetSpec(
      'held-weapons',
      'assets/sprites/held-weapons.png',
      HELD_WEAPONS_SHEET.frameWidth,
      HELD_WEAPONS_SHEET.frameHeight
    ),
    sheetSpec(
      'hand-clasps',
      'assets/sprites/hand-clasps.png',
      HAND_CLASPS_SHEET.frameWidth,
      HAND_CLASPS_SHEET.frameHeight
    ),
    sheetSpec(
      'fx-weapons',
      'assets/sprites/fx-weapons.png',
      FX_WEAPONS_SHEET.frameWidth,
      FX_WEAPONS_SHEET.frameHeight
    ),
    sheetSpec('fx', 'assets/sprites/fx.png', FX_SHEET.frameWidth, FX_SHEET.frameHeight),
    sheetSpec('enemy-shots', 'assets/sprites/enemy-shots.png', 48, 48),
    sheetSpec(
      'corvid-fx',
      'assets/sprites/corvid-fx.png',
      CORVID_FX_SHEET.frameWidth,
      CORVID_FX_SHEET.frameHeight
    ),
    sheetSpec('seagull', 'assets/sprites/seagull.png', SEAGULL_SHEET.frameWidth, SEAGULL_SHEET.frameHeight),
    sheetSpec('corvid', 'assets/sprites/corvid.png', CORVID_SHEET.frameWidth, CORVID_SHEET.frameHeight),
    sheetSpec('bin-lid', 'assets/sprites/bin-lid.png', 36, 24),
    sheetSpec('go-arrow', 'assets/sprites/go-arrow.png', GO_ARROW_SHEET.frameWidth, GO_ARROW_SHEET.frameHeight),
    sheetSpec(
      'super-danny',
      'assets/sprites/super-danny.png',
      HERO_SUPER_SHEET.frameWidth,
      HERO_SUPER_SHEET.frameHeight
    )
  );
  return specs;
}

function buildStreamableAssets(): Record<string, AssetSpec> {
  const map: Record<string, AssetSpec> = {};
  const add = (spec: AssetSpec) => {
    map[spec.key] = spec;
  };

  const art = new Set<string>(SCREEN_ART_KEYS);
  for (const scene of Object.values(CUTSCENES)) art.add(scene.panelKey);
  for (const stage of ALL_STAGES) {
    if (stage.waves.length > 0) for (const k of layerKeys(stage.visuals)) art.add(k);
    for (const k of raceKeys(stage)) if (/^(sky|road|wall)-/.test(k)) art.add(k);
  }
  for (const k of art) add(imgSpec(k, `assets/art/${k}.png`));

  for (const [id, anim] of Object.entries(STREAMABLE_PORTRAITS)) {
    add(imgSpec(`portrait-${id}`, `assets/art/portrait-${id}.png`));
    add(imgSpec(`hud-${id}`, `assets/art/hud-${id}.png`));
    add(sheetSpec(anim, `assets/art/${anim}.png`, HERO_PORTRAIT_ANIM_SHEET.frameWidth, HERO_PORTRAIT_ANIM_SHEET.frameHeight));
  }
  // The giant head has a still face only, and brings its own chin.
  add(imgSpec('portrait-jk-head', 'assets/art/portrait-jk-head.png'));
  add(imgSpec('hud-jk-head', 'assets/art/hud-jk-head.png'));
  add(sheetSpec('chin-parts', 'assets/sprites/chin-parts.png', 208, 208));
  add(sheetSpec('bone-steed', 'assets/sprites/bone-steed.png', 128, 96));
  for (const def of Object.values(ENEMY_DEFS)) {
    const size = resolveEntitySize(def);
    for (const key of [def.textureKey, def.rageTextureKey]) {
      if (key) add(sheetSpec(key, `assets/sprites/${key}.png`, size.frameWidth, size.frameHeight));
    }
  }
  for (const bk of ['biker-glasgow', 'biker-berlin', 'biker-fantasy']) {
    add(sheetSpec(bk, `assets/sprites/${bk}.png`, BIKER_SHEET.frameWidth, BIKER_SHEET.frameHeight));
  }
  add(
    sheetSpec(
      'corvid-sanctuary',
      'assets/sprites/corvid-sanctuary.png',
      CORVID_SANCTUARY_SHEET.frameWidth,
      CORVID_SANCTUARY_SHEET.frameHeight
    )
  );
  add(
    sheetSpec(
      'corvid-elder',
      'assets/sprites/corvid-elder.png',
      CORVID_ELDER_SHEET.frameWidth,
      CORVID_ELDER_SHEET.frameHeight
    )
  );
  add(
    sheetSpec(
      'race-bikes',
      'assets/sprites/race-bikes.png',
      RACE_BIKES_SHEET.frameWidth,
      RACE_BIKES_SHEET.frameHeight
    )
  );
  add(
    sheetSpec(
      'race-hazards',
      'assets/sprites/race-hazards.png',
      RACE_HAZARDS_SHEET.frameWidth,
      RACE_HAZARDS_SHEET.frameHeight
    )
  );
  add(sheetSpec('mutation-jk', 'assets/sprites/mutation-jk.png', 208, 208));
  add(sheetSpec('vertical-bikes', 'assets/sprites/vertical-bikes.png', 64, 64));
  add(sheetSpec('vertical-hazards', 'assets/sprites/vertical-hazards.png', 96, 96));
  add(sheetSpec('race-kraken', 'assets/sprites/race-kraken.png', 192, 144));
  add(sheetSpec('race-kraken-arms', 'assets/sprites/race-kraken-arms.png', 112, 112));
  add(sheetSpec('race-laserdino', 'assets/sprites/race-laserdino.png', 160, 160));
  add(sheetSpec('race-lasershark', 'assets/sprites/race-lasershark.png', 64, 88));
  // Race bosses never talk, so they only have a face for the health bar.
  add(imgSpec('hud-kraken', 'assets/art/hud-kraken.png'));
  add(imgSpec('hud-laserdino', 'assets/art/hud-laserdino.png'));

  return map;
}

export const CORE_ASSETS: readonly AssetSpec[] = buildCoreAssets();
export const STREAMABLE_ASSETS: Readonly<Record<string, AssetSpec>> = buildStreamableAssets();
export const CORE_ASSET_KEYS: ReadonlySet<string> = new Set(CORE_ASSETS.map((a) => a.key));

const ENEMY_KEY_TO_DEF = new Map<string, (typeof ENEMY_DEFS)[EnemyType]>(
  Object.values(ENEMY_DEFS).flatMap((d) => [d.textureKey, d.rageTextureKey ?? d.textureKey].map((k) => [k, d] as const))
);

const BIKER_KEYS = new Set<string>(['biker-glasgow', 'biker-berlin', 'biker-fantasy']);

function pushStreamableKey(keys: Set<string>, key?: string | null): void {
  if (!key || CORE_ASSET_KEYS.has(key)) return;
  if (STREAMABLE_ASSETS[key]) {
    keys.add(key);
  }
}

function addPortraitBundle(keys: Set<string>, portraitKey?: string | null): void {
  if (!portraitKey) return;
  pushStreamableKey(keys, portraitKey);
  const id = portraitKey.replace(/^portrait-/, '');
  pushStreamableKey(keys, `hud-${id}`);
  pushStreamableKey(keys, STREAMABLE_PORTRAITS[id]);
}

function addEnemyBundle(keys: Set<string>, enemyType: EnemyType): void {
  const def = ENEMY_DEFS[enemyType];
  if (!def) return;
  pushStreamableKey(keys, def.textureKey);
  pushStreamableKey(keys, def.rageTextureKey);
  if (def.portraitKey) addPortraitBundle(keys, def.portraitKey);
  if (def.hudKey) pushStreamableKey(keys, def.hudKey);
  if (def.brain === 'epilogue') pushStreamableKey(keys, 'chin-parts');
  if (def.brain === 'necromancer') pushStreamableKey(keys, 'bone-steed');
  if (def.nextForm === 'jk_beast') pushStreamableKey(keys, 'mutation-jk');
  if (def.nextForm) addEnemyBundle(keys, def.nextForm);
}

export function getRequiredAssetsForScene(
  targetKey: string,
  data?: Record<string, unknown>
): AssetSpec[] {
  const keys = new Set<string>();

  if (targetKey === 'StageScene') {
    const stageId = typeof data?.stageId === 'string' ? data.stageId : 'w1-1';
    const stageDef = getStageDef(stageId);
    for (const k of layerKeys(stageDef.visuals)) pushStreamableKey(keys, k);

    for (const wave of stageDef.waves) {
      for (const sp of wave.spawns) {
        addEnemyBundle(keys, sp.type);
      }
      if (wave.midReinforcements) {
        for (const sp of wave.midReinforcements) {
          addEnemyBundle(keys, sp.type);
        }
      }
      if (wave.bikers) {
        for (const bk of wave.bikers) {
          addEnemyBundle(keys, bk.dismountType);
          pushStreamableKey(keys, `biker-${bk.kind}`);
        }
      }
    }

    // Yujiro drops in on his own.
    if (stageDef.waves.some((w) => w.dadArrives)) addEnemyBundle(keys, 'yujiro');
  } else if (targetKey === 'HorizontalRaceScene' || targetKey === 'VerticalRaceScene') {
    const fallback = targetKey === 'HorizontalRaceScene' ? 'w2-r' : 'w3-r';
    const stage = getStageDef(typeof data?.stageId === 'string' ? data.stageId : fallback);
    for (const k of raceKeys(stage)) pushStreamableKey(keys, k);
    for (const p of stage.radioPortraits ?? []) addPortraitBundle(keys, p);
  } else if (targetKey === 'CutsceneScene') {
    const cutsceneId = typeof data?.cutsceneId === 'string' ? data.cutsceneId : '';
    const def = CUTSCENES[cutsceneId];
    if (def) {
      pushStreamableKey(keys, def.panelKey);
      for (const line of def.lines) {
        addPortraitBundle(keys, line.portraitKey);
      }
    }
  } else if (targetKey === 'CorvidRitualScene') {
    pushStreamableKey(keys, 'bg-alexanderplatz');
    for (const k of layerKeys(getStageDef('w1-3').visuals)) pushStreamableKey(keys, k); // the U8 the hero lost on
    pushStreamableKey(keys, 'corvid-sanctuary');
    pushStreamableKey(keys, 'corvid-elder');
    addPortraitBundle(keys, 'portrait-corvid_elder');
    addPortraitBundle(keys, 'portrait-jk');
  } else if (targetKey === 'EndingScene') {
    pushStreamableKey(keys, 'ending-outline');
  }

  const out: AssetSpec[] = [];
  for (const key of keys) {
    out.push(STREAMABLE_ASSETS[key]);
  }
  return out;
}

function makeAnim(
  scene: Phaser.Scene,
  texture: string,
  name: string,
  frames: readonly number[],
  frameRate: number,
  repeat: number
): void {
  const key = `${texture}:${name}`;
  if (scene.anims.exists(key) || !scene.textures.exists(texture)) return;
  const tex = scene.textures.get(texture);
  const maxFrame = Math.max(0, tex.frameTotal - 2);
  const safeFrames = frames.map((f) => Math.min(f, maxFrame));
  scene.anims.create({
    key,
    frames: scene.anims.generateFrameNumbers(texture, { frames: safeFrames }),
    frameRate,
    repeat
  });
}

function registerHeroAnims(scene: Phaser.Scene, key: string): void {
  const tex = scene.textures.get(key);
  const total = tex.frameTotal - 1;
  const isV4Hero = total >= 100;
  const isV3Hero = total >= 64;
  const isV2Hero = total >= 56;

  if (isV4Hero) {
    makeAnim(scene, key, 'idle', HERO_V4_FRAMES.idle, 6.5, -1);
    makeAnim(scene, key, 'walk', HERO_V4_FRAMES.walk, 18, -1);
    makeAnim(scene, key, 'sprint', HERO_V4_FRAMES.sprint, 15, -1);
    makeAnim(scene, key, 'dodge', HERO_V4_FRAMES.dodge, 20, 0);
    makeAnim(scene, key, 'jump', HERO_V4_FRAMES.jump, 11, 0);
    makeAnim(scene, key, 'jump_takeoff', HERO_V4_FRAMES.jump_takeoff, 8, 0);
    makeAnim(scene, key, 'jump_rise', HERO_V4_FRAMES.jump_rise, 8, 0);
    makeAnim(scene, key, 'jump_apex', HERO_V4_FRAMES.jump_apex, 8, 0);
    makeAnim(scene, key, 'jump_fall', HERO_V4_FRAMES.jump_fall, 8, 0);
    makeAnim(scene, key, 'jump_kick', HERO_V4_FRAMES.jump_kick, 16, 0);
    makeAnim(scene, key, 'jab1', HERO_V4_FRAMES.jab1, 24, 0);
    makeAnim(scene, key, 'jab2', HERO_V4_FRAMES.jab2, 22, 0);
    makeAnim(scene, key, 'finisher', HERO_V4_FRAMES.finisher, 20, 0);
    makeAnim(scene, key, 'back_attack', HERO_V4_FRAMES.back_attack, 20, 0);
    makeAnim(scene, key, 'blitz', HERO_V4_FRAMES.blitz, 20, 0);
    makeAnim(scene, key, 'special_def', HERO_V4_FRAMES.special_def, 18, 0);
    makeAnim(scene, key, 'special_off', HERO_V4_FRAMES.special_off, 16, 0);
    makeAnim(scene, key, 'grapple', HERO_V4_FRAMES.grapple, 10, 0);
    makeAnim(scene, key, 'grapple_knee', HERO_V4_FRAMES.grapple_knee, 14, 0);
    makeAnim(scene, key, 'throw', HERO_V4_FRAMES.throw, 15, 0);
    makeAnim(scene, key, 'hurt', HERO_V4_FRAMES.hurt, 14, 0);
    makeAnim(scene, key, 'knockdown', HERO_V4_FRAMES.knockdown, 10, 0);
    makeAnim(scene, key, 'pickup', HERO_V4_FRAMES.pickup, 12, 0);
    makeAnim(scene, key, 'victory', HERO_V4_FRAMES.victory, 6, -1);
    makeAnim(scene, key, 'weapon_swing_1', HERO_V4_FRAMES.weapon_swing_1, 22, 0);
    makeAnim(scene, key, 'weapon_swing_2', HERO_V4_FRAMES.weapon_swing_2, 22, 0);
    makeAnim(scene, key, 'weapon_swing_3', HERO_V4_FRAMES.weapon_swing_3, 20, 0);
    makeAnim(scene, key, 'weapon_jump', HERO_V4_FRAMES.weapon_jump, 18, 0);
    makeAnim(scene, key, 'weapon_swing', HERO_V4_FRAMES.weapon_swing, 22, 0);
    makeAnim(scene, key, 'weapon_idle_ready', HERO_V4_FRAMES.weapon_idle_ready, 5.5, -1);
    makeAnim(scene, key, 'weapon_heavy_rest', HERO_V4_FRAMES.weapon_heavy_rest, 5.5, -1);
    makeAnim(scene, key, 'weapon_aim', HERO_V4_FRAMES.weapon_aim, 6, -1);
    makeAnim(scene, key, 'weapon_fire_recoil', HERO_V4_FRAMES.weapon_fire_recoil, 14, 0);
    makeAnim(scene, key, 'weapon_shoot', HERO_V4_FRAMES.weapon_shoot, 18, 0);
    makeAnim(scene, key, 'weapon_throw_windup', HERO_V4_FRAMES.weapon_throw_windup, 10, 0);
    makeAnim(scene, key, 'weapon_throw_release', HERO_V4_FRAMES.weapon_throw_release, 12, 0);
    makeAnim(scene, key, 'weapon_throw', HERO_V4_FRAMES.weapon_throw, 16, 0);
    makeAnim(scene, key, 'weapon_special', HERO_V4_FRAMES.weapon_special, 16, 0);
    makeAnim(scene, key, 'weapon_blitz', HERO_V4_FRAMES.weapon_blitz, 18, 0);
  } else if (isV2Hero) {
    makeAnim(scene, key, 'idle', HERO_V2_FRAMES.idle, 5.5, -1);
    makeAnim(scene, key, 'walk', HERO_V2_FRAMES.walk, 18, -1);
    makeAnim(scene, key, 'sprint', HERO_V2_FRAMES.sprint, 12.5, -1);
    makeAnim(scene, key, 'dodge', HERO_V2_FRAMES.dodge, 16, 0);
    makeAnim(scene, key, 'jump', HERO_V2_FRAMES.jump, 8, 0);
    makeAnim(scene, key, 'jump_takeoff', HERO_V2_FRAMES.jump_takeoff, 8, 0);
    makeAnim(scene, key, 'jump_rise', HERO_V2_FRAMES.jump_rise, 8, 0);
    makeAnim(scene, key, 'jump_apex', HERO_V2_FRAMES.jump_apex, 8, 0);
    makeAnim(scene, key, 'jump_fall', HERO_V2_FRAMES.jump_fall, 8, 0);
    makeAnim(scene, key, 'jump_kick', HERO_V2_FRAMES.jump_kick, 14, 0);
    makeAnim(scene, key, 'jab1', HERO_V2_FRAMES.jab1, 22, 0);
    makeAnim(scene, key, 'jab2', HERO_V2_FRAMES.jab2, 20, 0);
    makeAnim(scene, key, 'finisher', HERO_V2_FRAMES.finisher, 17, 0);
    makeAnim(scene, key, 'back_attack', HERO_V2_FRAMES.back_attack, 17, 0);
    makeAnim(scene, key, 'blitz', HERO_V2_FRAMES.blitz, 18, 0);
    makeAnim(scene, key, 'special_def', HERO_V2_FRAMES.special_def, 14, 0);
    makeAnim(scene, key, 'special_off', HERO_V2_FRAMES.special_off, 12, 0);
    makeAnim(scene, key, 'grapple', HERO_V2_FRAMES.grapple, 6, 0);
    makeAnim(scene, key, 'grapple_knee', [17, 16], 14, 0);
    makeAnim(scene, key, 'throw', HERO_V2_FRAMES.throw, 11, 0);
    makeAnim(scene, key, 'hurt', HERO_V2_FRAMES.hurt, 10, 0);
    makeAnim(scene, key, 'knockdown', HERO_V2_FRAMES.knockdown, 5, 0);
    makeAnim(scene, key, 'pickup', HERO_V2_FRAMES.pickup, 8, 0);
    makeAnim(scene, key, 'victory', HERO_V2_FRAMES.victory, 4, -1);
    makeAnim(scene, key, 'weapon_swing_1', HERO_V2_FRAMES.weapon_swing_1, 20, 0);
    makeAnim(scene, key, 'weapon_swing_2', HERO_V2_FRAMES.weapon_swing_2, 20, 0);
    makeAnim(scene, key, 'weapon_swing_3', HERO_V2_FRAMES.weapon_swing_3, 18, 0);
    makeAnim(scene, key, 'weapon_jump', HERO_V2_FRAMES.weapon_jump, 16, 0);
    makeAnim(scene, key, 'weapon_swing', HERO_V2_FRAMES.weapon_swing, 20, 0);

    if (isV3Hero) {
      makeAnim(scene, key, 'weapon_idle_ready', HERO_V3_FRAMES.weapon_idle_ready, 5.5, -1);
      makeAnim(scene, key, 'weapon_heavy_rest', HERO_V3_FRAMES.weapon_heavy_rest, 5.5, -1);
      makeAnim(scene, key, 'weapon_aim', HERO_V3_FRAMES.weapon_aim, 6, -1);
      makeAnim(scene, key, 'weapon_fire_recoil', HERO_V3_FRAMES.weapon_fire_recoil, 14, 0);
      makeAnim(scene, key, 'weapon_shoot', HERO_V3_FRAMES.weapon_shoot, 14, 0);
      makeAnim(scene, key, 'weapon_throw_windup', HERO_V3_FRAMES.weapon_throw_windup, 10, 0);
      makeAnim(scene, key, 'weapon_throw_release', HERO_V3_FRAMES.weapon_throw_release, 12, 0);
      makeAnim(scene, key, 'weapon_throw', HERO_V3_FRAMES.weapon_throw, 14, 0);
      makeAnim(scene, key, 'weapon_special', HERO_V3_FRAMES.weapon_special, 10, 0);
      makeAnim(scene, key, 'weapon_blitz', HERO_V3_FRAMES.weapon_special, 10, 0);
    } else {
      makeAnim(scene, key, 'weapon_blitz', HERO_V2_FRAMES.weapon_blitz, 18, 0);
      makeAnim(scene, key, 'weapon_throw', HERO_V2_FRAMES.weapon_throw, 18, 0);
    }
  } else {
    makeAnim(scene, key, 'idle', HERO_FRAMES.idle, 5, -1);
    makeAnim(scene, key, 'walk', HERO_FRAMES.walk, 15, -1);
    makeAnim(scene, key, 'sprint', HERO_FRAMES.walk, 21, -1);
    makeAnim(scene, key, 'dodge', [HERO_FRAMES.pickup[0], HERO_FRAMES.walk[2]], 8, 0);
    makeAnim(scene, key, 'back_attack', [HERO_FRAMES.finisher[1]], 10, 0);
    makeAnim(scene, key, 'jab1', HERO_FRAMES.jab1, 18, 0);
    makeAnim(scene, key, 'jab2', HERO_FRAMES.jab2, 18, 0);
    makeAnim(scene, key, 'finisher', HERO_FRAMES.finisher, 14, 0);
    makeAnim(scene, key, 'jump', HERO_FRAMES.jump, 6, 0);
    makeAnim(scene, key, 'jump_kick', HERO_FRAMES.jump_kick, 8, 0);
    makeAnim(scene, key, 'blitz', HERO_FRAMES.blitz, 14, 0);
    makeAnim(scene, key, 'special_def', HERO_FRAMES.special_def, 10, 0);
    makeAnim(scene, key, 'special_off', HERO_FRAMES.special_off, 10, 0);
    makeAnim(scene, key, 'grapple', HERO_FRAMES.grapple, 6, 0);
    makeAnim(scene, key, 'grapple_knee', [17, 16], 14, 0);
    makeAnim(scene, key, 'throw', HERO_FRAMES.throw, 10, 0);
    makeAnim(scene, key, 'hurt', HERO_FRAMES.hurt, 8, 0);
    makeAnim(scene, key, 'knockdown', HERO_FRAMES.knockdown, 5, 0);
    makeAnim(scene, key, 'pickup', HERO_FRAMES.pickup, 8, 0);
    makeAnim(scene, key, 'victory', HERO_FRAMES.victory, 4, -1);
    makeAnim(scene, key, 'weapon_swing_1', HERO_FRAMES.weapon_swing_1, 16, 0);
    makeAnim(scene, key, 'weapon_swing_2', HERO_FRAMES.weapon_swing_2, 16, 0);
    makeAnim(scene, key, 'weapon_swing_3', HERO_FRAMES.weapon_swing_3, 14, 0);
    makeAnim(scene, key, 'weapon_blitz', HERO_FRAMES.weapon_blitz, 14, 0);
    makeAnim(scene, key, 'weapon_jump', HERO_FRAMES.weapon_jump, 12, 0);
    makeAnim(scene, key, 'weapon_throw', HERO_FRAMES.weapon_throw, 14, 0);
    makeAnim(scene, key, 'weapon_swing', HERO_FRAMES.weapon_swing, 14, 0);
  }
}

/** Somebody about to hit crouches. These two have a better pose: a raised knee and two raised fists. */
const ENEMY_WINDUP_FRAMES: Readonly<Record<string, readonly number[]>> = {
  'enemy-corner': [16, 19],
  'enemy-docker': [17, 2]
};

export function registerAnimationsForKeys(scene: Phaser.Scene, keys: Iterable<string>): void {
  const heroKeys = new Set(ROSTER_SLOTS.filter((s) => s.unlocked).map((s) => s.textureKey));

  for (const key of keys) {
    if (!scene.textures.exists(key)) continue;

    if (heroKeys.has(key)) {
      registerHeroAnims(scene, key);
      continue;
    }

    const enemyDef = ENEMY_KEY_TO_DEF.get(key);
    if (enemyDef) {
      const total = scene.textures.get(key).frameTotal - 1;
      const isBossSheet = enemyDef.isBoss && !enemyDef.isMidBoss;
      if (isBossSheet && total >= 48) {
        makeAnim(scene, key, 'idle', BOSS_V4_FRAMES.idle, 6.5, -1);
        makeAnim(scene, key, 'walk', BOSS_V4_FRAMES.walk, 12, -1);
        makeAnim(scene, key, 'attack1', BOSS_V4_FRAMES.attack1, 14, 0);
        makeAnim(scene, key, 'attack2', BOSS_V4_FRAMES.attack2, 14, 0);
        makeAnim(scene, key, 'guard', BOSS_V4_FRAMES.guard, 10, 0);
        makeAnim(scene, key, 'roar', BOSS_V4_FRAMES.roar, 10, 0);
        makeAnim(scene, key, 'hurt', BOSS_V4_FRAMES.hurt, 12, 0);
        makeAnim(scene, key, 'knockdown', BOSS_V4_FRAMES.knockdown, 10, 0);
        makeAnim(scene, key, 'windup', BOSS_V4_FRAMES.windup, 10, 0);
      } else if (!isBossSheet && total >= 24) {
        makeAnim(scene, key, 'idle', ENEMY_V4_FRAMES.idle, 5.5, -1);
        makeAnim(scene, key, 'walk', ENEMY_V4_FRAMES.walk, 11, -1);
        makeAnim(scene, key, 'attack1', ENEMY_V4_FRAMES.attack1, 12, 0);
        makeAnim(scene, key, 'attack2', ENEMY_V4_FRAMES.attack2, 12, 0);
        makeAnim(scene, key, 'guard', ENEMY_V4_FRAMES.guard, 8, 0);
        makeAnim(scene, key, 'hurt', ENEMY_V4_FRAMES.hurt, 10, 0);
        makeAnim(scene, key, 'knockdown', ENEMY_V4_FRAMES.knockdown, 8, 0);
        makeAnim(scene, key, 'windup', ENEMY_WINDUP_FRAMES[key] ?? [16, 17], 12, 0);
        if (total >= 36) {
          makeAnim(scene, key, 'grappled', ENEMY_V4_36_FRAMES.grappled, 5.5, -1);
          makeAnim(scene, key, 'grappled_hit', ENEMY_V4_36_FRAMES.grappled_hit, 10, 0);
          makeAnim(scene, key, 'thrown_lift', ENEMY_V4_36_FRAMES.thrown_lift, 12, -1);
          makeAnim(scene, key, 'thrown_spin', ENEMY_V4_36_FRAMES.thrown_spin, 15, -1);
          makeAnim(scene, key, 'thrown_rebound', ENEMY_V4_36_FRAMES.thrown_rebound, 8, 0);
          makeAnim(scene, key, 'grapple_break', ENEMY_V4_36_FRAMES.grapple_break, 8, 0);
        } else if (total >= 30) {
          makeAnim(scene, key, 'grappled', ENEMY_V4_30_FRAMES.grappled, 5.5, -1);
          makeAnim(scene, key, 'grappled_hit', ENEMY_V4_30_FRAMES.grappled_hit, 10, 0);
          makeAnim(scene, key, 'thrown_lift', ENEMY_V4_30_FRAMES.thrown_lift, 6, 0);
          makeAnim(scene, key, 'thrown_spin', ENEMY_V4_30_FRAMES.thrown_spin, 10, -1);
          makeAnim(scene, key, 'grapple_break', ENEMY_V4_30_FRAMES.grapple_break, 8, 0);
        }
      } else if (isBossSheet && total >= 16) {
        // 20-frame sheets carry a wind-up in frame 3 and extra breathing, tremble, roar and dizzy poses.
        const full = total >= 20;
        makeAnim(scene, key, 'idle', full ? [0, 16] : BOSS_EXTENDED_FRAMES.idle, full ? 2.4 : 4, -1);
        makeAnim(scene, key, 'walk', BOSS_EXTENDED_FRAMES.walk, 10, -1);
        makeAnim(scene, key, 'attack1', BOSS_EXTENDED_FRAMES.attack1, 8, 0);
        makeAnim(scene, key, 'attack2', BOSS_EXTENDED_FRAMES.attack2, 8, 0);
        makeAnim(scene, key, 'guard', BOSS_EXTENDED_FRAMES.guard, 6, 0);
        makeAnim(scene, key, 'roar', full ? [15, 18] : BOSS_EXTENDED_FRAMES.roar, full ? 8 : 6, full ? -1 : 0);
        if (full) {
          makeAnim(scene, key, 'windup', [3, 17], 16, -1);
          makeAnim(scene, key, 'dizzy', [6, 19], 5, -1);
        }
        makeAnim(scene, key, 'hurt', BOSS_EXTENDED_FRAMES.hurt, 8, 0);
        makeAnim(scene, key, 'knockdown', BOSS_EXTENDED_FRAMES.knockdown, 5, 0);
        // The beast never guards: its guard slot holds the claw wind-up. The human one steps back with the quill low.
        if (enemyDef.role === 'boss_beast' || enemyDef.role === 'boss_jk') makeAnim(scene, key, 'windup', BOSS_EXTENDED_FRAMES.guard, 8, 0);
      } else if (total >= 16) {
        makeAnim(scene, key, 'idle', ENEMY_EXTENDED_FRAMES.idle, 4, -1);
        makeAnim(scene, key, 'walk', ENEMY_EXTENDED_FRAMES.walk, 10, -1);
        makeAnim(scene, key, 'attack1', ENEMY_EXTENDED_FRAMES.attack1, 8, 0);
        makeAnim(scene, key, 'attack2', ENEMY_EXTENDED_FRAMES.attack2, 8, 0);
        makeAnim(scene, key, 'guard', ENEMY_EXTENDED_FRAMES.guard, 6, 0);
        if (key !== 'miniboss-jock') makeAnim(scene, key, 'windup', [2], 8, 0);
        makeAnim(scene, key, 'hurt', ENEMY_EXTENDED_FRAMES.hurt, 8, 0);
        makeAnim(scene, key, 'knockdown', ENEMY_EXTENDED_FRAMES.knockdown, 5, 0);
      } else {
        makeAnim(scene, key, 'idle', ENEMY_FRAMES.idle, 4, -1);
        makeAnim(scene, key, 'walk', ENEMY_FRAMES.walk, 8, -1);
        makeAnim(scene, key, 'attack1', ENEMY_FRAMES.attack1, 8, 0);
        makeAnim(scene, key, 'attack2', ENEMY_FRAMES.attack2, 8, 0);
        makeAnim(scene, key, 'guard', ENEMY_FRAMES.guard, 6, 0);
        makeAnim(scene, key, 'hurt', ENEMY_FRAMES.hurt, 8, 0);
        makeAnim(scene, key, 'knockdown', ENEMY_FRAMES.knockdown, 5, 0);
      }
      continue;
    }

    if (BIKER_KEYS.has(key)) {
      makeAnim(scene, key, 'ride', BIKER_FRAMES.ride, 12, -1);
      makeAnim(scene, key, 'attack', BIKER_FRAMES.attack, 8, 0);
      makeAnim(scene, key, 'hurt', BIKER_FRAMES.hurt, 8, 0);
      continue;
    }

    if (key === 'mutation-jk') {
      makeAnim(scene, key, 'mutate', [0, 0, 1, 1, 2, 3, 4, 5, 6, 7], 3.6, 0);
      continue;
    }

    if (key === 'fx') {
      makeAnim(scene, 'fx', 'hit_light', FX_FRAMES.hit_light, 20, 0);
      makeAnim(scene, 'fx', 'hit_heavy', FX_FRAMES.hit_heavy, 18, 0);
      makeAnim(scene, 'fx', 'smoke', FX_FRAMES.smoke, 12, 0);
      makeAnim(scene, 'fx', 'star_burst', FX_FRAMES.star_burst, 14, 0);
      makeAnim(scene, 'fx', 'rage_ring', FX_FRAMES.rage_ring, 14, 0);
      makeAnim(scene, 'fx', 'death_glare', FX_FRAMES.death_glare, 16, 0);
      makeAnim(scene, 'fx', 'swap_warp', FX_FRAMES.swap_warp, 16, 0);
      makeAnim(scene, 'fx', 'slash_arc', FX_FRAMES.slash_arc, 18, 0);
      makeAnim(scene, 'fx', 'debris_wood', FX_FRAMES.debris_wood, 14, 0);
      makeAnim(scene, 'fx', 'debris_glass', FX_FRAMES.debris_glass, 14, 0);
      makeAnim(scene, 'fx', 'debris_crystal', FX_FRAMES.debris_crystal, 14, 0);
      makeAnim(scene, 'fx', 'dust_puff', FX_FRAMES.dust_puff, 14, 0);
      makeAnim(scene, 'fx', 'shock_ring', FX_FRAMES.shock_ring, 14, 0);
    } else if (key === 'fx-weapons') {
      makeAnim(scene, 'fx-weapons', 'fizz_bomb', FX_WEAPON_ANIMS.fizz_bomb, 12, -1);
      makeAnim(scene, 'fx-weapons', 'fizz_splash', FX_WEAPON_ANIMS.fizz_splash, 12, 0);
    } else if (key === 'go-arrow') {
      makeAnim(scene, 'go-arrow', 'flash', [0, 1], 4, -1);
    } else if (key === 'seagull') {
      makeAnim(scene, 'seagull', 'flap', [0, 1, 2, 1], 9, -1);
    } else if (key === 'corvid') {
      makeAnim(scene, 'corvid', 'perch', [0, 0, 0, 1], 2, -1);
      makeAnim(scene, 'corvid', 'fly', [2, 3], 10, -1);
    } else if (key === 'corvid-sanctuary') {
      makeAnim(scene, 'corvid-sanctuary', 'idle', CORVID_SANCTUARY_FRAMES.idle, 3, -1);
      makeAnim(scene, 'corvid-sanctuary', 'tilt', CORVID_SANCTUARY_FRAMES.tilt, 4, 0);
      makeAnim(scene, 'corvid-sanctuary', 'ruffle', CORVID_SANCTUARY_FRAMES.ruffle, 6, 0);
      makeAnim(scene, 'corvid-sanctuary', 'caw', CORVID_SANCTUARY_FRAMES.caw, 7, 0);
      makeAnim(scene, 'corvid-sanctuary', 'hop', CORVID_SANCTUARY_FRAMES.hop, 10, 0);
      makeAnim(scene, 'corvid-sanctuary', 'liftoff', CORVID_SANCTUARY_FRAMES.liftoff, 11, 0);
      makeAnim(scene, 'corvid-sanctuary', 'land', CORVID_SANCTUARY_FRAMES.land, 10, 0);
      makeAnim(scene, 'corvid-sanctuary', 'fly', CORVID_SANCTUARY_FRAMES.fly, 11, -1);
      makeAnim(scene, 'corvid-sanctuary', 'soar', CORVID_SANCTUARY_FRAMES.soar, 8, -1);
    } else if (key === 'corvid-elder') {
      makeAnim(scene, 'corvid-elder', 'idle', CORVID_ELDER_FRAMES.idle, 3, -1);
      makeAnim(scene, 'corvid-elder', 'nod', CORVID_ELDER_FRAMES.nod, 5, 0);
      makeAnim(scene, 'corvid-elder', 'speak', CORVID_ELDER_FRAMES.speak, 5, -1);
      makeAnim(scene, 'corvid-elder', 'summon', CORVID_ELDER_FRAMES.summon, 6, -1);
      makeAnim(scene, 'corvid-elder', 'hover', CORVID_ELDER_FRAMES.hover, 6, -1);
    } else if (key === 'corvid-fx') {
      makeAnim(scene, 'corvid-fx', 'burst', [2, 3], 12, 0);
    } else if (key === 'bin-lid') {
      makeAnim(scene, 'bin-lid', 'spin', [0, 1, 2, 3], 18, -1);
    } else if (key === 'super-danny') {
      makeAnim(scene, 'super-danny', 'encore', HERO_SUPER_FRAMES.danny, 10, 0);
    }
  }
}

const STREAMABLE_ANIM_SUFFIXES = [
  'idle',
  'walk',
  'attack1',
  'attack2',
  'guard',
  'roar',
  'hurt',
  'knockdown',
  'windup',
  'dizzy',
  'mutate',
  'grappled',
  'grappled_hit',
  'thrown_lift',
  'thrown_spin',
  'thrown_rebound',
  'grapple_break',
  'ride',
  'attack',
  'tilt',
  'ruffle',
  'caw',
  'hop',
  'liftoff',
  'land',
  'fly',
  'soar',
  'nod',
  'speak',
  'summon',
  'hover',
  'burst'
] as const;

// This module also runs in Node (tests, asset checks), so it may use Phaser's types but not its values.
const SCENE_SHUTDOWN = 8; // Phaser.Scenes.SHUTDOWN

/** Every texture some running or paused scene still draws. Removing one of these stops the game loop for good. */
function texturesOnScreen(scene: Phaser.Scene): Set<string> {
  const used = new Set<string>();
  const visit = (objects: Phaser.GameObjects.GameObject[]) => {
    for (const obj of objects) {
      const { texture, list } = obj as Phaser.GameObjects.Image & Phaser.GameObjects.Container;
      if (texture) used.add(texture.key);
      if (Array.isArray(list)) visit(list);
    }
  };
  for (const { sys } of scene.game.scene.scenes) {
    if (sys.settings.status < SCENE_SHUTDOWN) visit(sys.displayList?.list ?? []);
  }
  return used;
}

export function unloadStaleStreamedAssets(scene: Phaser.Scene, keepKeys: Set<string>): void {
  const animMgr = scene.anims;
  const onScreen = texturesOnScreen(scene);

  for (const key of Object.keys(STREAMABLE_ASSETS)) {
    if (keepKeys.has(key) || onScreen.has(key)) continue;
    if (!scene.textures.exists(key)) continue;

    for (const suf of STREAMABLE_ANIM_SUFFIXES) {
      const animKey = `${key}:${suf}`;
      if (animMgr.exists(animKey)) {
        animMgr.remove(animKey);
      }
    }
    scene.textures.remove(key);
  }
}

/**
 * Everything is loaded once at boot and kept, so no scene change ever waits. Only machines that report 1 GB of
 * memory or less (or `?stream=1`) load art per scene and drop it again.
 */
export function streamsArt(): boolean {
  const memoryGb = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  return memoryGb <= 1 || new URLSearchParams(window.location.search).get('stream') === '1';
}

export function queueAssets(load: Phaser.Loader.LoaderPlugin, specs: readonly AssetSpec[]): void {
  for (const spec of specs) {
    if (spec.kind === 'spritesheet') {
      load.spritesheet(spec.key, assetUrl(spec.path), {
        frameWidth: spec.frameWidth ?? 120,
        frameHeight: spec.frameHeight ?? 120
      });
    } else {
      load.image(spec.key, assetUrl(spec.path));
    }
  }
}

export interface SceneLoaderPayload {
  targetKey: string;
  targetData?: object;
  required: AssetSpec[];
  missing: AssetSpec[];
}

export function startSceneWithAssets(
  fromScene: Phaser.Scene,
  targetKey: string,
  data?: object
): void {
  if (targetKey === 'SceneLoaderScene' || targetKey === 'BootScene') {
    fromScene.scene.start(targetKey, data);
    return;
  }

  const required = getRequiredAssetsForScene(targetKey, data as Record<string, unknown> | undefined);
  const keepKeys = new Set(required.map((s) => s.key));
  const missing = required.filter((s) => !fromScene.textures.exists(s.key));

  if (missing.length === 0) {
    // start() only queues the change: the old scene draws one more frame with its own art.
    if (streamsArt()) {
      const target = fromScene.scene.get(targetKey);
      target.events.once('create', () => unloadStaleStreamedAssets(target, keepKeys));
    }
    fromScene.scene.start(targetKey, data);
    return;
  }

  const payload: SceneLoaderPayload = {
    targetKey,
    targetData: data,
    required,
    missing
  };
  fromScene.scene.start('SceneLoaderScene', payload);
}
