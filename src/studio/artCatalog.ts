import { CUTSCENES } from '../data/cutscenes';
import { ENEMY_DEFS } from '../data/enemies';
import { ALL_STAGES } from '../data/worlds';
import { PORTRAIT_ANIM_MAP } from '../systems/PortraitTalkController';

/** Everything the Art tab lists. Portraits, scenes and stage layers come from game data, so they never go stale. */
export type ArtGroupId = 'portraits' | 'key' | 'parallax' | 'roads' | 'sheets';

export interface ArtItem {
  title: string;
  path: string;
  group: ArtGroupId;
  note: string;
  alphaBackdrop?: boolean;
  badge?: string;
}

export interface ArtGroupMeta {
  id: ArtGroupId;
  title: string;
  subtitle: string;
}

export const ART_GROUPS: readonly ArtGroupMeta[] = [
  { id: 'portraits', title: 'PORTRAITS, TALKING STRIPS & HUD ICONS', subtitle: '96×96 portraits · 384×96 four-frame strips · 36×36 HUD icons' },
  { id: 'key', title: 'KEY ART & SCENES', subtitle: '480×360 full-screen art and cutscene scenes' },
  { id: 'parallax', title: 'STAGE LAYERS (SKY · FAR · MID · WALL · FG)', subtitle: 'Checkered backdrop shows the real alpha cutouts' },
  { id: 'roads', title: 'ROADS', subtitle: 'Seamless walkable ground and the two race tracks' },
  { id: 'sheets', title: 'WORLD, WEAPON, CROW & RACE SHEETS + FONTS', subtitle: 'Props, items, held weapons, hand clasps, FX, races and bitmap fonts' }
];

const art = (key: string) => `../assets/art/${key}.png`;

const portraitItems: ArtItem[] = Object.entries(PORTRAIT_ANIM_MAP).flatMap(([key, anim]): ArtItem[] => {
  const id = key.replace('portrait-', '');
  const name = id.replace(/^boss_/, '').replace(/[-_]/g, ' ').toUpperCase();
  return [
    { title: `${name} strip`, path: art(anim), group: 'portraits', note: '384×96 · closed / half-open / open / shout', alphaBackdrop: true, badge: '4F' },
    { title: `${name} portrait`, path: art(key), group: 'portraits', note: '96×96', alphaBackdrop: true },
    { title: `${name} HUD icon`, path: art(`hud-${id}`), group: 'portraits', note: '36×36', alphaBackdrop: true, badge: 'HUD' }
  ];
});

const sceneItems: ArtItem[] = [...new Map(Object.values(CUTSCENES).map((c) => [c.panelKey, c.title])).entries()].map(
  ([key, title]) => ({ title: `Scene: ${title}`, path: art(key), group: 'key', note: '480×360 · cutscene' })
);

const LAYER_BADGE: Record<string, string> = { sky: 'L0 SKY', far: 'L1 FAR', mid: 'L2 MID', fg: 'L4 FG', wall: 'WALL' };

const layerItems: ArtItem[] = (() => {
  const usedBy = new Map<string, string[]>();
  const use = (key: string | undefined, stage: string) => {
    if (key) usedBy.set(key, [...(usedBy.get(key) ?? []), stage]);
  };
  for (const stage of ALL_STAGES) {
    const race = stage.horizontalRace ?? stage.verticalRace;
    const keys = race
      ? [race.skyKey, race.roadKey, stage.verticalRace?.wallKey]
      : [
          stage.visuals.sky.textureKey,
          stage.visuals.farLandmark.textureKey,
          stage.visuals.midground.textureKey,
          stage.visuals.road.textureKey,
          stage.visuals.foreground?.textureKey,
          stage.visuals.midDynamicKey
        ];
    for (const key of new Set(keys)) use(key, stage.stageNumber);
  }
  return [...usedBy].map(([key, stages]): ArtItem => {
    const [kind, ...rest] = key.split('-');
    const road = kind === 'road';
    return {
      title: `${kind[0].toUpperCase()}${kind.slice(1)}: ${rest.join(' ')}`,
      path: art(key),
      group: road ? 'roads' : 'parallax',
      note: `Used in ${stages.join(', ')}`,
      alphaBackdrop: !road,
      badge: LAYER_BADGE[kind]
    };
  });
})();

export const ART_CATALOG: ArtItem[] = [
  ...portraitItems,
  { title: 'Title', path: art('title-bg'), group: 'key', note: '480×360' },
  { title: 'World map', path: art('world-map-bg'), group: 'key', note: '480×360' },
  { title: 'Alexanderplatz', path: art('bg-alexanderplatz'), group: 'key', note: '480×360 · crow ceremony' },
  { title: 'Ending', path: art('ending-outline'), group: 'key', note: '480×360 · the outline in the doorway' },
  ...sceneItems,
  ...layerItems,
  { title: 'Held Weapons (12f · 4-Archetype Grips)', path: '../assets/sprites/held-weapons.png', group: 'sheets', note: '720×60 · 12×1 melee, guns & thrown packs w/ per-weapon grip & muzzle', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Pickups & Items Sheet (18f)', path: '../assets/sprites/items.png', group: 'sheets', note: '648×36 · 18×1 food, score & all 12 weapons (incl. 5 v3.0 ranged/thrown)', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Foreground Hand-Clasps Sheet (24f)', path: '../assets/sprites/hand-clasps.png', group: 'sheets', note: '64×96 · 4×6 of 16×16 (4 grip styles × 6 hero rows for 3-layer occlusion)', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Ranged & Thrown Weapon FX (12f)', path: '../assets/sprites/fx-weapons.png', group: 'sheets', note: '288×96 · 6×2 of 48×48 muzzles, bolts, brass casing, fizz-bomb & splash', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Sanctuary Raven Sheet (16f)', path: '../assets/sprites/corvid-sanctuary.png', group: 'sheets', note: '16 frames · 64×48 · 4×4 living Alexanderplatz flock', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Elder Corvid Full-Body (8f)', path: '../assets/sprites/corvid-elder.png', group: 'sheets', note: '8 frames · 96×80 · 4×2 Raven Oracle sage', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Brexit Turbo Bikes (16f)', path: '../assets/sprites/race-bikes.png', group: 'sheets', note: '16 frames · 96×96 · 4×4 Danny / Brian / Arin / Jimothy hover-bikes', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Brexit Hazards & Drone (12f)', path: '../assets/sprites/race-hazards.png', group: 'sheets', note: '12 frames · 96×96 · 6×2 barrier, red tape, ramp, coins, bus, courier, drone, toll booth', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Getaway Convertible (16f)', path: '../assets/sprites/vertical-bikes.png', group: 'sheets', note: '16 frames · 64×64 · 4×4 top-down pink convertible, one driver per row', alphaBackdrop: true, badge: 'V2.1' },
  { title: 'Getaway Hazards & Airship (10f)', path: '../assets/sprites/vertical-hazards.png', group: 'sheets', note: '10 frames · 96×96 · 5×2 road block, spikes, boost, orbs, helicopter, turret, airship', alphaBackdrop: true, badge: 'V2.1' },
  { title: 'The Kraken (6f)', path: '../assets/sprites/race-kraken.png', group: 'sheets', note: '6 frames · 192×144 · 3×2 boss of the Brexit race', alphaBackdrop: true },
  { title: 'Kraken Arms & Water (8f)', path: '../assets/sprites/race-kraken-arms.png', group: 'sheets', note: '8 frames · 112×112 · 4×2 tentacle, customs stamp, bus, splash, water', alphaBackdrop: true },
  { title: 'Laser Dinosaur (6f)', path: '../assets/sprites/race-laserdino.png', group: 'sheets', note: '6 frames · 160×160 · 3×2 boss of the sky highway', alphaBackdrop: true },
  { title: 'Laser Shark (4f)', path: '../assets/sprites/race-lasershark.png', group: 'sheets', note: '4 frames · 64×88 · 4×1 top-down', alphaBackdrop: true },
  { title: 'World Props Sheet', path: '../assets/sprites/props.png', group: 'sheets', note: '17 frames · 72×96 · footAnchorY 88', alphaBackdrop: true },
  { title: 'Combat & Weapon FX Sheet', path: '../assets/sprites/fx.png', group: 'sheets', note: '30 frames · 72×72 · 6×5 incl. slash arcs', alphaBackdrop: true },
  { title: 'Corvid Flock Sheet (Combat)', path: '../assets/sprites/corvid.png', group: 'sheets', note: '4 frames · 48×36 · Berlin combat ravens', alphaBackdrop: true },
  { title: 'Corvid Feather & Wing FX', path: '../assets/sprites/corvid-fx.png', group: 'sheets', note: '4 frames · 36×36 · sacred feathers', alphaBackdrop: true },
  { title: 'Glasgow Seagull Sheet', path: '../assets/sprites/seagull.png', group: 'sheets', note: '3 frames · 48×36 · food thief gull', alphaBackdrop: true },
  { title: 'GO! Arrow Sheet', path: '../assets/sprites/go-arrow.png', group: 'sheets', note: '2 frames · 96×48 · beveled arcade arrow', alphaBackdrop: true },
  { title: 'Sprite QA Contact Sheet', path: '../assets/sprites/_qa_preview.png', group: 'sheets', note: 'All extracted sheets side-by-side', alphaBackdrop: true },
  { title: 'Arcade BMFont (8px)', path: '../assets/font/arcade-font.png', group: 'sheets', note: '8×8 integer bitmap font (8/16/24px)', alphaBackdrop: true },
  { title: 'Arcade BMFont (12px)', path: '../assets/font/arcade-font-12.png', group: 'sheets', note: '12px native modern-retro BMFont', alphaBackdrop: true }
];

interface PortraitShowcaseDef {
  id: string;
  portraitKey: string;
  name: string;
  role: 'hero' | 'boss' | 'npc';
  roleBadge: string;
  animPath: string;
  fallbackPath: string;
  moodLabels: readonly [string, string, string, string];
}

const HERO_NAMES: Record<string, string> = { danny: 'DANNY SEXBANG', brian: 'NINJA BRIAN', arin: 'ARIN HANSON', jimothy: 'JIMOTHY' };

/** One talking-portrait card per speaker. */
export const PORTRAIT_SHOWCASE_DEFS: readonly PortraitShowcaseDef[] = Object.entries(PORTRAIT_ANIM_MAP).map(([portraitKey, anim]) => {
  const id = portraitKey.replace('portrait-', '');
  const boss = Object.values(ENEMY_DEFS).find((def) => def.portraitKey === portraitKey);
  const hero = HERO_NAMES[id];
  return {
    id,
    portraitKey,
    name: hero ?? boss?.displayName ?? id.replace(/[-_]/g, ' ').toUpperCase(),
    role: hero ? 'hero' : boss ? 'boss' : 'npc',
    roleBadge: hero ? 'HERO' : boss ? 'BOSS' : 'STORY',
    animPath: art(anim),
    fallbackPath: art(portraitKey),
    moodLabels: ['CLOSED', id === 'brian' ? 'HALF-LID BLINK' : 'HALF-OPEN TALK', id === 'brian' ? 'CALM BLINK' : 'OPEN TALK', 'SHOUT (f3)']
  };
});
