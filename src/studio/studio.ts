import { fmSynth, MUSIC_TRACK_CATALOG, SFX_CATALOG } from '../audio/fmSynth';
import { ENTITY_SIZE_PROFILES } from '../data/entitySizes';
import {
  BIKER_FRAMES,
  BIKER_SHEET,
  CORVID_FX_SHEET,
  CORVID_SHEET,
  ENEMY_FRAMES,
  FX_FRAMES,
  FX_SHEET,
  GO_ARROW_SHEET,
  HELD_WEAPON_FRAMES,
  HELD_WEAPONS_SHEET,
  HERO_FRAMES,
  HERO_PORTRAIT_ANIM_SHEET,
  HERO_SHEET,
  ITEM_FRAMES,
  ITEMS_SHEET,
  PROP_FRAMES,
  PROPS_SHEET,
  SEAGULL_SHEET
} from '../data/spriteFrames';
import { CHARACTER_BRIEFS, STORY_NODES, STORY_PHASES, type CharacterBrief } from '../data/storyArc';
import { WEAPON_SOCKETS, type FistSocket } from '../data/weaponSockets';
import { FEATURE_FLAG_CATALOG, featureFlags, type FeatureFlagKey, type FeatureFlagMeta } from '../systems/FeatureFlags';
import type { EntitySizeClass, FighterId } from '../types/game';

// Apply any session `?ff=...` overrides passed directly to /studio/
featureFlags.applyUrlOverrides();

// ---------------------------------------------------------------------------
// Shared Game Launch URL Helper (merges active ?ff= overrides cleanly)
// ---------------------------------------------------------------------------

function buildGameHref(baseQuery: string, forceIncludeAllIfDefault = false): string {
  const cleanBase = baseQuery.replace(/^\?/, '');
  const diffVal = featureFlags.toQueryValue(false);
  const ffVal = diffVal || (forceIncludeAllIfDefault ? featureFlags.toQueryValue(true) : '');
  if (!cleanBase && !ffVal) return '../';
  if (!ffVal) return `../?${cleanBase}`;
  if (!cleanBase) return `../?ff=${ffVal}`;
  return `../?${cleanBase}&ff=${ffVal}`;
}

function syncAllGameLinks(): void {
  document.querySelectorAll<HTMLAnchorElement>('a[data-game-link]').forEach((link) => {
    const base = link.dataset.gameLink ?? '';
    link.href = buildGameHref(base, false);
  });
}

// ---------------------------------------------------------------------------
// Extended Weapon Socket Type (supports both v1.1 and expanded v1.2 sockets)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Art & Screens Catalog (Organized by V1.2 Category)
// ---------------------------------------------------------------------------

type ArtGroupId = 'portraits' | 'key' | 'parallax' | 'roads' | 'sheets';

interface ArtItem {
  title: string;
  path: string;
  group: ArtGroupId;
  note: string;
  alphaBackdrop?: boolean;
  badge?: string;
}

interface ArtGroupMeta {
  id: ArtGroupId;
  title: string;
  subtitle: string;
}

const ART_GROUPS: readonly ArtGroupMeta[] = [
  {
    id: 'portraits',
    title: 'PORTRAITS, ANIMATED HERO STRIPS & HUD ICONS',
    subtitle: '96×96 portraits · 288×96 3-frame hero strips (neutral / blink-talk / battle-shout) · 36×36 HUD icons'
  },
  {
    id: 'key',
    title: 'KEY ART & CUTSCENES',
    subtitle: '480×360 full-screen art & 480×168 cutscene panels (modern-retro 1:1 native resolution)'
  },
  {
    id: 'parallax',
    title: 'STAGE PARALLAX LAYERS (SKY · FAR · MID · FG)',
    subtitle: 'Checkered dark-grid backdrop verifies real alpha cutouts on far-*, mid-*, and fg-* layers'
  },
  {
    id: 'roads',
    title: 'COHESIVE AI ROADS (256×150 SEAMLESS)',
    subtitle: '9 painted modern-retro road tiles including the new Underground Fight Dome pit floor'
  },
  {
    id: 'sheets',
    title: 'COHESIVE WORLD SPRITESHEETS & BMFONTS',
    subtitle: 'Upgraded AI-painted props, items, held weapons, combat FX, creatures, and dual integer BMFonts'
  }
];

const ART_CATALOG: ArtItem[] = [
  // ---- PORTRAITS & ANIMATED HERO STRIPS ----
  {
    title: 'Danny Animated Strip (3f)',
    path: '../assets/art/portrait-danny-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 neutral / blink / shout',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  {
    title: 'Ninja Brian Animated Strip (3f)',
    path: '../assets/art/portrait-brian-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 neutral / glare / shout',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  {
    title: 'Arin Animated Strip (3f)',
    path: '../assets/art/portrait-arin-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 neutral / talk / rage',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  { title: 'Danny Portrait', path: '../assets/art/portrait-danny.png', group: 'portraits', note: '96×96 · Hero', alphaBackdrop: true },
  { title: 'Ninja Brian Portrait', path: '../assets/art/portrait-brian.png', group: 'portraits', note: '96×96 · Hero', alphaBackdrop: true },
  { title: 'Arin Portrait', path: '../assets/art/portrait-arin.png', group: 'portraits', note: '96×96 · Hero (burgundy hoodie)', alphaBackdrop: true },
  { title: 'Baki Hanma Portrait', path: '../assets/art/portrait-boss_baki.png', group: 'portraits', note: '96×96 · Baki manga style', alphaBackdrop: true },
  { title: 'Yujiro Hanma Portrait', path: '../assets/art/portrait-boss_yujiro.png', group: 'portraits', note: '96×96 · The Ogre', alphaBackdrop: true },
  { title: 'Elder Corvid Portrait', path: '../assets/art/portrait-corvid_elder.png', group: 'portraits', note: '96×96 · Raven Oracle', alphaBackdrop: true },
  { title: 'Sven Portrait', path: '../assets/art/portrait-boss_sven.png', group: 'portraits', note: '96×96 · Gatekeeper', alphaBackdrop: true },
  { title: 'Lord Conehead Portrait', path: '../assets/art/portrait-boss_cone.png', group: 'portraits', note: '96×96 · W1 Boss', alphaBackdrop: true },
  { title: 'J.K. Scowling Portrait', path: '../assets/art/portrait-jk.png', group: 'portraits', note: '96×96 · Final Boss', alphaBackdrop: true },
  { title: 'HUD Icon: Danny', path: '../assets/art/hud-danny.png', group: 'portraits', note: '36×36 · HUD badge', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: Brian', path: '../assets/art/hud-brian.png', group: 'portraits', note: '36×36 · HUD badge', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: Arin', path: '../assets/art/hud-arin.png', group: 'portraits', note: '36×36 · HUD badge', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: Baki', path: '../assets/art/hud-boss_baki.png', group: 'portraits', note: '36×36 · Boss HUD', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: Yujiro', path: '../assets/art/hud-boss_yujiro.png', group: 'portraits', note: '36×36 · Boss HUD', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: Elder Corvid', path: '../assets/art/hud-corvid_elder.png', group: 'portraits', note: '36×36 · Sanctuary HUD', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: Sven', path: '../assets/art/hud-boss_sven.png', group: 'portraits', note: '36×36 · Boss HUD', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: Conehead', path: '../assets/art/hud-boss_cone.png', group: 'portraits', note: '36×36 · Boss HUD', alphaBackdrop: true, badge: 'HUD' },
  { title: 'HUD Icon: J.K. Scowling', path: '../assets/art/hud-jk.png', group: 'portraits', note: '36×36 · Boss HUD', alphaBackdrop: true, badge: 'HUD' },

  // ---- KEY ART & CUTSCENES ----
  { title: 'Title Key Art', path: '../assets/art/title-bg.png', group: 'key', note: '480×360 · Glasgow neon rain' },
  { title: 'Birthday Ending', path: '../assets/art/ending-birthday.png', group: 'key', note: '480×360 · Victory celebration' },
  { title: 'Corvid Sanctuary', path: '../assets/art/bg-corvid-sanctuary.png', group: 'key', note: '480×360 · Full-screen ritual scene' },
  { title: 'World Map', path: '../assets/art/world-map-bg.png', group: 'key', note: '480×360 · Glasgow -> Berlin -> Fantasy' },
  { title: 'Cutscene: Intro', path: '../assets/art/cutscene-intro.png', group: 'key', note: '480×168 · Prologue panel' },
  { title: 'Cutscene: Berlin', path: '../assets/art/cutscene-berlin.png', group: 'key', note: '480×168 · Kreuzberg intro' },
  { title: 'Cutscene: Corvid', path: '../assets/art/cutscene-corvid.png', group: 'key', note: '480×168 · Sanctuary panel' },
  { title: 'Cutscene: Baki', path: '../assets/art/cutscene-baki.png', group: 'key', note: '480×168 · Underground Dome panel' },
  { title: 'Cutscene: Fantasy', path: '../assets/art/cutscene-fantasy.png', group: 'key', note: '480×168 · Final Act panel' },

  // ---- STAGE PARALLAX LAYERS (SKY, FAR, MID, FG — ALL ON CHECKERED BACKDROP) ----
  // Layer 0 Skies (768x156)
  { title: 'Sky: Glasgow Night', path: '../assets/art/sky-glasgow-night.png', group: 'parallax', note: '768×156 · W1-1 / W1-2 L0 (0.12x)', alphaBackdrop: true, badge: 'L0 SKY' },
  { title: 'Sky: Glasgow Rift', path: '../assets/art/sky-glasgow-rift.png', group: 'parallax', note: '768×156 · W1-3 Clyde Rift L0 (0.12x)', alphaBackdrop: true, badge: 'L0 SKY' },
  { title: 'Sky: Berlin Night', path: '../assets/art/sky-berlin-night.png', group: 'parallax', note: '768×156 · W2-1 Midnight L0 (0.12x)', alphaBackdrop: true, badge: 'L0 SKY' },
  { title: 'Sky: Berlin Underground', path: '../assets/art/sky-berlin-underground.png', group: 'parallax', note: '768×156 · W2-2 / W2-3 Vault L0', alphaBackdrop: true, badge: 'L0 SKY' },
  { title: 'Sky: Fantasy Meadow', path: '../assets/art/sky-fantasy-meadow.png', group: 'parallax', note: '768×156 · W3-1 Sunset L0 (0.12x)', alphaBackdrop: true, badge: 'L0 SKY' },
  { title: 'Sky: Fantasy Clouds', path: '../assets/art/sky-fantasy-clouds.png', group: 'parallax', note: '768×156 · W3-2 Cloud Sea L0', alphaBackdrop: true, badge: 'L0 SKY' },
  { title: 'Sky: Fantasy Storm', path: '../assets/art/sky-fantasy-storm.png', group: 'parallax', note: '768×156 · W3-3 Arcane Storm L0', alphaBackdrop: true, badge: 'L0 SKY' },

  // Layer 1 / 1.5 Far Landmarks (768x164 RGBA)
  { title: 'Far: Glasgow Skyline', path: '../assets/art/far-glasgow-skyline.png', group: 'parallax', note: '768×164 RGBA · Finnieston Crane & spires', alphaBackdrop: true, badge: 'L1 FAR' },
  { title: 'Far: Berlin Skyline', path: '../assets/art/far-berlin-skyline.png', group: 'parallax', note: '768×164 RGBA · Single Fernsehturm & bridge', alphaBackdrop: true, badge: 'L1 FAR' },
  { title: 'Far: BVG U8 Express Train', path: '../assets/art/far-berlin-ubahn-train.png', group: 'parallax', note: '768×120 RGBA · Dynamic rushing U8 train', alphaBackdrop: true, badge: 'L1.5 TRAIN' },
  { title: 'Far: Fight Dome Crowd', path: '../assets/art/far-baki-crowd.png', group: 'parallax', note: '768×164 RGBA · Upper stadium balconies', alphaBackdrop: true, badge: 'L1 FAR' },
  { title: 'Far: Emerald Castle', path: '../assets/art/far-fantasy-castle.png', group: 'parallax', note: '768×164 RGBA · Distant misty citadel', alphaBackdrop: true, badge: 'L1 FAR' },
  { title: 'Far: Sky Islands', path: '../assets/art/far-fantasy-islands.png', group: 'parallax', note: '768×164 RGBA · Floating mana islands', alphaBackdrop: true, badge: 'L1 FAR' },
  { title: 'Far: Fractured Spires', path: '../assets/art/far-fantasy-spires.png', group: 'parallax', note: '768×164 RGBA · Obsidian shards & pages', alphaBackdrop: true, badge: 'L1 FAR' },

  // Layer 2 Midground Architecture (960x166 RGBA w/ transparent sky/arch cutouts)
  { title: 'Mid: Glasgow Street (W1-1)', path: '../assets/art/mid-glasgow-street.png', group: 'parallax', note: '960×166 RGBA · 0.62x w/ sky cutouts', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Glasgow Subway (W1-2)', path: '../assets/art/mid-glasgow-subway.png', group: 'parallax', note: '960×166 RGBA · Arched Clockwork plaza', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Glasgow Docks (W1-3)', path: '../assets/art/mid-glasgow-docks.png', group: 'parallax', note: '960×166 RGBA · Cranes & open harbor sky', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Berlin Street (W2-1)', path: '../assets/art/mid-berlin-street.png', group: 'parallax', note: '960×166 RGBA · Spati & viaduct cutouts', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Berlin U8 Tunnel (W2-2)', path: '../assets/art/mid-berlin-ubahn.png', group: 'parallax', note: '960×166 RGBA · Open arched train portals', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Fight Dome (W2-3)', path: '../assets/art/mid-baki-arena.png', group: 'parallax', note: '960×166 RGBA · Pillars & Hanma banners', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Emerald Ruins (W3-1)', path: '../assets/art/mid-fantasy-zelda.png', group: 'parallax', note: '960×166 RGBA · Mossy arches & castle view', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Crystal Airship (W3-2)', path: '../assets/art/mid-fantasy-airship.png', group: 'parallax', note: '960×166 RGBA · Timber masts & rigging', alphaBackdrop: true, badge: 'L2 MID' },
  { title: 'Mid: Retcon Throne (W3-3)', path: '../assets/art/mid-fantasy-throne.png', group: 'parallax', note: '960×166 RGBA · Lancet storm cutouts', alphaBackdrop: true, badge: 'L2 MID' },

  // Layer 4 Sparse Foreground Framing (960x360 RGBA >=80% transparent)
  { title: 'FG: Glasgow Streetlamps', path: '../assets/art/fg-glasgow-street.png', group: 'parallax', note: '960×360 RGBA · 1.22x Victorian lamps', alphaBackdrop: true, badge: 'L4 FG' },
  { title: 'FG: Glasgow Dock Girders', path: '../assets/art/fg-glasgow-docks.png', group: 'parallax', note: '960×360 RGBA · 1.22x crane beams/chains', alphaBackdrop: true, badge: 'L4 FG' },
  { title: 'FG: Berlin Steel Girders', path: '../assets/art/fg-berlin-urban.png', group: 'parallax', note: '960×360 RGBA · 1.22x U-Bahn/Dome pillars', alphaBackdrop: true, badge: 'L4 FG' },
  { title: 'FG: Fantasy Ivy Ruins', path: '../assets/art/fg-fantasy-ruins.png', group: 'parallax', note: '960×360 RGBA · 1.22x oak boughs & ferns', alphaBackdrop: true, badge: 'L4 FG' },
  { title: 'FG: Airship Rigging', path: '../assets/art/fg-fantasy-airship.png', group: 'parallax', note: '960×360 RGBA · 1.22x ropes & gunwale', alphaBackdrop: true, badge: 'L4 FG' },
  { title: 'FG: Retcon Cathedral Spires', path: '../assets/art/fg-fantasy-throne.png', group: 'parallax', note: '960×360 RGBA · 1.22x gothic columns', alphaBackdrop: true, badge: 'L4 FG' },

  // ---- COHESIVE AI ROADS (256x150) ----
  { title: 'Road: Glasgow Cobbles', path: '../assets/art/road-glasgow.png', group: 'roads', note: '256×150 · Wet granite & sandstone curb' },
  { title: 'Road: Clockwork Subway', path: '../assets/art/road-subway.png', group: 'roads', note: '256×150 · Flagstones & orange safety strip' },
  { title: 'Road: Clyde Docks', path: '../assets/art/road-docks.png', group: 'roads', note: '256×150 · Wharf concrete, timber & rift glint' },
  { title: 'Road: Berlin Kreuzberg', path: '../assets/art/road-berlin.png', group: 'roads', note: '256×150 · Wet asphalt & red bike lane' },
  { title: 'Road: Berlin U8 Platform', path: '../assets/art/road-ubahn.png', group: 'roads', note: '256×150 · Terrazzo slabs & ribbed safety edge' },
  { title: 'Road: Baki Fight Dome Pit', path: '../assets/art/road-baki-arena.png', group: 'roads', note: '256×150 · Packed sand & cracked concrete ring', badge: 'NEW' },
  { title: 'Road: Emerald Ruins', path: '../assets/art/road-zelda.png', group: 'roads', note: '256×150 · Mossy flagstones & wildflower edge' },
  { title: 'Road: Airship Timber Deck', path: '../assets/art/road-airship.png', group: 'roads', note: '256×150 · Sunlit planks & brass rail trim' },
  { title: 'Road: Retcon Spire Marble', path: '../assets/art/road-throne.png', group: 'roads', note: '256×150 · Obsidian slabs & royal runner' },

  // ---- COHESIVE WORLD SPRITESHEETS & FONTS ----
  { title: 'World Props Sheet', path: '../assets/sprites/props.png', group: 'sheets', note: '17 frames · 72×96 · footAnchorY 88', alphaBackdrop: true },
  { title: 'Pickups & Items Sheet', path: '../assets/sprites/items.png', group: 'sheets', note: '13 frames · 36×36 · food, score, weapons', alphaBackdrop: true },
  { title: 'Held Weapons (Fist Grip)', path: '../assets/sprites/held-weapons.png', group: 'sheets', note: '7 frames · 60×60 · grip (12, 48)', alphaBackdrop: true },
  { title: 'Combat & Weapon FX Sheet', path: '../assets/sprites/fx.png', group: 'sheets', note: '30 frames · 72×72 · 6×5 incl. slash arcs', alphaBackdrop: true },
  { title: 'Corvid Flock Sheet', path: '../assets/sprites/corvid.png', group: 'sheets', note: '4 frames · 48×36 · Berlin ravens', alphaBackdrop: true },
  { title: 'Corvid Feather & Wing FX', path: '../assets/sprites/corvid-fx.png', group: 'sheets', note: '4 frames · 36×36 · sacred feathers', alphaBackdrop: true },
  { title: 'Glasgow Seagull Sheet', path: '../assets/sprites/seagull.png', group: 'sheets', note: '3 frames · 48×36 · food thief gull', alphaBackdrop: true },
  { title: 'GO! Arrow Sheet', path: '../assets/sprites/go-arrow.png', group: 'sheets', note: '2 frames · 96×48 · beveled arcade arrow', alphaBackdrop: true },
  { title: 'Sprite QA Contact Sheet', path: '../assets/sprites/_qa_preview.png', group: 'sheets', note: 'All extracted sheets side-by-side', alphaBackdrop: true },
  { title: 'Arcade BMFont (8px)', path: '../assets/font/arcade-font.png', group: 'sheets', note: '8×8 integer bitmap font (8/16/24px)', alphaBackdrop: true },
  { title: 'Arcade BMFont (12px)', path: '../assets/font/arcade-font-12.png', group: 'sheets', note: '12px native modern-retro BMFont', alphaBackdrop: true, badge: 'NEW' }
];

// ---------------------------------------------------------------------------
// Accessible Tabs (Modern Web Guidance — focusgroup + keyboard + beforematch)
// ---------------------------------------------------------------------------

function initTabs(): void {
  const tablist = document.querySelector<HTMLElement>('[role="tablist"]');
  if (!tablist) return;
  const tabs = Array.from(tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
  const panels = Array.from(document.querySelectorAll<HTMLElement>('[role="tabpanel"]'));

  const activate = (target: HTMLButtonElement, moveFocus = false) => {
    for (const tab of tabs) {
      const active = tab === target;
      tab.setAttribute('aria-selected', String(active));
      tab.toggleAttribute('focusgroupstart', active);
      tab.tabIndex = active ? 0 : -1;
    }
    for (const panel of panels) {
      const match = panel.getAttribute('aria-labelledby') === target.id;
      if (match) {
        panel.removeAttribute('hidden');
        panel.tabIndex = 0;
      } else {
        panel.setAttribute('hidden', 'until-found');
        panel.removeAttribute('tabindex');
      }
    }
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (moveFocus) target.focus();
  };

  tabs.forEach((tab, idx) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        activate(tabs[(idx + 1) % tabs.length], true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        activate(tabs[(idx - 1 + tabs.length) % tabs.length], true);
      } else if (e.key === 'Home') {
        e.preventDefault();
        activate(tabs[0], true);
      } else if (e.key === 'End') {
        e.preventDefault();
        activate(tabs[tabs.length - 1], true);
      }
    });
  });

  panels.forEach((panel) => {
    panel.addEventListener('beforematch', () => {
      const id = panel.getAttribute('aria-labelledby');
      const tab = tabs.find((t) => t.id === id);
      if (tab) activate(tab);
    });
  });

  // Optional ?tab=flags|audio|screens|story|characters deep link
  const requestedTab = new URLSearchParams(window.location.search).get('tab');
  const matched = requestedTab ? tabs.find((t) => t.id === `tab-${requestedTab}`) : undefined;
  activate(matched ?? tabs[0]);
}

// ---------------------------------------------------------------------------
// Tab 1: Characters, V1.2 32-Frame Sprites, Size-Class Comparison & World FX
// ---------------------------------------------------------------------------

type StudioCardCategory = CharacterBrief['category'] | 'world';
type StudioSizeBadgeKind = EntitySizeClass | 'biker' | 'world';

interface ResolvedSpriteSpec {
  id: string;
  name: string;
  category: StudioCardCategory;
  roleLabel: string;
  worldTag: string;
  textureKey: string;
  frameWidth: number;
  frameHeight: number;
  footAnchorY: number;
  cols: number;
  rows: number;
  targetHeightPx: number;
  sizeBadgeKind: StudioSizeBadgeKind;
  sizeBadgeLabel: string;
  shadowWidth?: number;
  shadowHeight?: number;
  hurtboxRadiusX?: number;
  hurtboxHeightZ?: number;
  gripPoint?: { x: number; y: number };
  paletteHex: string[];
  appearanceBrief: string;
  promptAnchor: string;
  artStyleNote?: string;
  defaultAnim: string;
  animations: Record<string, readonly number[]>;
  animLabels?: Record<string, string>;
}

const ENTITY_V12_SIZE_MAP: Record<string, { sizeClass: EntitySizeClass; targetHeightPx: number }> = {
  danny: { sizeClass: 'standard', targetHeightPx: 88 },
  brian: { sizeClass: 'standard', targetHeightPx: 86 },
  arin: { sizeClass: 'standard', targetHeightPx: 91 },
  corner: { sizeClass: 'standard', targetHeightPx: 86 },
  subcrawl: { sizeClass: 'standard', targetHeightPx: 85 },
  artgoth: { sizeClass: 'standard', targetHeightPx: 87 },
  spati: { sizeClass: 'standard', targetHeightPx: 86 },
  raver: { sizeClass: 'standard', targetHeightPx: 86 },
  blackmage: { sizeClass: 'standard', targetHeightPx: 82 },
  docker: { sizeClass: 'heavy', targetHeightPx: 98 },
  darknut: { sizeClass: 'heavy', targetHeightPx: 100 },
  baki: { sizeClass: 'heavy', targetHeightPx: 102 },
  jock: { sizeClass: 'heavy', targetHeightPx: 106 },
  sven: { sizeClass: 'large_boss', targetHeightPx: 120 },
  jk: { sizeClass: 'large_boss', targetHeightPx: 122 },
  conehead: { sizeClass: 'large_boss', targetHeightPx: 128 },
  yujiro: { sizeClass: 'large_boss', targetHeightPx: 136 }
};

const HERO_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: HERO_FRAMES.walk,
  idle: HERO_FRAMES.idle,
  jab1: HERO_FRAMES.jab1,
  jab2: HERO_FRAMES.jab2,
  finisher: HERO_FRAMES.finisher,
  weapon_swing_1: HERO_FRAMES.weapon_swing_1,
  weapon_swing_2: HERO_FRAMES.weapon_swing_2,
  weapon_swing_3: HERO_FRAMES.weapon_swing_3,
  blitz: HERO_FRAMES.blitz,
  weapon_blitz: HERO_FRAMES.weapon_blitz,
  weapon_jump: HERO_FRAMES.weapon_jump,
  weapon_throw: HERO_FRAMES.weapon_throw,
  jump: HERO_FRAMES.jump,
  jump_kick: HERO_FRAMES.jump_kick,
  pickup: HERO_FRAMES.pickup,
  special_def: HERO_FRAMES.special_def,
  special_off: HERO_FRAMES.special_off,
  throw: HERO_FRAMES.throw,
  hurt: HERO_FRAMES.hurt,
  knockdown: HERO_FRAMES.knockdown,
  victory: HERO_FRAMES.victory
};

const HERO_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 8f',
  idle: 'idle 4f',
  jab1: 'jab1 2f',
  jab2: 'jab2 2f',
  finisher: 'finisher 3f',
  weapon_swing_1: 'weapon_swing_1',
  weapon_swing_2: 'weapon_swing_2',
  weapon_swing_3: 'weapon_swing_3',
  blitz: 'blitz 2f',
  jump: 'jump 2f',
  victory: 'victory'
};

function formatSizeClassLabel(sizeClass: EntitySizeClass, heightPx: number): string {
  const pretty =
    sizeClass === 'large_boss'
      ? 'LARGE BOSS'
      : sizeClass === 'heavy'
        ? 'HEAVY'
        : sizeClass === 'colossus'
          ? 'COLOSSUS'
          : 'STANDARD';
  return `${pretty} · ${heightPx}px`;
}

function resolveBriefToV12(brief: CharacterBrief): ResolvedSpriteSpec {
  if (brief.category === 'hero') {
    const mapped = ENTITY_V12_SIZE_MAP[brief.id] ?? { sizeClass: 'standard' as EntitySizeClass, targetHeightPx: 88 };
    const prof = ENTITY_SIZE_PROFILES[mapped.sizeClass];
    return {
      id: brief.id,
      name: brief.name,
      category: 'hero',
      roleLabel: brief.roleLabel,
      worldTag: `${brief.worldTag} · 32f Sheet`,
      textureKey: brief.textureKey,
      frameWidth: HERO_SHEET.frameWidth,
      frameHeight: HERO_SHEET.frameHeight,
      footAnchorY: HERO_SHEET.footAnchorY,
      cols: HERO_SHEET.cols,
      rows: HERO_SHEET.rows,
      targetHeightPx: mapped.targetHeightPx,
      sizeBadgeKind: mapped.sizeClass,
      sizeBadgeLabel: formatSizeClassLabel(mapped.sizeClass, mapped.targetHeightPx),
      shadowWidth: prof.shadowWidth,
      shadowHeight: prof.shadowHeight,
      hurtboxRadiusX: prof.hurtboxRadiusX,
      hurtboxHeightZ: prof.hurtboxHeightZ,
      paletteHex: brief.paletteHex,
      appearanceBrief: brief.appearanceBrief,
      promptAnchor: brief.promptAnchor,
      artStyleNote: brief.artStyleNote,
      defaultAnim: 'walk',
      animations: HERO_STUDIO_ANIMS,
      animLabels: HERO_STUDIO_LABELS
    };
  }

  if (brief.category === 'biker') {
    const heightPx = brief.id === 'biker-fantasy' ? 92 : 88;
    return {
      id: brief.id,
      name: brief.name,
      category: 'biker',
      roleLabel: brief.roleLabel,
      worldTag: brief.worldTag,
      textureKey: brief.textureKey,
      frameWidth: BIKER_SHEET.frameWidth,
      frameHeight: BIKER_SHEET.frameHeight,
      footAnchorY: BIKER_SHEET.footAnchorY,
      cols: BIKER_SHEET.cols,
      rows: BIKER_SHEET.rows,
      targetHeightPx: heightPx,
      sizeBadgeKind: 'biker',
      sizeBadgeLabel: `BIKER · ${BIKER_SHEET.frameWidth}×${BIKER_SHEET.frameHeight}`,
      shadowWidth: 68,
      shadowHeight: 14,
      paletteHex: brief.paletteHex,
      appearanceBrief: brief.appearanceBrief,
      promptAnchor: brief.promptAnchor,
      artStyleNote: brief.artStyleNote,
      defaultAnim: 'ride',
      animations: BIKER_FRAMES
    };
  }

  if (brief.category === 'npc' && brief.textureKey === 'corvid') {
    return {
      id: brief.id,
      name: brief.name,
      category: 'npc',
      roleLabel: brief.roleLabel,
      worldTag: brief.worldTag,
      textureKey: 'corvid',
      frameWidth: CORVID_SHEET.frameWidth,
      frameHeight: CORVID_SHEET.frameHeight,
      footAnchorY: 32,
      cols: CORVID_SHEET.cols,
      rows: CORVID_SHEET.rows,
      targetHeightPx: 30,
      sizeBadgeKind: 'world',
      sizeBadgeLabel: `CORVID · ${CORVID_SHEET.frameWidth}×${CORVID_SHEET.frameHeight}`,
      paletteHex: brief.paletteHex,
      appearanceBrief: brief.appearanceBrief,
      promptAnchor: brief.promptAnchor,
      artStyleNote: brief.artStyleNote,
      defaultAnim: 'fly',
      animations: {
        fly: [2, 3],
        perch: [0, 0, 0, 1],
        caw: [1]
      }
    };
  }

  const mapped =
    ENTITY_V12_SIZE_MAP[brief.id] ?? {
      sizeClass: (brief.category === 'boss' ? 'large_boss' : 'standard') as EntitySizeClass,
      targetHeightPx: brief.category === 'boss' ? 124 : 86
    };
  const prof = ENTITY_SIZE_PROFILES[mapped.sizeClass];
  return {
    id: brief.id,
    name: brief.name,
    category: brief.category,
    roleLabel: brief.roleLabel,
    worldTag: brief.worldTag,
    textureKey: brief.textureKey,
    frameWidth: prof.frameWidth,
    frameHeight: prof.frameHeight,
    footAnchorY: prof.footAnchorY,
    cols: 4,
    rows: 2,
    targetHeightPx: mapped.targetHeightPx,
    sizeBadgeKind: mapped.sizeClass,
    sizeBadgeLabel: formatSizeClassLabel(mapped.sizeClass, mapped.targetHeightPx),
    shadowWidth: prof.shadowWidth,
    shadowHeight: prof.shadowHeight,
    hurtboxRadiusX: prof.hurtboxRadiusX,
    hurtboxHeightZ: prof.hurtboxHeightZ,
    paletteHex: brief.paletteHex,
    appearanceBrief: brief.appearanceBrief,
    promptAnchor: brief.promptAnchor,
    artStyleNote: brief.artStyleNote,
    defaultAnim: 'walk',
    animations: ENEMY_FRAMES
  };
}

const WORLD_SHOWCASE_SPECS: ResolvedSpriteSpec[] = [
  {
    id: 'world-props',
    name: 'BREAKABLE WORLD PROPS',
    category: 'world',
    roleLabel: '17-Frame Cohesive AI Props',
    worldTag: 'Glasgow · Berlin · Fantasy',
    textureKey: 'props',
    frameWidth: PROPS_SHEET.frameWidth,
    frameHeight: PROPS_SHEET.frameHeight,
    footAnchorY: PROPS_SHEET.footAnchorY,
    cols: PROPS_SHEET.cols,
    rows: PROPS_SHEET.rows,
    targetHeightPx: 84,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `PROPS · ${PROPS_SHEET.frameWidth}×${PROPS_SHEET.frameHeight}`,
    paletteHex: ['#dc2626', '#f97316', '#92400e', '#06b6d4', '#a855f7'],
    appearanceBrief:
      'All 8 world breakables (Glasgow K6 phone booth, trash bin, dock crate, cone barrel, Berlin Sterni beer crate, hazard drum, Zelda clay pot, crystal pedestal) with intact/damaged/smashed states.',
    promptAnchor: 'Modern-retro 32-bit arcade breakable street props with weathered textures and hue-tinted contours',
    defaultAnim: 'all_17',
    animations: {
      all_17: Array.from({ length: PROPS_SHEET.totalFrames }, (_, i) => i),
      phone_booth: PROP_FRAMES.phone_booth,
      trash_bin: PROP_FRAMES.trash_bin,
      crate: PROP_FRAMES.crate,
      barrel: PROP_FRAMES.barrel,
      sterni_crate: PROP_FRAMES.sterni_crate,
      hazard_drum: PROP_FRAMES.hazard_drum,
      clay_pot: PROP_FRAMES.clay_pot,
      crystal_pedestal: PROP_FRAMES.crystal_pedestal
    }
  },
  {
    id: 'world-items',
    name: 'PICKUPS & FLOOR WEAPONS',
    category: 'world',
    roleLabel: '13-Frame Cohesive AI Items',
    worldTag: 'Food · Score · 7 Weapons',
    textureKey: 'items',
    frameWidth: ITEMS_SHEET.frameWidth,
    frameHeight: ITEMS_SHEET.frameHeight,
    footAnchorY: 32,
    cols: ITEMS_SHEET.cols,
    rows: ITEMS_SHEET.rows,
    targetHeightPx: 30,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `ITEMS · ${ITEMS_SHEET.frameWidth}×${ITEMS_SHEET.frameHeight}`,
    paletteHex: ['#f97316', '#facc15', '#38bdf8', '#10b981', '#ef4444'],
    appearanceBrief:
      'Grounded pickup sprites for Haggis, Irn-Bru, Cassette, Vinyl, 1UP, Doner Kebab, and all 7 equippable weapons across Glasgow, Berlin, and Fantasy Realm.',
    promptAnchor: 'Cohesive painted 32-bit arcade pickups and floor weapons with crisp hue-tinted contours',
    defaultAnim: 'all_13',
    animations: {
      all_13: Array.from({ length: ITEMS_SHEET.totalFrames }, (_, i) => i),
      food: [ITEM_FRAMES.haggis, ITEM_FRAMES.irnbru, ITEM_FRAMES.doner],
      score: [ITEM_FRAMES.cassette, ITEM_FRAMES.vinyl, ITEM_FRAMES.oneup],
      weapons: [
        ITEM_FRAMES.cone_bat,
        ITEM_FRAMES.lead_pipe,
        ITEM_FRAMES.kunai,
        ITEM_FRAMES.club_mate,
        ITEM_FRAMES.ubahn_baton,
        ITEM_FRAMES.hero_sword,
        ITEM_FRAMES.buster_blade
      ]
    }
  },
  {
    id: 'world-held-weapons',
    name: 'HELD WEAPONS (FIST GRIP)',
    category: 'world',
    roleLabel: '7-Frame Equipped Weapons',
    worldTag: 'Weapon Combat 2.0 · Grip (12,48)',
    textureKey: 'held-weapons',
    frameWidth: HELD_WEAPONS_SHEET.frameWidth,
    frameHeight: HELD_WEAPONS_SHEET.frameHeight,
    footAnchorY: HELD_WEAPONS_SHEET.gripY,
    cols: HELD_WEAPONS_SHEET.cols,
    rows: HELD_WEAPONS_SHEET.rows,
    targetHeightPx: 48,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `WEAPONS · ${HELD_WEAPONS_SHEET.frameWidth}×${HELD_WEAPONS_SHEET.frameHeight}`,
    gripPoint: { x: HELD_WEAPONS_SHEET.gripX, y: HELD_WEAPONS_SHEET.gripY },
    paletteHex: ['#f97316', '#94a3b8', '#eab308', '#22d3ee', '#10b981'],
    appearanceBrief:
      'All 7 held weapons anchored strictly to fist grip coordinate (12, 48) for Weapon Combat 2.0 3-hit combos, cleaves, blitzes, and throws.',
    promptAnchor: '45-degree bottom-left grip to top-right blade/bat arcade weapons with metallic/neon highlights',
    defaultAnim: 'all_7',
    animations: {
      all_7: Array.from({ length: HELD_WEAPONS_SHEET.totalFrames }, (_, i) => i),
      cone_bat: [HELD_WEAPON_FRAMES.cone_bat],
      lead_pipe: [HELD_WEAPON_FRAMES.lead_pipe],
      kunai: [HELD_WEAPON_FRAMES.kunai],
      club_mate: [HELD_WEAPON_FRAMES.club_mate],
      ubahn_baton: [HELD_WEAPON_FRAMES.ubahn_baton],
      hero_sword: [HELD_WEAPON_FRAMES.hero_sword],
      buster_blade: [HELD_WEAPON_FRAMES.buster_blade]
    }
  },
  {
    id: 'world-fx',
    name: 'COMBAT, SLASH & DEBRIS FX',
    category: 'world',
    roleLabel: '30-Frame 6×5 FX Atlas',
    worldTag: 'Sparks · Slash Arcs · Debris',
    textureKey: 'fx',
    frameWidth: FX_SHEET.frameWidth,
    frameHeight: FX_SHEET.frameHeight,
    footAnchorY: 64,
    cols: FX_SHEET.cols,
    rows: FX_SHEET.rows,
    targetHeightPx: 64,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `FX · ${FX_SHEET.frameWidth}×${FX_SHEET.frameHeight}`,
    paletteHex: ['#facc15', '#ef4444', '#22d3ee', '#a855f7', '#f8fafc'],
    appearanceBrief:
      'Luminance-matted combat sparks, heavy starbursts, ninja smoke, glam star burst, Grump rage ring, Death Glare beam, Tag-Swap warp, plus v1.2 crescent slash arcs & shatter debris.',
    promptAnchor: 'High-impact modern-retro arcade combat FX starbursts, crescent weapon arcs, and material debris',
    defaultAnim: 'hit_heavy',
    animations: {
      hit_heavy: FX_FRAMES.hit_heavy,
      hit_light: FX_FRAMES.hit_light,
      slash_arc: FX_FRAMES.slash_arc,
      star_burst: FX_FRAMES.star_burst,
      rage_ring: FX_FRAMES.rage_ring,
      smoke: FX_FRAMES.smoke,
      death_glare: FX_FRAMES.death_glare,
      swap_warp: FX_FRAMES.swap_warp,
      debris_wood: FX_FRAMES.debris_wood,
      debris_glass: FX_FRAMES.debris_glass,
      debris_crystal: FX_FRAMES.debris_crystal,
      dust_puff: FX_FRAMES.dust_puff,
      shock_ring: FX_FRAMES.shock_ring
    }
  },
  {
    id: 'world-seagull',
    name: 'GLASGOW SEAGULL',
    category: 'world',
    roleLabel: '3-Frame Airborne Hazard',
    worldTag: 'W1-2 Clockwork Subcrawl',
    textureKey: 'seagull',
    frameWidth: SEAGULL_SHEET.frameWidth,
    frameHeight: SEAGULL_SHEET.frameHeight,
    footAnchorY: 32,
    cols: SEAGULL_SHEET.cols,
    rows: SEAGULL_SHEET.rows,
    targetHeightPx: 30,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `SEAGULL · ${SEAGULL_SHEET.frameWidth}×${SEAGULL_SHEET.frameHeight}`,
    paletteHex: ['#f8fafc', '#94a3b8', '#f97316', '#1e293b'],
    appearanceBrief: 'Cheeky feathered Glasgow herring gull swooping down to snatch uncollected food pickups.',
    promptAnchor: 'Painted 32-bit arcade herring gull wings up/mid/down with orange beak',
    defaultAnim: 'flap',
    animations: { flap: [0, 1, 2, 1] }
  },
  {
    id: 'world-corvid-fx',
    name: 'CORVID FEATHER & SURGE FX',
    category: 'world',
    roleLabel: '4-Frame Sanctuary Aura FX',
    worldTag: 'Corvid Awakening Phase',
    textureKey: 'corvid-fx',
    frameWidth: CORVID_FX_SHEET.frameWidth,
    frameHeight: CORVID_FX_SHEET.frameHeight,
    footAnchorY: 32,
    cols: CORVID_FX_SHEET.cols,
    rows: CORVID_FX_SHEET.rows,
    targetHeightPx: 30,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `CORVID FX · ${CORVID_FX_SHEET.frameWidth}×${CORVID_FX_SHEET.frameHeight}`,
    paletteHex: ['#a855f7', '#facc15', '#312e81', '#e9d5ff'],
    appearanceBrief: 'Orbiting obsidian-violet & gold-tipped sacred feathers plus piercing spectral raven-wing shockwaves.',
    promptAnchor: 'Glowing violet and gold spectral raven feathers and wing surge shockwave FX',
    defaultAnim: 'all',
    animations: { all: [0, 1, 2, 3], feathers: [0, 1], surge: [2, 3] }
  },
  {
    id: 'world-go-arrow',
    name: 'GO! ARROW HUD',
    category: 'world',
    roleLabel: '2-Frame Wave Clear Cue',
    worldTag: 'HudScene Overlay',
    textureKey: 'go-arrow',
    frameWidth: GO_ARROW_SHEET.frameWidth,
    frameHeight: GO_ARROW_SHEET.frameHeight,
    footAnchorY: 44,
    cols: GO_ARROW_SHEET.cols,
    rows: GO_ARROW_SHEET.rows,
    targetHeightPx: 42,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `HUD · ${GO_ARROW_SHEET.frameWidth}×${GO_ARROW_SHEET.frameHeight}`,
    paletteHex: ['#facc15', '#ef4444', '#ffffff', '#1e1b4b'],
    appearanceBrief: 'Metallic gold and crimson beveled arcade GO >>> advance prompt flashing on wave clear.',
    promptAnchor: 'Classic beveled gold-and-crimson arcade beat-em-up GO arrow indicator',
    defaultAnim: 'flash',
    animations: { flash: [0, 1] }
  }
];

function drawSheetFrameSafe(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  cols: number,
  expectedW: number,
  expectedH: number,
  frameIdx: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): { srcW: number; srcH: number } | null {
  if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return null;
  const srcW = img.naturalWidth / cols;
  const expectedAspect = expectedH / expectedW;
  const srcRows = Math.max(1, Math.round(img.naturalHeight / (srcW * expectedAspect)));
  const srcH = img.naturalHeight / srcRows;
  const maxFrames = Math.max(1, cols * srcRows);
  const safeIdx = ((frameIdx % maxFrames) + maxFrames) % maxFrames;
  const col = safeIdx % cols;
  const row = Math.floor(safeIdx / cols);
  ctx.drawImage(img, col * srcW, row * srcH, srcW, srcH, dx, dy, dw, dh);
  return { srcW: Math.round(srcW), srcH: Math.round(srcH) };
}

function getAnimIntervalMs(animName: string, frameCount: number): number {
  if (animName === 'walk' && frameCount >= 6) return 95;
  if (animName === 'idle' && frameCount >= 3) return 220;
  if (animName.startsWith('weapon_swing') || animName.startsWith('jab') || animName === 'finisher') return 120;
  if (animName.startsWith('hit_') || animName === 'star_burst' || animName === 'rage_ring') return 110;
  return 170;
}

interface AnimatedCard {
  spec: ResolvedSpriteSpec;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: HTMLImageElement;
  activeAnim: string;
  animAccumMs: number;
  animStep: number;
  frameReadout: HTMLElement;
  el: HTMLElement;
}

function initCharactersTab(): void {
  const grid = document.getElementById('char-grid')!;
  const filterWrap = document.getElementById('char-filters')!;
  const playBtn = document.getElementById('anim-play-toggle') as HTMLButtonElement;
  const stepBtn = document.getElementById('anim-step') as HTMLButtonElement;
  const speedSel = document.getElementById('anim-speed') as HTMLSelectElement;
  const zoomSel = document.getElementById('anim-zoom') as HTMLSelectElement;
  const auraBtn = document.getElementById('toggle-corvid-aura') as HTMLButtonElement;
  const socketBtn = document.getElementById('toggle-sockets') as HTMLButtonElement;
  const gridBtn = document.getElementById('toggle-grid') as HTMLButtonElement;
  const scaleCanvas = document.getElementById('scale-comparison-canvas') as HTMLCanvasElement;
  const scaleCtx = scaleCanvas.getContext('2d')!;
  const scaleZoomBtn = document.getElementById('scale-strip-zoom') as HTMLButtonElement;

  let playing = true;
  let speed = 1;
  let zoom = 2;
  let scaleStripZoom = 2;
  let showAura = true;
  let showSockets = false;
  let showGrid = true;

  const allSpecs: ResolvedSpriteSpec[] = [
    ...CHARACTER_BRIEFS.map(resolveBriefToV12),
    ...WORLD_SHOWCASE_SPECS
  ];

  // Update "All (N)" filter label dynamically
  const allChip = filterWrap.querySelector<HTMLButtonElement>('[data-filter="all"]');
  if (allChip) allChip.textContent = `All (${allSpecs.length})`;

  const cards: AnimatedCard[] = [];
  const cardById = new Map<string, AnimatedCard>();
  const corvidFxImg = new Image();
  corvidFxImg.src = '../assets/sprites/corvid-fx.png';

  const syncScaleCanvasSize = () => {
    scaleCanvas.style.width = `${scaleCanvas.width * scaleStripZoom}px`;
    scaleCanvas.style.height = `${scaleCanvas.height * scaleStripZoom}px`;
    scaleZoomBtn.textContent = `SCALE: ${scaleStripZoom}x`;
    scaleZoomBtn.setAttribute('aria-pressed', String(scaleStripZoom === 2));
  };
  syncScaleCanvasSize();

  const syncCanvasSize = (card: AnimatedCard) => {
    const { frameWidth, frameHeight } = card.spec;
    // Cap large 160px boss display neatly at 3x so card stays comfortably scrollable
    const effectiveZoom = frameWidth <= 48 ? Math.max(zoom, 2) : zoom;
    card.canvas.width = frameWidth;
    card.canvas.height = frameHeight;
    card.canvas.style.width = `${Math.round(frameWidth * effectiveZoom)}px`;
    card.canvas.style.height = `${Math.round(frameHeight * effectiveZoom)}px`;
  };

  for (const spec of allSpecs) {
    const el = document.createElement('article');
    el.className = 'char-card';
    el.dataset.category = spec.category;

    const tagClass = `tag--${spec.category}`;
    const sizeBadgeClass = `size-badge--${spec.sizeBadgeKind}`;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const img = new Image();
    img.src = `../assets/sprites/${spec.textureKey}.png`;

    el.innerHTML = `
      <div class="char-head">
        <div>
          <h3>${spec.name}</h3>
          <p class="char-meta">${spec.roleLabel} · ${spec.worldTag}</p>
        </div>
        <div class="char-head-tags">
          <span class="tag ${tagClass}">${spec.category}</span>
          <span class="size-badge ${sizeBadgeClass}">${spec.sizeBadgeLabel}</span>
        </div>
      </div>
      <div class="char-stage"></div>
      <div class="anim-pills"></div>
      <div class="char-foot">
        <span class="frame-readout">${spec.frameWidth}×${spec.frameHeight} · ${spec.defaultAnim}</span>
        <span class="palette-dots">${spec.paletteHex
          .map((h) => `<span class="palette-dot" style="background:${h}" title="${h}"></span>`)
          .join('')}</span>
      </div>
      <details class="brief-details">
        <summary>Appearance Brief &amp; Prompt Anchor</summary>
        <p>${spec.appearanceBrief}</p>
        ${spec.artStyleNote ? `<p><strong style="color:#f87171">Style:</strong> ${spec.artStyleNote}</p>` : ''}
        <p style="color:#a2abc6"><strong style="color:#48c9d6">Anchor:</strong> ${spec.promptAnchor}</p>
      </details>
    `;

    el.querySelector('.char-stage')!.appendChild(canvas);
    const frameReadout = el.querySelector<HTMLElement>('.frame-readout')!;
    const pillsWrap = el.querySelector<HTMLElement>('.anim-pills')!;

    const card: AnimatedCard = {
      spec,
      canvas,
      ctx,
      img,
      activeAnim: spec.defaultAnim,
      animAccumMs: 0,
      animStep: 0,
      frameReadout,
      el
    };
    syncCanvasSize(card);

    for (const animName of Object.keys(spec.animations)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `anim-pill${animName === spec.defaultAnim ? ' is-active' : ''}`;
      btn.textContent = spec.animLabels?.[animName] ?? animName;
      btn.addEventListener('click', () => {
        card.activeAnim = animName;
        card.animStep = 0;
        card.animAccumMs = 0;
        pillsWrap.querySelectorAll('.anim-pill').forEach((p) => p.classList.remove('is-active'));
        btn.classList.add('is-active');
      });
      pillsWrap.appendChild(btn);
    }

    grid.appendChild(el);
    cards.push(card);
    cardById.set(spec.id, card);
  }

  filterWrap.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!btn) return;
    const f = btn.dataset.filter ?? 'all';
    filterWrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
    btn.classList.add('is-active');
    for (const c of cards) {
      const show =
        f === 'all' ||
        c.spec.category === f ||
        (f === 'biker' && (c.spec.category === 'biker' || c.spec.category === 'npc'));
      c.el.style.display = show ? '' : 'none';
    }
  });

  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.textContent = playing ? 'PLAYING' : 'PAUSED';
  });
  stepBtn.addEventListener('click', () => {
    playing = false;
    playBtn.setAttribute('aria-pressed', 'false');
    playBtn.textContent = 'PAUSED';
    for (const c of cards) {
      c.animStep += 1;
    }
  });
  speedSel.addEventListener('change', () => {
    speed = Number(speedSel.value) || 1;
  });
  zoomSel.addEventListener('change', () => {
    zoom = Number(zoomSel.value) || 2;
    cards.forEach(syncCanvasSize);
  });
  scaleZoomBtn.addEventListener('click', () => {
    scaleStripZoom = scaleStripZoom === 2 ? 1 : 2;
    syncScaleCanvasSize();
  });
  auraBtn.addEventListener('click', () => {
    showAura = !showAura;
    auraBtn.setAttribute('aria-pressed', String(showAura));
    auraBtn.textContent = showAura ? 'CORVID AURA: ON' : 'CORVID AURA: OFF';
  });
  socketBtn.addEventListener('click', () => {
    showSockets = !showSockets;
    socketBtn.setAttribute('aria-pressed', String(showSockets));
  });
  gridBtn.addEventListener('click', () => {
    showGrid = !showGrid;
    gridBtn.setAttribute('aria-pressed', String(showGrid));
  });

  // 1:1 Scale Comparison Renderer (Danny vs Baki vs Conehead vs Yujiro vs Colossus)
  const renderScaleComparison = () => {
    const cw = scaleCanvas.width;
    const ch = scaleCanvas.height;
    const baselineY = 198;
    scaleCtx.clearRect(0, 0, cw, ch);
    scaleCtx.imageSmoothingEnabled = false;

    // Horizontal pixel-height ruler guidelines
    const rulers = [
      { px: 0, label: '0px GROUND', color: 'rgba(245, 185, 66, 0.72)' },
      { px: 88, label: '88px STD', color: 'rgba(72, 201, 214, 0.48)' },
      { px: 102, label: '102px HVY', color: 'rgba(251, 191, 36, 0.48)' },
      { px: 128, label: '128px BOSS', color: 'rgba(251, 146, 60, 0.42)' },
      { px: 136, label: '136px OGRE', color: 'rgba(248, 113, 113, 0.56)' },
      { px: 172, label: '172px COL', color: 'rgba(192, 132, 252, 0.45)' }
    ];

    scaleCtx.font = 'bold 9px monospace';
    for (const r of rulers) {
      const y = baselineY - r.px + 0.5;
      scaleCtx.strokeStyle = r.color;
      scaleCtx.setLineDash(r.px === 0 ? [] : [3, 3]);
      scaleCtx.beginPath();
      scaleCtx.moveTo(64, y);
      scaleCtx.lineTo(cw - 8, y);
      scaleCtx.stroke();
      scaleCtx.fillStyle = r.color.replace(/0\.\d+\)/, '0.95)');
      scaleCtx.fillText(r.label, 4, Math.max(10, y + 3));
    }
    scaleCtx.setLineDash([]);

    const lineup: Array<{ id: string; cx: number; label: string; color: string }> = [
      { id: 'danny', cx: 124, label: 'DANNY 88px', color: '#48c9d6' },
      { id: 'baki', cx: 244, label: 'BAKI 102px', color: '#fbbf24' },
      { id: 'conehead', cx: 374, label: 'CONEHEAD 128px', color: '#fb923c' },
      { id: 'yujiro', cx: 502, label: 'YUJIRO 136px', color: '#f87171' }
    ];

    for (const entry of lineup) {
      const card = cardById.get(entry.id);
      if (!card) continue;
      const { spec, img } = card;
      const frames = spec.animations[card.activeAnim] ?? [0];
      const frameIdx = frames[card.animStep % frames.length];

      // Ground shadow at exact ENTITY_SIZE_PROFILES scale
      if (spec.shadowWidth && spec.shadowHeight) {
        scaleCtx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        scaleCtx.beginPath();
        scaleCtx.ellipse(entry.cx, baselineY, spec.shadowWidth / 2, spec.shadowHeight / 2, 0, 0, Math.PI * 2);
        scaleCtx.fill();
      }

      // Draw sprite 1:1 anchored at footAnchorY onto baselineY
      const dx = Math.round(entry.cx - spec.frameWidth / 2);
      const dy = Math.round(baselineY - spec.footAnchorY);
      drawSheetFrameSafe(
        scaleCtx,
        img,
        spec.cols,
        spec.frameWidth,
        spec.frameHeight,
        frameIdx,
        dx,
        dy,
        spec.frameWidth,
        spec.frameHeight
      );

      // Optional hurtbox overlay when SOCKETS & BOXES is active
      if (showSockets && spec.hurtboxRadiusX && spec.hurtboxHeightZ) {
        scaleCtx.strokeStyle = 'rgba(59, 224, 126, 0.8)';
        scaleCtx.strokeRect(
          Math.round(entry.cx - spec.hurtboxRadiusX) + 0.5,
          Math.round(baselineY - spec.hurtboxHeightZ) + 0.5,
          spec.hurtboxRadiusX * 2,
          spec.hurtboxHeightZ
        );
      }

      scaleCtx.fillStyle = entry.color;
      scaleCtx.textAlign = 'center';
      scaleCtx.fillText(entry.label, entry.cx, ch - 6);
    }

    // Colossus 208x208 / 172px future boss headroom silhouette slot
    const colProf = ENTITY_SIZE_PROFILES.colossus;
    const colCx = 598;
    const colW = 68;
    const colH = colProf.targetHeightPx;
    scaleCtx.save();
    scaleCtx.strokeStyle = 'rgba(192, 132, 252, 0.8)';
    scaleCtx.fillStyle = 'rgba(168, 85, 247, 0.12)';
    scaleCtx.setLineDash([4, 3]);
    scaleCtx.fillRect(colCx - colW / 2, baselineY - colH, colW, colH);
    scaleCtx.strokeRect(colCx - colW / 2 + 0.5, baselineY - colH + 0.5, colW, colH);
    scaleCtx.setLineDash([]);
    scaleCtx.fillStyle = '#d8b4fe';
    scaleCtx.textAlign = 'center';
    scaleCtx.fillText('COLOSSUS', colCx, baselineY - colH / 2 - 4);
    scaleCtx.fillText('208×208', colCx, baselineY - colH / 2 + 8);
    scaleCtx.fillText('172px SLOT', colCx, ch - 6);
    scaleCtx.restore();
    scaleCtx.textAlign = 'left';
  };

  let lastTs = performance.now();

  const render = (now: number) => {
    const dt = Math.min(80, now - lastTs);
    lastTs = now;
    const t = now * 0.004;

    for (const card of cards) {
      const { ctx, spec, img } = card;
      const frames = spec.animations[card.activeAnim] ?? [0];
      if (playing) {
        const interval = getAnimIntervalMs(card.activeAnim, frames.length);
        card.animAccumMs += dt * speed;
        if (card.animAccumMs >= interval) {
          card.animAccumMs %= interval;
          card.animStep += 1;
        }
      }

      if (card.el.style.display === 'none') continue;

      const cw = spec.frameWidth;
      const ch = spec.frameHeight;
      ctx.clearRect(0, 0, cw, ch);
      ctx.imageSmoothingEnabled = false;

      if (showGrid) {
        ctx.strokeStyle = 'rgba(72, 201, 214, 0.24)';
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, cw - 1, ch - 1);
        ctx.strokeStyle = 'rgba(245, 185, 66, 0.6)';
        ctx.beginPath();
        ctx.moveTo(0, spec.footAnchorY + 0.5);
        ctx.lineTo(cw, spec.footAnchorY + 0.5);
        ctx.stroke();
      }

      if (showAura && spec.category === 'hero') {
        ctx.save();
        ctx.fillStyle = 'rgba(126, 34, 206, 0.28)';
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
        ctx.beginPath();
        ctx.ellipse(cw / 2, spec.footAnchorY + 1, 26, 7, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const stepInAnim = card.animStep % frames.length;
      const frameIdx = frames[stepInAnim];
      const drawn = drawSheetFrameSafe(ctx, img, spec.cols, cw, ch, frameIdx, 0, 0, cw, ch);

      if (showAura && spec.category === 'hero' && corvidFxImg.complete && corvidFxImg.naturalWidth > 0) {
        const fxCellW = corvidFxImg.naturalWidth / CORVID_FX_SHEET.cols;
        const fxCellH = corvidFxImg.naturalHeight;
        for (let i = 0; i < 3; i++) {
          const ang = t + i * ((Math.PI * 2) / 3);
          const ox = Math.cos(ang) * 30;
          const oy = 38 + Math.sin(ang * 2 + i) * 14;
          const fxIdx = i === 2 ? 1 : 0;
          ctx.drawImage(
            corvidFxImg,
            fxIdx * fxCellW,
            0,
            fxCellW,
            fxCellH,
            Math.round(cw / 2 + ox - 12),
            Math.round(spec.footAnchorY - oy - 12),
            24,
            24
          );
        }
      }

      if (showSockets) {
        if (spec.category === 'hero') {
          const socks = WEAPON_SOCKETS[spec.id as FighterId] as ExtendedHeroSockets | undefined;
          if (socks) {
            let s: FistSocket;
            if (card.activeAnim === 'walk' && socks.walkFrames && socks.walkFrames.length > 0) {
              s = socks.walkFrames[stepInAnim % socks.walkFrames.length];
            } else if (card.activeAnim.includes('weapon_swing') && socks.weaponCleave) {
              s = stepInAnim === 0 && socks.weaponWindup ? socks.weaponWindup : socks.weaponCleave;
            } else if (card.activeAnim.includes('blitz') && socks.blitz) {
              s = socks.blitz;
            } else if (card.activeAnim.includes('jump') && socks.jump) {
              s = socks.jump;
            } else if (card.activeAnim.includes('jab2') || card.activeAnim.includes('finisher')) {
              s = socks.cross;
            } else if (card.activeAnim.includes('jab')) {
              s = socks.jab;
            } else if (card.activeAnim === 'walk') {
              s = socks.walk;
            } else {
              s = socks.idle;
            }
            const sx = Math.round(cw / 2 + s.x);
            const sy = Math.round(spec.footAnchorY - s.y);
            ctx.strokeStyle = '#3be07e';
            ctx.beginPath();
            ctx.moveTo(sx - 5, sy);
            ctx.lineTo(sx + 5, sy);
            ctx.moveTo(sx, sy - 5);
            ctx.lineTo(sx, sy + 5);
            ctx.stroke();
          }
        }
        if (spec.hurtboxRadiusX && spec.hurtboxHeightZ) {
          ctx.strokeStyle = 'rgba(72, 201, 214, 0.65)';
          ctx.strokeRect(
            Math.round(cw / 2 - spec.hurtboxRadiusX) + 0.5,
            Math.round(spec.footAnchorY - spec.hurtboxHeightZ) + 0.5,
            spec.hurtboxRadiusX * 2,
            spec.hurtboxHeightZ
          );
        }
        if (spec.gripPoint) {
          const { x: gx, y: gy } = spec.gripPoint;
          ctx.strokeStyle = '#3be07e';
          ctx.beginPath();
          ctx.moveTo(gx - 6, gy);
          ctx.lineTo(gx + 6, gy);
          ctx.moveTo(gx, gy - 6);
          ctx.lineTo(gx, gy + 6);
          ctx.stroke();
        }
      }

      const dimNote = drawn && (drawn.srcW !== cw || drawn.srcH !== ch) ? `${drawn.srcW}×${drawn.srcH} -> ${cw}×${ch}` : `${cw}×${ch}`;
      card.frameReadout.textContent = `${dimNote} · ${card.activeAnim} [${stepInAnim + 1}/${frames.length} · #${frameIdx}]`;
    }

    renderScaleComparison();
    requestAnimationFrame(render);
  };
  requestAnimationFrame(render);
}

// ---------------------------------------------------------------------------
// Tab 2: Art & Screens Gallery (Eager-Loaded, Categorized, Alpha Backdrops)
// ---------------------------------------------------------------------------

function initArtTab(): void {
  const sectionsWrap = document.getElementById('art-sections')!;
  const filterWrap = document.getElementById('art-filters')!;
  const summaryEl = document.getElementById('art-summary-readout')!;
  const dlg = document.getElementById('art-lightbox') as HTMLDialogElement;
  const dlgTitle = document.getElementById('lightbox-title')!;
  const dlgMeta = document.getElementById('lightbox-meta')!;
  const dlgImg = document.getElementById('lightbox-img') as HTMLImageElement;

  let loadedCount = 0;
  let pendingCount = 0;
  const totalCount = ART_CATALOG.length;

  const updateSummary = () => {
    const extra = pendingCount > 0 ? ` · ${pendingCount} awaiting art generation` : ' · 100% loaded';
    summaryEl.textContent = `Eager-loaded thumbnails: ${loadedCount}/${totalCount} ready${extra} · Checkered backdrop verifies alpha cutouts`;
  };

  // Live 3-frame animated hero portrait preview strip inside the Portraits group
  const heroAnimPreviews: Array<{
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    animImg: HTMLImageElement;
    fallbackImg: HTMLImageElement;
    labelEl: HTMLElement;
  }> = [];

  const groupEls: Array<{ id: ArtGroupId; el: HTMLElement }> = [];

  for (const groupMeta of ART_GROUPS) {
    const items = ART_CATALOG.filter((i) => i.group === groupMeta.id);
    const section = document.createElement('section');
    section.className = 'art-group';
    section.dataset.group = groupMeta.id;

    section.innerHTML = `
      <div class="art-group-head">
        <h2>${groupMeta.title} (${items.length})</h2>
        <span>${groupMeta.subtitle}</span>
      </div>
    `;

    // Add live 3-frame animated portrait preview row at the top of Portraits
    if (groupMeta.id === 'portraits') {
      const animBar = document.createElement('div');
      animBar.className = 'portrait-anim-bar';
      const heroes: Array<{ id: string; name: string }> = [
        { id: 'danny', name: 'DANNY SEXBANG' },
        { id: 'brian', name: 'NINJA BRIAN' },
        { id: 'arin', name: 'ARIN HANSON' }
      ];
      for (const h of heroes) {
        const card = document.createElement('div');
        card.className = 'portrait-anim-card';
        const canvas = document.createElement('canvas');
        canvas.width = HERO_PORTRAIT_ANIM_SHEET.frameWidth;
        canvas.height = HERO_PORTRAIT_ANIM_SHEET.frameHeight;
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;

        const animImg = new Image();
        animImg.src = `../assets/art/portrait-${h.id}-anim.png`;
        const fallbackImg = new Image();
        fallbackImg.src = `../assets/art/portrait-${h.id}.png`;

        const info = document.createElement('div');
        info.className = 'portrait-anim-info';
        info.innerHTML = `
          <h3>${h.name}</h3>
          <p class="portrait-frame-label">96×96 · 3-Frame Animated Portrait</p>
          <p>Neutral -> Blink/Talk -> Battle Shout</p>
        `;
        card.appendChild(canvas);
        card.appendChild(info);
        animBar.appendChild(card);

        heroAnimPreviews.push({
          canvas,
          ctx,
          animImg,
          fallbackImg,
          labelEl: info.querySelector<HTMLElement>('.portrait-frame-label')!
        });
      }
      section.appendChild(animBar);
    }

    const grid = document.createElement('div');
    grid.className = 'art-grid';

    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'art-card';

      const thumb = document.createElement('div');
      thumb.className = `art-thumb${item.alphaBackdrop ? ' art-thumb--alpha' : ''}`;

      // Explicitly eager-loaded (zero loading="lazy")
      const img = document.createElement('img');
      img.src = item.path;
      img.alt = item.title;
      thumb.appendChild(img);

      const topRow = document.createElement('div');
      topRow.className = 'art-card-top';
      const titleEl = document.createElement('h3');
      titleEl.textContent = item.title;
      const dimPill = document.createElement('span');
      dimPill.className = 'art-dim-pill';
      dimPill.textContent = item.badge ?? '...';
      topRow.appendChild(titleEl);
      topRow.appendChild(dimPill);

      const noteEl = document.createElement('p');
      noteEl.textContent = item.note;

      btn.appendChild(thumb);
      btn.appendChild(topRow);
      btn.appendChild(noteEl);

      img.addEventListener('load', () => {
        loadedCount += 1;
        const dims = `${img.naturalWidth}×${img.naturalHeight}`;
        dimPill.textContent = item.badge ? `${item.badge} · ${dims}` : dims;
        updateSummary();
      });
      img.addEventListener('error', () => {
        pendingCount += 1;
        dimPill.textContent = item.badge ? `${item.badge} · PENDING` : 'PENDING';
        dimPill.classList.add('is-pending');
        updateSummary();
      });

      btn.addEventListener('click', () => {
        const dims = img.naturalWidth > 0 ? ` · actual ${img.naturalWidth}×${img.naturalHeight}` : '';
        dlgTitle.textContent = item.title;
        dlgMeta.textContent = `${item.note}${dims} · ${item.path}`;
        dlgImg.src = item.path;
        dlgImg.alt = item.title;
        dlg.showModal();
      });

      grid.appendChild(btn);
    }

    section.appendChild(grid);
    sectionsWrap.appendChild(section);
    groupEls.push({ id: groupMeta.id, el: section });
  }

  // Animate the 3-frame hero portrait preview strip
  const PORTRAIT_STATES = ['FRAME 0: NEUTRAL', 'FRAME 1: BLINK / TALK', 'FRAME 2: BATTLE SHOUT'];
  const PORTRAIT_CYCLE = [0, 0, 1, 0, 2];
  let portraitTick = 0;
  let lastPortraitTs = performance.now();
  const renderPortraitAnims = (now: number) => {
    if (now - lastPortraitTs >= 520) {
      lastPortraitTs = now;
      portraitTick = (portraitTick + 1) % PORTRAIT_CYCLE.length;
    }
    const frameIdx = PORTRAIT_CYCLE[portraitTick];
    for (const p of heroAnimPreviews) {
      const { ctx, canvas, animImg, fallbackImg, labelEl } = p;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      if (animImg.complete && animImg.naturalWidth > 0) {
        const cellW = animImg.naturalWidth / HERO_PORTRAIT_ANIM_SHEET.cols;
        const cellH = animImg.naturalHeight;
        ctx.drawImage(animImg, frameIdx * cellW, 0, cellW, cellH, 0, 0, canvas.width, canvas.height);
        labelEl.textContent = `${Math.round(cellW)}×${cellH} · ${PORTRAIT_STATES[frameIdx]}`;
      } else if (fallbackImg.complete && fallbackImg.naturalWidth > 0) {
        ctx.drawImage(fallbackImg, 0, 0, canvas.width, canvas.height);
        labelEl.textContent = `${fallbackImg.naturalWidth}×${fallbackImg.naturalHeight} · Static (strip pending)`;
      }
    }
    requestAnimationFrame(renderPortraitAnims);
  };
  requestAnimationFrame(renderPortraitAnims);

  filterWrap.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!btn) return;
    const f = btn.dataset.filter ?? 'all';
    filterWrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
    btn.classList.add('is-active');
    for (const g of groupEls) {
      g.el.style.display = f === 'all' || g.id === f ? '' : 'none';
    }
  });

  // Fallback light dismiss when closedBy isn't supported
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e: PointerEvent) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dlg.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    dlg.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) dlg.close();
    });
  }
}

// ---------------------------------------------------------------------------
// Tab 3: Music & SFX Jukebox (Live Modern/Classic A/B + 33 SFX + Spectrum)
// ---------------------------------------------------------------------------

const NEW_V12_SFX = new Set<string>([
  'weapon_swing_blunt',
  'weapon_cleave',
  'weapon_hit_metal',
  'weapon_hit_blade',
  'weapon_break',
  'prop_glass_smash'
]);

function initAudioTab(): void {
  const deck = document.getElementById('jukebox-deck')!;
  const kickerEl = document.getElementById('audio-engine-kicker')!;
  const mixPillEl = document.getElementById('audio-mix-pill')!;
  const btnMixModern = document.getElementById('btn-mix-modern') as HTMLButtonElement;
  const btnMixClassic = document.getElementById('btn-mix-classic') as HTMLButtonElement;
  const trackList = document.getElementById('track-list')!;
  const trackHeading = document.getElementById('track-list-heading')!;
  const sfxBoard = document.getElementById('sfx-board')!;
  const sfxHeading = document.getElementById('sfx-board-heading')!;
  const sfxFilters = document.getElementById('sfx-filters')!;
  const nowTitle = document.getElementById('now-playing-title')!;
  const nowSub = document.getElementById('now-playing-sub')!;
  const stopBtn = document.getElementById('btn-audio-stop')!;
  const volSlider = document.getElementById('audio-volume') as HTMLInputElement;
  const specCanvas = document.getElementById('spectrum-canvas') as HTMLCanvasElement;
  const sctx = specCanvas.getContext('2d')!;

  trackHeading.textContent = `SOUNDTRACK (${MUSIC_TRACK_CATALOG.length} TRACKS)`;
  sfxHeading.textContent = `SFX SOUNDBOARD (${SFX_CATALOG.length})`;

  let currentMixModern = featureFlags.isEnabled('modernAudioMix');

  const syncMixUi = (modern: boolean) => {
    currentMixModern = modern;
    deck.dataset.mix = modern ? 'modern' : 'classic';
    kickerEl.textContent = modern ? 'MODERN-RETRO HYBRID SYNTH' : 'CLASSIC 16-BIT YM2612 FM';
    mixPillEl.textContent = modern ? 'STEREO FX · LIVE A/B' : 'DRY MONO DAC · LIVE A/B';
    btnMixModern.setAttribute('aria-pressed', String(modern));
    btnMixClassic.setAttribute('aria-pressed', String(!modern));
  };

  // Initial sync between FeatureFlags and fmSynth
  fmSynth.setModernMix(currentMixModern);
  syncMixUi(currentMixModern);

  const setAudioMix = (modern: boolean) => {
    fmSynth.unlock();
    fmSynth.setModernMix(modern);
    featureFlags.set('modernAudioMix', modern);
    syncMixUi(modern);
  };

  btnMixModern.addEventListener('click', () => setAudioMix(true));
  btnMixClassic.addEventListener('click', () => setAudioMix(false));

  // Bidirectional sync when modernAudioMix is toggled from the Feature Flags tab
  featureFlags.subscribeKey('modernAudioMix', (enabled) => {
    fmSynth.setModernMix(enabled);
    syncMixUi(enabled);
  });

  const rows = new Map<string, HTMLButtonElement>();
  const syncActiveRow = () => {
    const cur = fmSynth.getCurrentTrack();
    rows.forEach((btn, id) => btn.classList.toggle('is-playing', id === cur));
  };

  for (const t of MUSIC_TRACK_CATALOG) {
    const bars = t.bars ?? 4;
    const steps = bars * 16;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'track-row';
    btn.innerHTML = `
      <span>
        <strong>${t.title}</strong>
        <small>${t.world} · ${t.mood}</small>
      </span>
      <span class="track-badges">
        <span class="tag tag--bars">${bars} BARS</span>
        <span class="tag tag--steps">${steps} STEPS</span>
        <span class="tag tag--enemy">${t.bpm} BPM</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.setModernMix(featureFlags.isEnabled('modernAudioMix'));
      fmSynth.setMusicVolume(Number(volSlider.value));
      fmSynth.playTrack(t.id);
      nowTitle.textContent = `PLAYING: ${t.title}`;
      nowSub.textContent = `${t.world} · ${t.bpm} BPM · ${bars} BARS / ${steps} STEPS · ${t.mood} (${t.id})`;
      syncActiveRow();
    });
    trackList.appendChild(btn);
    rows.set(t.id, btn);
  }

  // SFX category filter chips + all 33 SFX buttons
  const sfxCategories = Array.from(new Set(SFX_CATALOG.map((s) => s.category)));
  const sfxBtns: Array<{ category: string; el: HTMLButtonElement }> = [];

  const makeFilterChip = (label: string, value: string, active = false) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `chip${active ? ' is-active' : ''}`;
    chip.dataset.filter = value;
    chip.textContent = label;
    return chip;
  };
  sfxFilters.appendChild(makeFilterChip(`All (${SFX_CATALOG.length})`, 'all', true));
  for (const cat of sfxCategories) {
    sfxFilters.appendChild(makeFilterChip(cat, cat));
  }

  for (const sfx of SFX_CATALOG) {
    const isNew = NEW_V12_SFX.has(sfx.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sfx-btn${isNew ? ' sfx-btn--new' : ''}`;
    btn.innerHTML = `
      <strong>${sfx.label}${isNew ? ' <span class="tag tag--new">V1.2</span>' : ''}</strong>
      <small>${sfx.category} · ${sfx.id}</small>
    `;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.setModernMix(featureFlags.isEnabled('modernAudioMix'));
      fmSynth.sfx(sfx.id);
    });
    sfxBoard.appendChild(btn);
    sfxBtns.push({ category: sfx.category, el: btn });
  }

  sfxFilters.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!chip) return;
    const f = chip.dataset.filter ?? 'all';
    sfxFilters.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
    chip.classList.add('is-active');
    for (const s of sfxBtns) {
      s.el.style.display = f === 'all' || s.category === f ? '' : 'none';
    }
  });

  stopBtn.addEventListener('click', () => {
    fmSynth.stopMusic();
    nowTitle.textContent = 'Stopped';
    nowSub.textContent = `Select any of ${MUSIC_TRACK_CATALOG.length} tracks or ${SFX_CATALOG.length} SFX buttons to audition`;
    syncActiveRow();
  });

  volSlider.addEventListener('input', () => {
    fmSynth.setMusicVolume(Number(volSlider.value));
  });

  // 32-Bar Live Spectrum Visualizer (fftSize = 64 -> animates on BOTH music AND SFX!)
  const bins = new Uint8Array(32);
  const peaks = new Float32Array(32);
  const drawSpectrum = () => {
    const w = specCanvas.width;
    const h = specCanvas.height;
    sctx.fillStyle = '#090a14';
    sctx.fillRect(0, 0, w, h);

    const analyser = fmSynth.getAnalyser();
    let maxBin = 0;
    if (analyser) {
      analyser.getByteFrequencyData(bins);
      for (let i = 0; i < 32; i++) {
        if (bins[i] > maxBin) maxBin = bins[i];
      }
    } else {
      bins.fill(0);
    }

    const active = maxBin > 1 || fmSynth.isPlaying();
    const barW = Math.floor(w / 32) - 2;
    for (let i = 0; i < 32; i++) {
      const val = bins[i] / 255;
      const bh = Math.max(2, Math.round(val * (h - 8)));
      if (bh >= peaks[i]) {
        peaks[i] = bh;
      } else {
        peaks[i] = Math.max(2, peaks[i] - 0.9);
      }

      if (active && bins[i] > 1) {
        if (currentMixModern) {
          const hue = 190 + Math.round((i / 31) * 115);
          sctx.fillStyle = `hsl(${hue}, 88%, 62%)`;
        } else {
          const hue = 46 - Math.round((i / 31) * 34);
          sctx.fillStyle = `hsl(${hue}, 92%, 56%)`;
        }
      } else {
        sctx.fillStyle = '#252b45';
      }
      const x = i * (barW + 2) + 1;
      sctx.fillRect(x, h - bh - 2, barW, bh);

      if (peaks[i] > 3) {
        sctx.fillStyle = currentMixModern ? '#f4f1e6' : '#f5b942';
        sctx.fillRect(x, h - Math.round(peaks[i]) - 4, barW, 2);
      }
    }
    requestAnimationFrame(drawSpectrum);
  };
  requestAnimationFrame(drawSpectrum);
}

// ---------------------------------------------------------------------------
// Tab 4: Story Arc Timeline & Persistent LocalStorage Markdown Notebook
// ---------------------------------------------------------------------------

function initStoryTab(): void {
  const phasesGrid = document.getElementById('phases-grid')!;
  const timeline = document.getElementById('story-timeline')!;
  const notebook = document.getElementById('story-notebook') as HTMLTextAreaElement;
  const copyBtn = document.getElementById('btn-copy-notes')!;
  const resetBtn = document.getElementById('btn-reset-notes')!;
  const statusEl = document.getElementById('notebook-status')!;

  for (const ph of Object.values(STORY_PHASES)) {
    const card = document.createElement('article');
    card.className = 'phase-card';
    card.style.borderLeftColor = ph.accentHex;
    card.innerHTML = `
      <div class="char-head">
        <h3>${ph.name}</h3>
        <span class="tag" style="color:${ph.accentHex}">${ph.shortBadge}</span>
      </div>
      <p>${ph.description}</p>
      <p style="color:#a2abc6">DMG ×${ph.damageMultiplier} · SPD ×${ph.speedMultiplier} · SP Cost ×${ph.specialHpCostMultiplier} · Swap ${ph.swapCooldownMs}ms</p>
    `;
    phasesGrid.appendChild(card);
  }

  for (const node of STORY_NODES) {
    const card = document.createElement('article');
    card.className = 'node-card';
    card.style.borderTopColor = node.accentColor;
    card.innerHTML = `
      <div class="char-head">
        <h3>${node.title}</h3>
        <span class="tag" style="color:${node.status === 'implemented' ? '#3be07e' : '#48c9d6'}">${node.status}</span>
      </div>
      <p class="node-sub">${node.subtitle} · vs. ${node.antagonist}</p>
      <p>${node.summary}</p>
      <div class="node-impact"><strong>Gameplay Impact:</strong> ${node.gameplayImpact}</div>
      ${
        node.studioLaunchQuery
          ? `<a class="studio-btn studio-btn--primary" data-game-link="${node.studioLaunchQuery}" href="${buildGameHref(node.studioLaunchQuery)}">TEST IN GAME</a>`
          : ''
      }
    `;
    timeline.appendChild(card);
  }

  const STORAGE_KEY = 'sog_story_notebook_v1';
  notebook.value = localStorage.getItem(STORAGE_KEY) ?? '';
  notebook.addEventListener('input', () => {
    localStorage.setItem(STORAGE_KEY, notebook.value);
    statusEl.textContent = 'Saved locally.';
  });

  copyBtn.addEventListener('click', async () => {
    const text = notebook.value.trim() || '(No notes yet)';
    try {
      await navigator.clipboard.writeText(text);
      statusEl.textContent = 'Copied Markdown notes to clipboard!';
    } catch {
      notebook.select();
      statusEl.textContent = 'Selected text — press Ctrl+C / Cmd+C to copy.';
    }
  });

  resetBtn.addEventListener('click', () => {
    notebook.value = '';
    localStorage.removeItem(STORAGE_KEY);
    statusEl.textContent = 'Notebook cleared.';
  });
}

// ---------------------------------------------------------------------------
// Tab 5: Feature Flags Control Panel (Live localStorage + ?ff= URL Share)
// ---------------------------------------------------------------------------

function initFlagsTab(): void {
  const grid = document.getElementById('flags-grid')!;
  const filterWrap = document.getElementById('flags-filters')!;
  const resetBtn = document.getElementById('btn-flags-reset')!;
  const copyBtn = document.getElementById('btn-flags-copy')!;
  const launchLink = document.getElementById('btn-flags-launch') as HTMLAnchorElement;
  const queryPreview = document.getElementById('flags-query-preview')!;
  const statusEl = document.getElementById('flags-status')!;
  const tabBadge = document.getElementById('tab-flags-badge')!;

  const nativeSwitchSupported = 'switch' in HTMLInputElement.prototype;
  const allChip = filterWrap.querySelector<HTMLButtonElement>('[data-filter="all"]');
  if (allChip) allChip.textContent = `All (${FEATURE_FLAG_CATALOG.length})`;

  interface FlagRowRefs {
    meta: FeatureFlagMeta;
    card: HTMLElement;
    input: HTMLInputElement;
    stateText: HTMLElement;
    modBadge: HTMLElement;
    urlBadge: HTMLElement;
  }

  const rows = new Map<FeatureFlagKey, FlagRowRefs>();

  for (const meta of FEATURE_FLAG_CATALOG) {
    const card = document.createElement('article');
    card.className = `flag-card${meta.experimental ? ' is-experimental' : ''}`;
    card.dataset.category = meta.category;

    const switchId = `flag-switch-${meta.key}`;
    const enabled = featureFlags.isEnabled(meta.key);

    card.innerHTML = `
      <div class="flag-card-top">
        <div>
          <h3>${meta.label}</h3>
          <code class="flag-key">${meta.key}</code>
        </div>
        <label class="flag-switch-label" for="${switchId}">
          <span class="flag-state-text${enabled ? ' is-on' : ''}">${enabled ? 'ON' : 'OFF'}</span>
          <input
            type="checkbox"
            id="${switchId}"
            switch
            ${enabled ? 'checked' : ''}
            aria-label="Toggle ${meta.label}"
          />
        </label>
      </div>
      <p class="flag-desc">${meta.description}</p>
      <div class="flag-badges">
        <span class="tag tag--${meta.category}">${meta.category}</span>
        <span class="tag tag--enemy">DEFAULT: ${meta.defaultValue ? 'ON' : 'OFF'}</span>
        ${meta.experimental ? '<span class="tag tag--exp">EXPERIMENTAL</span>' : ''}
        <span class="tag tag--bars flag-mod-badge" hidden>MODIFIED</span>
        <span class="tag tag--new flag-url-badge" hidden>URL OVERRIDE</span>
      </div>
    `;

    const input = card.querySelector<HTMLInputElement>(`#${switchId}`)!;
    const stateText = card.querySelector<HTMLElement>('.flag-state-text')!;
    const modBadge = card.querySelector<HTMLElement>('.flag-mod-badge')!;
    const urlBadge = card.querySelector<HTMLElement>('.flag-url-badge')!;

    if (!nativeSwitchSupported) {
      input.classList.add('flag-switch--fallback');
      input.setAttribute('role', 'switch');
      input.setAttribute('aria-checked', String(enabled));
    }

    input.addEventListener('change', () => {
      featureFlags.set(meta.key, input.checked);
      statusEl.textContent = `${meta.key} -> ${input.checked ? 'ON' : 'OFF'} (saved to localStorage)`;
    });

    grid.appendChild(card);
    rows.set(meta.key, { meta, card, input, stateText, modBadge, urlBadge });
  }

  const syncFlagsUi = () => {
    let modifiedCount = 0;
    for (const { meta, card, input, stateText, modBadge, urlBadge } of rows.values()) {
      const enabled = featureFlags.isEnabled(meta.key);
      const isModified = enabled !== meta.defaultValue;
      const isUrlOverride = featureFlags.hasUrlOverride(meta.key);
      if (isModified) modifiedCount += 1;

      input.checked = enabled;
      if (!nativeSwitchSupported) {
        input.setAttribute('aria-checked', String(enabled));
      }
      stateText.textContent = enabled ? 'ON' : 'OFF';
      stateText.classList.toggle('is-on', enabled);
      card.classList.toggle('is-modified', isModified);
      modBadge.hidden = !isModified;
      urlBadge.hidden = !isUrlOverride;
    }

    tabBadge.hidden = modifiedCount === 0;
    tabBadge.textContent = String(modifiedCount);

    const launchHref = buildGameHref('', true);
    launchLink.href = launchHref;
    const diffQs = featureFlags.toQueryString(false);
    queryPreview.textContent = diffQs
      ? `${diffQs} (${modifiedCount} modified from default)`
      : `${featureFlags.toQueryString(true)} (all defaults)`;

    syncAllGameLinks();
  };

  syncFlagsUi();
  featureFlags.subscribe(() => syncFlagsUi());

  filterWrap.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!chip) return;
    const f = chip.dataset.filter ?? 'all';
    filterWrap.querySelectorAll('.chip').forEach((c) => c.classList.remove('is-active'));
    chip.classList.add('is-active');
    for (const { meta, card } of rows.values()) {
      card.style.display = f === 'all' || meta.category === f ? '' : 'none';
    }
  });

  resetBtn.addEventListener('click', () => {
    featureFlags.resetAll();
    statusEl.textContent = 'All 12 feature flags reset to V1.2 defaults.';
  });

  copyBtn.addEventListener('click', async () => {
    const shareUrl = new URL(buildGameHref('', true), window.location.href).toString();
    try {
      await navigator.clipboard.writeText(shareUrl);
      statusEl.textContent = `Copied URL: ${shareUrl}`;
    } catch {
      statusEl.textContent = shareUrl;
    }
  });
}

initTabs();
initCharactersTab();
initArtTab();
initAudioTab();
initStoryTab();
initFlagsTab();
syncAllGameLinks();
