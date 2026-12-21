import {
  fmSynth,
  MUSIC_TRACK_CATALOG,
  SFX_CATALOG,
  STUDIO_TRACK_MANIFEST,
  type CombatIntensityLevel,
  type MusicTrackExt
} from '../audio/fmSynth';
import { GAME_HEIGHT, GAME_WIDTH, HUD_HEIGHT } from '../config/display';
import { IN_STAGE_BANTER, type BanterEntry, type BanterTrigger } from '../data/banter';
import { FIGHTER_MAP } from '../data/characters';
import { ENEMY_DEFS } from '../data/enemies';
import { ENTITY_SIZE_PROFILES, resolveEntitySize } from '../data/entitySizes';
import { ALL_WEAPON_IDS, ITEM_DEFS, type ExtendedWeaponType } from '../data/items';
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
  FX_WEAPON_FRAMES,
  FX_WEAPONS_SHEET,
  GO_ARROW_SHEET,
  HAND_CLASPS_SHEET,
  HELD_WEAPON_FRAMES,
  HELD_WEAPONS_SHEET,
  HERO_FRAMES,
  HERO_HD_SHEET,
  HERO_PORTRAIT_ANIM_SHEET,
  HERO_SHEET,
  HERO_SUPER_FRAMES,
  HERO_SUPER_SHEET,
  HERO_V2_FRAMES,
  HERO_V3_FRAMES,
  HERO_V3_SHEET,
  HERO_V4_FRAMES,
  HERO_V4_SHEET,
  ITEM_FRAMES,
  ITEMS_SHEET,
  PROP_FRAMES,
  PROPS_SHEET,
  RACE_BIKE_FRAMES,
  RACE_BIKES_SHEET,
  RACE_HAZARD_FRAMES,
  RACE_HAZARDS_SHEET,
  SEAGULL_SHEET
} from '../data/spriteFrames';
import { PARALLAX_BANDS, resolveStageVisuals } from '../data/stageTemplates';
import { CHARACTER_BRIEFS, STORY_NODES, STORY_PHASES, type CharacterBrief } from '../data/storyArc';
import { resolveWeaponRigTransform, type WeaponRigTransform } from '../data/weaponSockets';
import { WORLDS } from '../data/worlds';
import {
  isBlinkOnlyPortrait,
  PortraitTalkController,
  type PortraitFrame
} from '../systems/PortraitTalkController';
import { progressStore } from '../systems/ProgressStore';
import { settingsStore } from '../systems/SettingsStore';
import {
  VISUAL_FLAG_KEYS,
  VISUAL_FLAG_VARIANTS,
  visualFlags
} from '../systems/VisualFlags';
import {
  CHARACTER_PORTRAIT_MAP,
  createCharacterInspector,
  getCharacterFeedbackCounts,
  type InspectorCharacterSpec
} from './characterInspector';
import { VISUAL_PITCHES } from './pitchCatalog';
import { initStoryPitchTab } from './storyPitch';
import { initVisualPitchesTab } from './visualPitches';
import type {
  EnemyType,
  EntitySizeClass,
  FighterId,
  ParallaxLayerSpec,
  StageDef
} from '../types/game';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------------------
// Live Asset / Pi Zero 2 W VRAM Telemetry Collector (Shared across Tabs 1, 2, 5)
// ---------------------------------------------------------------------------

interface MeasuredTextureEntry {
  relPath: string;
  width: number;
  height: number;
  vramBytes: number;
}

const STUDIO_ONLY_VRAM_EXCLUDES = new Set<string>([
  'assets/sprites/_qa_preview.png',
  'assets/art/cutscene-corvid.png'
]);
const measuredTextures = new Map<string, MeasuredTextureEntry>();
const heroSheetDims = new Map<FighterId, { width: number; height: number }>();
const vramTelemetryListeners = new Set<() => void>();

function normalizeAssetRelPath(rawPath: string): string {
  return rawPath.replace(/^\.\.\//, '').replace(/^\.\//, '').replace(/^\//, '');
}

function recordRuntimeTextureDims(rawPath: string, width: number, height: number): void {
  if (width <= 0 || height <= 0) return;
  const relPath = normalizeAssetRelPath(rawPath);
  if (!relPath.endsWith('.png')) return;

  if (relPath === 'assets/sprites/hero-danny.png') heroSheetDims.set('danny', { width, height });
  else if (relPath === 'assets/sprites/hero-brian.png') heroSheetDims.set('brian', { width, height });
  else if (relPath === 'assets/sprites/hero-arin.png') heroSheetDims.set('arin', { width, height });

  const fileName = relPath.split('/').pop() ?? '';
  if (STUDIO_ONLY_VRAM_EXCLUDES.has(relPath) || fileName.startsWith('_')) return;
  if (relPath.startsWith('assets/art/bg-') && fileName !== 'bg-corvid-sanctuary.png') return;

  const prev = measuredTextures.get(relPath);
  if (prev && prev.width === width && prev.height === height) return;
  measuredTextures.set(relPath, {
    relPath,
    width,
    height,
    vramBytes: width * height * 4
  });
  for (const fn of vramTelemetryListeners) fn();
}

function subscribeVramTelemetry(listener: () => void): void {
  vramTelemetryListeners.add(listener);
}

// ---------------------------------------------------------------------------
// Shared Studio Activity, Reduced-Motion & Game Launch URL Helpers
// ---------------------------------------------------------------------------

type StudioTabId = 'tab-characters' | 'tab-screens' | 'tab-audio' | 'tab-story' | 'tab-storypitch' | 'tab-pitches' | 'tab-flags';

let activeTabId: StudioTabId = 'tab-characters';
const tabChangeListeners = new Set<(tabId: StudioTabId) => void>();
const visibilityListeners = new Set<() => void>();
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
const reducedMotionListeners = new Set<(reduced: boolean) => void>();

let selectedSandboxStageId: string = WORLDS[0]?.stages[0]?.id ?? 'w1-1';
const sandboxStageListeners = new Set<(stageId: string) => void>();

function getSelectedSandboxStageId(): string {
  return selectedSandboxStageId;
}

function setSelectedSandboxStageId(stageId: string): void {
  if (!stageId || stageId === selectedSandboxStageId) return;
  selectedSandboxStageId = stageId;
  for (const fn of sandboxStageListeners) fn(stageId);
}

function subscribeSandboxStage(listener: (stageId: string) => void): void {
  sandboxStageListeners.add(listener);
}

function populateStageSelect(selectEl: HTMLSelectElement): Map<string, StageDef> {
  const stageById = new Map<string, StageDef>();
  selectEl.innerHTML = '';
  for (const world of WORLDS) {
    const group = document.createElement('optgroup');
    group.label = `WORLD ${world.index + 1}: ${world.name}`;
    for (const st of world.stages) {
      stageById.set(st.id, st);
      const opt = document.createElement('option');
      opt.value = st.id;
      const modeTag = st.modeBadge ? ` [${st.modeBadge}]` : '';
      opt.textContent = `${st.stageNumber} · ${st.title}${modeTag}`;
      group.appendChild(opt);
    }
    selectEl.appendChild(group);
  }
  selectEl.value = selectedSandboxStageId;
  return stageById;
}

function isReducedMotion(): boolean {
  return reducedMotionQuery.matches;
}

function isDocumentVisible(): boolean {
  return !document.hidden;
}

function subscribeTabChange(listener: (tabId: StudioTabId) => void): void {
  tabChangeListeners.add(listener);
}

function subscribeVisibility(listener: () => void): void {
  visibilityListeners.add(listener);
}

function subscribeReducedMotion(listener: (reduced: boolean) => void): void {
  reducedMotionListeners.add(listener);
}

document.addEventListener('visibilitychange', () => {
  for (const fn of visibilityListeners) fn();
});

reducedMotionQuery.addEventListener('change', (e) => {
  for (const fn of reducedMotionListeners) fn(e.matches);
});

function buildGameHref(baseQuery: string, _forceIncludeAllIfDefault = false): string {
  const cleanBase = baseQuery.replace(/^\?/, '');
  const vf = visualFlags.toQueryString();
  const params = new URLSearchParams(cleanBase);
  if (vf && !params.has('vf')) {
    params.set('vf', vf);
  }
  const qs = params.toString();
  return qs ? `../?${qs}` : '../';
}

function syncAllGameLinks(): void {
  document.querySelectorAll<HTMLAnchorElement>('a[data-game-link]').forEach((link) => {
    const base = link.dataset.gameLink ?? '';
    link.href = buildGameHref(base, false);
  });
}

function setChipGroupActive(container: HTMLElement, activeBtn: HTMLButtonElement): void {
  container.querySelectorAll<HTMLButtonElement>('.chip').forEach((chip) => {
    const isActive = chip === activeBtn;
    chip.classList.toggle('is-active', isActive);
    chip.setAttribute('aria-pressed', String(isActive));
  });
}

function syncVisualStylePreview(): void {
  const studioMain = document.getElementById('studio-main');
  const softContours = true;
  const modernColor = true;
  if (studioMain) {
    studioMain.dataset.softContours = String(softContours);
    studioMain.dataset.modernColor = String(modernColor);
  }
  const softBtn = document.getElementById('toggle-soft-contours') as HTMLButtonElement | null;
  if (softBtn) {
    softBtn.setAttribute('aria-pressed', String(softContours));
    softBtn.textContent = softContours ? 'SOFT CONTOURS: ON' : 'SOFT CONTOURS: CLASSIC';
  }
  const colorBtn = document.getElementById('toggle-modern-color') as HTMLButtonElement | null;
  if (colorBtn) {
    colorBtn.setAttribute('aria-pressed', String(modernColor));
    colorBtn.textContent = modernColor ? 'MODERN COLOR: ON' : 'MODERN COLOR: 9-BIT';
  }
}

// ---------------------------------------------------------------------------
// Art & Screens Catalog (Organized by V2.1 Category)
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
    title: 'PORTRAITS, 9 CALM 4-FRAME STRIPS & HUD ICONS',
    subtitle: '96×96 portraits · 9× 384×96 calm 4-frame strips (outROI_MAD=0.00 on f1 & f2) · Vowel-Envelope Inspector · 36×36 HUD icons'
  },
  {
    id: 'key',
    title: 'KEY ART & CUTSCENES',
    subtitle: '480×360 full-screen art & 480×168 cutscene panels (modern-retro 1:1 native resolution)'
  },
  {
    id: 'parallax',
    title: 'STAGE PARALLAX LAYERS (SKY · FAR · MID · WALL · FG)',
    subtitle: 'Checkered dark-grid backdrop verifies real alpha cutouts on far-*, mid-*, wall-*, and fg-* layers'
  },
  {
    id: 'roads',
    title: 'COHESIVE AI ROADS (HORIZONTAL & VERTICAL SEAMLESS)',
    subtitle: '11 painted modern-retro road tiles including W2-R Rift Highway & W3-R Vertical Spire Ascent sky-bridge'
  },
  {
    id: 'sheets',
    title: 'COHESIVE WORLD, WEAPON RIG, CORVID & RACE SPRITESHEETS + BMFONTS',
    subtitle: 'AI-painted props, 18f items, 12f held weapons, 4×6 hand-clasps, 12f fx-weapons, combat FX, Corvid Sanctuary, W2-R/W3-R & BMFonts'
  }
];

const ART_CATALOG: ArtItem[] = [
  // ---- PORTRAITS & ALL 9 CALM 4-FRAME ANIMATED STRIPS (3 HEROES + 5 BOSSES + ELDER CORVID) ----
  {
    title: 'Danny Animated Strip (4f)',
    path: '../assets/art/portrait-danny-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 neutral / half-open / open-talk / battle shout (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'Ninja Brian Animated Strip (4f)',
    path: '../assets/art/portrait-brian-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 neutral / half-lid / calm blink / Death Glare (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'Arin Animated Strip (4f)',
    path: '../assets/art/portrait-arin-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 neutral / half-open / open-talk / Grump rage (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'Lord Conehead Animated Strip (4f)',
    path: '../assets/art/portrait-boss-conehead-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 stern scowl / half-open / open-talk / cone lightning (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'Sven Gatekeeper Animated Strip (4f)',
    path: '../assets/art/portrait-boss-sven-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 stoic frown / half-open / open-talk / club strobe (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'Baki Hanma Animated Strip (4f)',
    path: '../assets/art/portrait-boss-baki-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 stoic stare / half-open / open-talk / Demon-Brain (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'Yujiro Hanma Animated Strip (4f)',
    path: '../assets/art/portrait-boss-yujiro-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 Ogre smirk / half-open / open-talk / crimson roar (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'J.K. Scowling Animated Strip (4f)',
    path: '../assets/art/portrait-boss-jk-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 pursed scowl / half-open / open-talk / arcane roar (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
  },
  {
    title: 'Elder Corvid Animated Strip (4f)',
    path: '../assets/art/portrait-corvid-elder-anim.png',
    group: 'portraits',
    note: '384×96 · 4×1 serene beak / 2px hinge / 5px hinge / starlight prophecy (outROI=0.00)',
    alphaBackdrop: true,
    badge: '4-FRAME · V3'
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
  { title: 'Corvid Sanctuary', path: '../assets/art/bg-corvid-sanctuary.png', group: 'key', note: '480×360 · Crow-free ritual courtyard (17 live ravens)', badge: 'V2.0' },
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
  { title: 'Sky: Rift Highway', path: '../assets/art/sky-rift-highway.png', group: 'parallax', note: '768×156 · W2-R Berlin -> Fantasy hyperspace rift L0', alphaBackdrop: true, badge: 'L0 SKY · V2.0' },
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
  { title: 'Wall: Spire Ascent Buttresses (W3-R)', path: '../assets/art/wall-spire-ascent.png', group: 'parallax', note: '96×256 RGBA · W3-R vertical side-wall parallax (mirrored right)', alphaBackdrop: true, badge: 'VERT WALL · V2.1' },

  // ---- COHESIVE AI ROADS (HORIZONTAL 1024x150 / 256x158 & VERTICAL 320x256) ----
  { title: 'Road: Glasgow Cobbles', path: '../assets/art/road-glasgow.png', group: 'roads', note: '1024×150 · Wet granite & sandstone curb (4x anti-rep)' },
  { title: 'Road: Clockwork Subway', path: '../assets/art/road-subway.png', group: 'roads', note: '1024×150 · Flagstones & orange safety strip (4x anti-rep)' },
  { title: 'Road: Clyde Docks', path: '../assets/art/road-docks.png', group: 'roads', note: '1024×150 · Wharf concrete, timber & rift glint (4x anti-rep)' },
  { title: 'Road: Berlin Kreuzberg', path: '../assets/art/road-berlin.png', group: 'roads', note: '1024×150 · Wet asphalt & red bike lane (4x anti-rep)' },
  { title: 'Road: Berlin U8 Platform', path: '../assets/art/road-ubahn.png', group: 'roads', note: '1024×150 · Terrazzo slabs & ribbed safety edge (4x anti-rep)' },
  { title: 'Road: Baki Fight Dome Pit', path: '../assets/art/road-baki-arena.png', group: 'roads', note: '1024×150 · Packed sand & cracked concrete ring (4x anti-rep)' },
  { title: 'Road: Rift Highway Deck', path: '../assets/art/road-rift-highway.png', group: 'roads', note: '256×158 · W2-R 5-lane high-speed neon astral highway', badge: 'V2.0' },
  { title: 'Road: Emerald Ruins', path: '../assets/art/road-zelda.png', group: 'roads', note: '1024×150 · Mossy flagstones & wildflower edge (4x anti-rep)' },
  { title: 'Road: Airship Timber Deck', path: '../assets/art/road-airship.png', group: 'roads', note: '1024×150 · Sunlit planks & brass rail trim (4x anti-rep)' },
  { title: 'Road: Spire Ascent Skyway (W3-R)', path: '../assets/art/road-spire-ascent.png', group: 'roads', note: '320×256 RGB · W3-R vertical Gothic runic sky-bridge (5 lanes)', badge: 'VERT · V2.1' },
  { title: 'Road: Retcon Spire Marble', path: '../assets/art/road-throne.png', group: 'roads', note: '1024×150 · Obsidian slabs & royal runner (4x anti-rep)' },

  // ---- COHESIVE WORLD, WEAPON RIG, CORVID & RACE SPRITESHEETS & FONTS ----
  { title: 'Held Weapons (12f · 4-Archetype Grips)', path: '../assets/sprites/held-weapons.png', group: 'sheets', note: '720×60 · 12×1 melee, guns & thrown packs w/ per-weapon grip & muzzle', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Pickups & Items Sheet (18f)', path: '../assets/sprites/items.png', group: 'sheets', note: '648×36 · 18×1 food, score & all 12 weapons (incl. 5 v3.0 ranged/thrown)', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Foreground Hand-Clasps Sheet (24f)', path: '../assets/sprites/hand-clasps.png', group: 'sheets', note: '64×96 · 4×6 of 16×16 (4 grip styles × 6 hero rows for 3-layer occlusion)', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Ranged & Thrown Weapon FX (12f)', path: '../assets/sprites/fx-weapons.png', group: 'sheets', note: '288×96 · 6×2 of 48×48 muzzles, bolts, brass casing, fizz-bomb & splash', alphaBackdrop: true, badge: 'V3.0' },
  { title: 'Sanctuary Raven Sheet (16f)', path: '../assets/sprites/corvid-sanctuary.png', group: 'sheets', note: '16 frames · 64×48 · 4×4 living Corvid Sanctuary flock', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Elder Corvid Full-Body (8f)', path: '../assets/sprites/corvid-elder.png', group: 'sheets', note: '8 frames · 96×80 · 4×2 Raven Oracle sage', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Rift Highway Turbo Bikes (12f)', path: '../assets/sprites/race-bikes.png', group: 'sheets', note: '12 frames · 96×96 · 4×3 Danny / Brian / Arin hover-bikes', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Rift Highway Hazards & Boss (12f)', path: '../assets/sprites/race-hazards.png', group: 'sheets', note: '12 frames · 96×96 · 6×2 roadblock, barrier, ramp, rings, turret', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Spire Ascent Sky-Bikes (12f)', path: '../assets/sprites/vertical-bikes.png', group: 'sheets', note: '12 frames · 64×64 · 4×3 top-down Danny / Brian / Arin skiffs', alphaBackdrop: true, badge: 'V2.1' },
  { title: 'Spire Ascent Hazards & Golem (10f)', path: '../assets/sprites/vertical-hazards.png', group: 'sheets', note: '10 frames · 96×96 · 5×2 pillar, lightning, wind pad, orbs, gargoyle, Golem', alphaBackdrop: true, badge: 'V2.1' },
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
    activeTabId = target.id as StudioTabId;
    target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (moveFocus) target.focus();
    for (const fn of tabChangeListeners) fn(activeTabId);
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
// Tab 1: Characters, V1.2 32-Frame Sprites, Held Weapons & Size Comparison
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
  grapple: HERO_FRAMES.grapple,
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

// 64-frame 8x8 V3 Hero layout (960x960) — preserves f0..f55 + adds Row 7 dedicated weapon mastery f56..f63
const HERO_V2_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: HERO_V2_FRAMES.walk,
  sprint: HERO_V2_FRAMES.sprint,
  dodge: HERO_V2_FRAMES.dodge,
  idle: HERO_V2_FRAMES.idle,
  jump: HERO_V2_FRAMES.jump,
  jab1: HERO_V2_FRAMES.jab1,
  jab2: HERO_V2_FRAMES.jab2,
  finisher: HERO_V2_FRAMES.finisher,
  back_attack: HERO_V2_FRAMES.back_attack,
  weapon_swing_1: HERO_V2_FRAMES.weapon_swing_1,
  weapon_swing_2: HERO_V2_FRAMES.weapon_swing_2,
  weapon_swing_3: HERO_V2_FRAMES.weapon_swing_3,
  blitz: HERO_V2_FRAMES.blitz,
  weapon_blitz: HERO_V2_FRAMES.weapon_blitz,
  weapon_jump: HERO_V2_FRAMES.weapon_jump,
  weapon_throw: HERO_V2_FRAMES.weapon_throw,
  jump_kick: HERO_V2_FRAMES.jump_kick,
  pickup: HERO_V2_FRAMES.pickup,
  special_def: HERO_V2_FRAMES.special_def,
  special_off: HERO_V2_FRAMES.special_off,
  grapple: HERO_V2_FRAMES.grapple,
  throw: HERO_V2_FRAMES.throw,
  hurt: HERO_V2_FRAMES.hurt,
  knockdown: HERO_V2_FRAMES.knockdown,
  victory: HERO_V2_FRAMES.victory
};

const HERO_V2_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 10f',
  sprint: 'sprint 6f',
  dodge: 'dodge 4f',
  idle: 'idle 4f',
  jump: 'jump 4f',
  jab1: 'jab1 4f',
  jab2: 'jab2 4f',
  finisher: 'finisher 5f',
  back_attack: 'back_attack',
  weapon_swing_1: 'weapon_swing_1',
  weapon_swing_2: 'weapon_swing_2',
  weapon_swing_3: 'weapon_swing_3',
  blitz: 'blitz 5f',
  weapon_blitz: 'weapon_blitz',
  weapon_jump: 'weapon_jump',
  weapon_throw: 'weapon_throw',
  jump_kick: 'jump_kick 2f',
  special_def: 'special_def 4f',
  special_off: 'special_off 4f',
  throw: 'throw 3f',
  hurt: 'hurt 2f',
  victory: 'victory 2f'
};

const HERO_V3_STUDIO_ANIMS: Record<string, readonly number[]> = {
  ...HERO_V2_STUDIO_ANIMS,
  weapon_idle_ready: HERO_V3_FRAMES.weapon_idle_ready,
  weapon_heavy_rest: HERO_V3_FRAMES.weapon_heavy_rest,
  weapon_aim: HERO_V3_FRAMES.weapon_aim,
  weapon_fire_recoil: HERO_V3_FRAMES.weapon_fire_recoil,
  weapon_shoot: HERO_V3_FRAMES.weapon_shoot,
  weapon_throw_windup: HERO_V3_FRAMES.weapon_throw_windup,
  weapon_throw_release: HERO_V3_FRAMES.weapon_throw_release,
  weapon_throw: HERO_V3_FRAMES.weapon_throw,
  weapon_special: HERO_V3_FRAMES.weapon_special
};

const HERO_V3_STUDIO_LABELS: Record<string, string> = {
  ...HERO_V2_STUDIO_LABELS,
  weapon_idle_ready: 'w_ready #56',
  weapon_heavy_rest: 'w_heavy #57',
  weapon_aim: 'w_aim #58',
  weapon_fire_recoil: 'w_recoil #59',
  weapon_shoot: 'w_shoot 2f',
  weapon_throw_windup: 'w_throw0 #60',
  weapon_throw_release: 'w_throw1 #61',
  weapon_throw: 'w_throw 2f',
  weapon_special: 'w_special 2f'
};

// 100-frame 10x10 V4 Hero layout (1200x1200)
const HERO_V4_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: HERO_V4_FRAMES.walk,
  sprint: HERO_V4_FRAMES.sprint,
  dodge: HERO_V4_FRAMES.dodge,
  idle: HERO_V4_FRAMES.idle,
  jump: HERO_V4_FRAMES.jump,
  jab1: HERO_V4_FRAMES.jab1,
  jab2: HERO_V4_FRAMES.jab2,
  finisher: HERO_V4_FRAMES.finisher,
  back_attack: HERO_V4_FRAMES.back_attack,
  weapon_swing_1: HERO_V4_FRAMES.weapon_swing_1,
  weapon_swing_2: HERO_V4_FRAMES.weapon_swing_2,
  weapon_swing_3: HERO_V4_FRAMES.weapon_swing_3,
  blitz: HERO_V4_FRAMES.blitz,
  weapon_blitz: HERO_V4_FRAMES.weapon_blitz,
  weapon_jump: HERO_V4_FRAMES.weapon_jump,
  weapon_throw: HERO_V4_FRAMES.weapon_throw,
  jump_kick: HERO_V4_FRAMES.jump_kick,
  pickup: HERO_V4_FRAMES.pickup,
  special_def: HERO_V4_FRAMES.special_def,
  special_off: HERO_V4_FRAMES.special_off,
  grapple: HERO_V4_FRAMES.grapple,
  grapple_knee: HERO_V4_FRAMES.grapple_knee,
  throw: HERO_V4_FRAMES.throw,
  hurt: HERO_V4_FRAMES.hurt,
  knockdown: HERO_V4_FRAMES.knockdown,
  victory: HERO_V4_FRAMES.victory,
  weapon_idle_ready: HERO_V4_FRAMES.weapon_idle_ready,
  weapon_heavy_rest: HERO_V4_FRAMES.weapon_heavy_rest,
  weapon_aim: HERO_V4_FRAMES.weapon_aim,
  weapon_fire_recoil: HERO_V4_FRAMES.weapon_fire_recoil,
  weapon_shoot: HERO_V4_FRAMES.weapon_shoot,
  weapon_throw_windup: HERO_V4_FRAMES.weapon_throw_windup,
  weapon_throw_release: HERO_V4_FRAMES.weapon_throw_release,
  weapon_special: HERO_V4_FRAMES.weapon_special
};

const HERO_V4_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 10f',
  sprint: 'sprint 8f',
  dodge: 'dodge 6f',
  idle: 'idle 6f',
  jump: 'jump 6f',
  jab1: 'jab1 6f',
  jab2: 'jab2 6f',
  finisher: 'finisher 7f',
  back_attack: 'back_attack 6f',
  weapon_swing_1: 'weapon_swing_1 6f',
  weapon_swing_2: 'weapon_swing_2 6f',
  weapon_swing_3: 'weapon_swing_3 7f',
  blitz: 'blitz 6f',
  weapon_blitz: 'weapon_blitz 5f',
  weapon_jump: 'weapon_jump 5f',
  weapon_throw: 'w_throw 4f',
  jump_kick: 'jump_kick 4f',
  pickup: 'pickup 4f',
  special_def: 'special_def 6f',
  special_off: 'special_off 6f',
  grapple: 'grapple_hold 2f',
  grapple_knee: 'grapple_knee 2f',
  throw: 'throw 5f',
  hurt: 'hurt 4f',
  knockdown: 'knockdown 3f',
  victory: 'victory 4f',
  weapon_idle_ready: 'w_ready #56',
  weapon_heavy_rest: 'w_heavy #57',
  weapon_aim: 'w_aim #58',
  weapon_fire_recoil: 'w_recoil #59',
  weapon_shoot: 'w_shoot 4f',
  weapon_throw_windup: 'w_throw0 #60',
  weapon_throw_release: 'w_throw1 #61',
  weapon_special: 'w_special 5f'
};

// 48-frame 8x6 V4 Boss layout
const BOSS_V4_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: BOSS_V4_FRAMES.walk,
  idle: BOSS_V4_FRAMES.idle,
  attack1: BOSS_V4_FRAMES.attack1,
  attack2: BOSS_V4_FRAMES.attack2,
  windup: BOSS_V4_FRAMES.windup,
  guard: BOSS_V4_FRAMES.guard,
  roar: BOSS_V4_FRAMES.roar,
  hurt: BOSS_V4_FRAMES.hurt,
  knockdown: BOSS_V4_FRAMES.knockdown
};

const BOSS_V4_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 10f',
  idle: 'idle 6f',
  attack1: 'attack1 6f',
  attack2: 'attack2 6f',
  windup: 'windup 3f',
  guard: 'guard 4f',
  roar: 'roar 5f',
  hurt: 'hurt 4f',
  knockdown: 'knockdown 4f'
};

// 24-frame 6x4 V4 Regular Enemy layout
const ENEMY_V4_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: ENEMY_V4_FRAMES.walk,
  idle: ENEMY_V4_FRAMES.idle,
  attack1: ENEMY_V4_FRAMES.attack1,
  attack2: ENEMY_V4_FRAMES.attack2,
  guard: ENEMY_V4_FRAMES.guard,
  hurt: ENEMY_V4_FRAMES.hurt,
  knockdown: ENEMY_V4_FRAMES.knockdown
};

const ENEMY_V4_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 8f',
  idle: 'idle 4f',
  attack1: 'attack1 4f',
  attack2: 'attack2 4f',
  guard: 'guard 2f',
  hurt: 'hurt 2f',
  knockdown: 'knockdown 2f'
};

// 30-frame 6x5 V4 Grabbable Enemy layout (preserves 0..23 + adds Row 4 reaction slots 24..29)
const ENEMY_V4_30_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: ENEMY_V4_30_FRAMES.walk,
  idle: ENEMY_V4_30_FRAMES.idle,
  attack1: ENEMY_V4_30_FRAMES.attack1,
  attack2: ENEMY_V4_30_FRAMES.attack2,
  guard: ENEMY_V4_30_FRAMES.guard,
  hurt: ENEMY_V4_30_FRAMES.hurt,
  knockdown: ENEMY_V4_30_FRAMES.knockdown,
  grappled: ENEMY_V4_30_FRAMES.grappled,
  grappled_hit: ENEMY_V4_30_FRAMES.grappled_hit,
  thrown_lift: ENEMY_V4_30_FRAMES.thrown_lift,
  thrown_spin: ENEMY_V4_30_FRAMES.thrown_spin,
  grapple_break: ENEMY_V4_30_FRAMES.grapple_break
};

const ENEMY_V4_30_STUDIO_LABELS: Record<string, string> = {
  ...ENEMY_V4_STUDIO_LABELS,
  grappled: 'grappled 2f',
  grappled_hit: 'gut_hit 2f',
  thrown_lift: 'thrown_lift',
  thrown_spin: 'thrown_spin',
  grapple_break: 'grapple_break'
};

// 36-frame 6x6 V4 Grabbable Enemy layout (preserves 0..29 + Row 5 4f hurdled somersault, rebound & hoist flail)
const ENEMY_V4_36_STUDIO_ANIMS: Record<string, readonly number[]> = {
  ...ENEMY_V4_30_STUDIO_ANIMS,
  thrown_lift: ENEMY_V4_36_FRAMES.thrown_lift,
  thrown_spin: ENEMY_V4_36_FRAMES.thrown_spin,
  thrown_rebound: ENEMY_V4_36_FRAMES.thrown_rebound
};

const ENEMY_V4_36_STUDIO_LABELS: Record<string, string> = {
  ...ENEMY_V4_30_STUDIO_LABELS,
  thrown_lift: 'thrown_lift 2f',
  thrown_spin: 'thrown_flight 4f',
  thrown_rebound: 'thrown_rebound'
};

// Extended 16-frame 4x4 Boss layout (8f 3/4 walk [8..13, 1, 2], idle 2f [0, 3], 14 guard, 15 roar)
const BOSS_EXTENDED_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: BOSS_EXTENDED_FRAMES.walk,
  idle: BOSS_EXTENDED_FRAMES.idle,
  idle2: [3],
  attack1: BOSS_EXTENDED_FRAMES.attack1,
  attack2: BOSS_EXTENDED_FRAMES.attack2,
  guard: BOSS_EXTENDED_FRAMES.guard,
  roar: BOSS_EXTENDED_FRAMES.roar,
  hurt: BOSS_EXTENDED_FRAMES.hurt,
  knockdown: BOSS_EXTENDED_FRAMES.knockdown
};

const BOSS_EXTENDED_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 8f',
  idle: 'idle 2f',
  idle2: 'idle2 #3',
  attack1: 'attack1',
  attack2: 'attack2',
  guard: 'guard',
  roar: 'roar',
  hurt: 'hurt',
  knockdown: 'knockdown'
};

// Extended 16-frame 4x4 Regular Enemy & Miniboss layout (8f 3/4 walk [8..15], idle 2f [0, 1], guard [2])
const ENEMY_EXTENDED_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: ENEMY_EXTENDED_FRAMES.walk,
  idle: ENEMY_EXTENDED_FRAMES.idle,
  idle2: [1],
  guard: ENEMY_EXTENDED_FRAMES.guard,
  attack1: ENEMY_EXTENDED_FRAMES.attack1,
  attack2: ENEMY_EXTENDED_FRAMES.attack2,
  hurt: ENEMY_EXTENDED_FRAMES.hurt,
  knockdown: ENEMY_EXTENDED_FRAMES.knockdown
};

const ENEMY_EXTENDED_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 8f',
  idle: 'idle 2f',
  idle2: 'idle2 #1',
  guard: 'guard #2',
  attack1: 'attack1',
  attack2: 'attack2',
  hurt: 'hurt',
  knockdown: 'knockdown'
};

// 6-frame 6x1 Biker layout (864x120: ride [0..3], attack [4], hurt [5])
const BIKER_STUDIO_ANIMS: Record<string, readonly number[]> = {
  ride: BIKER_FRAMES.ride,
  attack: BIKER_FRAMES.attack,
  hurt: BIKER_FRAMES.hurt
};

const BIKER_STUDIO_LABELS: Record<string, string> = {
  ride: 'ride 4f',
  attack: 'attack #4',
  hurt: 'hurt #5'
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
    const fighterDef = FIGHTER_MAP[brief.id as FighterId];
    const prof = resolveEntitySize(fighterDef ?? brief);
    const targetHeightPx = brief.targetHeightPx || prof.targetHeightPx;
    // All 3 playable heroes (Danny, Brian, Arin) ship 64-frame 960x960 V3 sheets (auto-fallback to 56f/32f)!
    return {
      id: brief.id,
      name: brief.name,
      category: 'hero',
      roleLabel: brief.roleLabel,
      worldTag: `${brief.worldTag} · 64f V3 Sheet`,
      textureKey: fighterDef?.textureKey ?? brief.textureKey,
      frameWidth: HERO_V3_SHEET.frameWidth,
      frameHeight: HERO_V3_SHEET.frameHeight,
      footAnchorY: HERO_V3_SHEET.footAnchorY,
      cols: HERO_V3_SHEET.cols,
      rows: HERO_V3_SHEET.rows,
      targetHeightPx,
      sizeBadgeKind: prof.sizeClass,
      sizeBadgeLabel: formatSizeClassLabel(prof.sizeClass, targetHeightPx),
      shadowWidth: prof.shadowWidth,
      shadowHeight: prof.shadowHeight,
      hurtboxRadiusX: prof.hurtboxRadiusX,
      hurtboxHeightZ: prof.hurtboxHeightZ,
      paletteHex: brief.paletteHex,
      appearanceBrief: brief.appearanceBrief,
      promptAnchor: brief.promptAnchor,
      artStyleNote: brief.artStyleNote,
      defaultAnim: 'walk',
      animations: HERO_V3_STUDIO_ANIMS,
      animLabels: HERO_V3_STUDIO_LABELS
    };
  }

  if (brief.category === 'biker') {
    const heightPx = brief.targetHeightPx || 88;
    return {
      id: brief.id,
      name: brief.name,
      category: 'biker',
      roleLabel: brief.roleLabel,
      worldTag: `${brief.worldTag} · 6f Sheet`,
      textureKey: brief.textureKey,
      frameWidth: BIKER_SHEET.frameWidth,
      frameHeight: BIKER_SHEET.frameHeight,
      footAnchorY: BIKER_SHEET.footAnchorY,
      cols: BIKER_SHEET.cols,
      rows: BIKER_SHEET.rows,
      targetHeightPx: heightPx,
      sizeBadgeKind: 'biker',
      sizeBadgeLabel: `BIKER · ${BIKER_SHEET.frameWidth}×${BIKER_SHEET.frameHeight} · 6F`,
      shadowWidth: 68,
      shadowHeight: 14,
      paletteHex: brief.paletteHex,
      appearanceBrief: brief.appearanceBrief,
      promptAnchor: brief.promptAnchor,
      artStyleNote: brief.artStyleNote,
      defaultAnim: 'ride',
      animations: BIKER_STUDIO_ANIMS,
      animLabels: BIKER_STUDIO_LABELS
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

  // Derive enemies & bosses directly from ENEMY_DEFS + ENTITY_SIZE_PROFILES (single source of truth)
  const enemyKey = (brief.enemyType ?? brief.id) as EnemyType;
  const enemyDef = ENEMY_DEFS[enemyKey];
  const prof = resolveEntitySize(
    enemyDef ?? {
      sizeClass: brief.sizeClass,
      isBoss: brief.category === 'boss'
    }
  );
  const textureKey = enemyDef?.textureKey ?? brief.textureKey;
  const isTrueBossSheet = brief.category === 'boss' && textureKey.startsWith('boss-');
  const targetHeightPx = enemyDef?.sizeOverride?.targetHeightPx ?? brief.targetHeightPx ?? prof.targetHeightPx;
  return {
    id: brief.id,
    name: brief.name,
    category: brief.category,
    roleLabel: brief.roleLabel,
    worldTag: `${brief.worldTag} · 16f Sheet`,
    textureKey,
    frameWidth: prof.frameWidth,
    frameHeight: prof.frameHeight,
    footAnchorY: prof.footAnchorY,
    cols: 4,
    rows: 4,
    targetHeightPx,
    sizeBadgeKind: prof.sizeClass,
    sizeBadgeLabel: formatSizeClassLabel(prof.sizeClass, targetHeightPx),
    shadowWidth: prof.shadowWidth,
    shadowHeight: prof.shadowHeight,
    hurtboxRadiusX: prof.hurtboxRadiusX,
    hurtboxHeightZ: prof.hurtboxHeightZ,
    paletteHex: brief.paletteHex,
    appearanceBrief: brief.appearanceBrief,
    promptAnchor: brief.promptAnchor,
    artStyleNote: brief.artStyleNote,
    defaultAnim: 'walk',
    animations: isTrueBossSheet ? BOSS_EXTENDED_STUDIO_ANIMS : ENEMY_EXTENDED_STUDIO_ANIMS,
    animLabels: isTrueBossSheet ? BOSS_EXTENDED_STUDIO_LABELS : ENEMY_EXTENDED_STUDIO_LABELS
  };
}

const WORLD_SHOWCASE_SPECS: ResolvedSpriteSpec[] = [
  {
    id: 'super-danny',
    name: 'DANNY · UNICORN WIZARD ENCORE',
    category: 'hero',
    roleLabel: '8-Frame Super Special Sheet',
    worldTag: 'Super Special · 8×1 Sheet',
    textureKey: 'super-danny',
    frameWidth: HERO_SUPER_SHEET.frameWidth,
    frameHeight: HERO_SUPER_SHEET.frameHeight,
    footAnchorY: HERO_SUPER_SHEET.footAnchorY,
    cols: HERO_SUPER_SHEET.cols,
    rows: HERO_SUPER_SHEET.rows,
    targetHeightPx: 88,
    sizeBadgeKind: 'standard',
    sizeBadgeLabel: `SUPER · ${HERO_SUPER_SHEET.frameWidth}×${HERO_SUPER_SHEET.frameHeight} · 8F`,
    paletteHex: ['#1a72d6', '#c62430', '#eeb238', '#703c22', '#48e0f0'],
    appearanceBrief:
      'Companion 8-frame Super Special sheet for Danny Sexbang (Unicorn Wizard Encore): glam coil, rising power, airborne cape leap, forward dive windup, twin-palm blast release, wide strum crescendo, landing cushion, and raised-fist encore flourish.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art Danny Sexbang Super Special animation sheet, pure character art on transparent background',
    defaultAnim: 'encore',
    animations: {
      encore: HERO_SUPER_FRAMES.danny
    },
    animLabels: {
      encore: 'encore 8f'
    }
  },
  {
    id: 'corvid-sanctuary',
    name: 'SANCTUARY RAVEN (16F)',
    category: 'npc',
    roleLabel: '16-Frame Living Sanctuary Flock',
    worldTag: 'Corvid Sanctuary · 4×4 Sheet',
    textureKey: 'corvid-sanctuary',
    frameWidth: CORVID_SANCTUARY_SHEET.frameWidth,
    frameHeight: CORVID_SANCTUARY_SHEET.frameHeight,
    footAnchorY: CORVID_SANCTUARY_SHEET.footAnchorY,
    cols: CORVID_SANCTUARY_SHEET.cols,
    rows: CORVID_SANCTUARY_SHEET.rows,
    targetHeightPx: 40,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `CORVID · ${CORVID_SANCTUARY_SHEET.frameWidth}×${CORVID_SANCTUARY_SHEET.frameHeight} · 16F`,
    paletteHex: ['#0e111d', '#312e81', '#6d28d9', '#facc15', '#8072c6'],
    appearanceBrief:
      'Glossy midnight-black Berlin sanctuary raven with iridescent indigo-violet wing highlights, luminous golden eyes, talon-locked perched states (idle, curious head-tilt, wing-mantle ruffle, caw, two-footed hop, V-wing liftoff), and a fluid 6-frame murmuration flight cycle.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art raven sheet with lavender-indigo moonlight rim lift, golden eyes, and smooth 6-frame wingbeat',
    defaultAnim: 'fly',
    animations: {
      idle: CORVID_SANCTUARY_FRAMES.idle,
      tilt: CORVID_SANCTUARY_FRAMES.tilt,
      ruffle: CORVID_SANCTUARY_FRAMES.ruffle,
      caw: CORVID_SANCTUARY_FRAMES.caw,
      hop: CORVID_SANCTUARY_FRAMES.hop,
      liftoff: CORVID_SANCTUARY_FRAMES.liftoff,
      land: CORVID_SANCTUARY_FRAMES.land,
      fly: CORVID_SANCTUARY_FRAMES.fly,
      soar: CORVID_SANCTUARY_FRAMES.soar
    },
    animLabels: {
      idle: 'idle',
      tilt: 'tilt',
      ruffle: 'ruffle',
      caw: 'caw',
      hop: 'hop',
      liftoff: 'liftoff',
      land: 'land',
      fly: 'fly 6f',
      soar: 'soar'
    }
  },
  {
    id: 'corvid-elder',
    name: 'ELDER CORVID (FULL BODY)',
    category: 'npc',
    roleLabel: '8-Frame Raven Oracle Sage',
    worldTag: 'Corvid Sanctuary · 4×2 Sheet',
    textureKey: 'corvid-elder',
    frameWidth: CORVID_ELDER_SHEET.frameWidth,
    frameHeight: CORVID_ELDER_SHEET.frameHeight,
    footAnchorY: CORVID_ELDER_SHEET.footAnchorY,
    cols: CORVID_ELDER_SHEET.cols,
    rows: CORVID_ELDER_SHEET.rows,
    targetHeightPx: 66,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `ELDER · ${CORVID_ELDER_SHEET.frameWidth}×${CORVID_ELDER_SHEET.frameHeight} · 8F`,
    paletteHex: ['#0e111d', '#312e81', '#a855f7', '#facc15', '#e2e8f0'],
    appearanceBrief:
      'Regal oversized European raven sage (~1.5× sanctuary ravens) wearing a silver-gold crescent moon pendant on its breast, iridescent violet hackles, and radiant golden prophecy eyes across idle, wise nod, speaking beak, wide-wing summoning, and airborne hover states.',
    promptAnchor:
      'Modern-retro 32-bit pixel art giant raven sage with crescent moon pendant, violet-indigo plumage, and glowing golden eyes',
    defaultAnim: 'summon',
    animations: {
      idle: CORVID_ELDER_FRAMES.idle,
      nod: CORVID_ELDER_FRAMES.nod,
      speak: CORVID_ELDER_FRAMES.speak,
      summon: CORVID_ELDER_FRAMES.summon,
      hover: CORVID_ELDER_FRAMES.hover
    },
    animLabels: {
      idle: 'idle',
      nod: 'nod',
      speak: 'speak',
      summon: 'summon',
      hover: 'hover'
    }
  },
  {
    id: 'race-bikes',
    name: 'RIFT HIGHWAY TURBO BIKES',
    category: 'biker',
    roleLabel: '12-Frame U-Bahn Hover-Bikes',
    worldTag: 'W2-R Rift Highway · 4×3 Sheet',
    textureKey: 'race-bikes',
    frameWidth: RACE_BIKES_SHEET.frameWidth,
    frameHeight: RACE_BIKES_SHEET.frameHeight,
    footAnchorY: 83,
    cols: RACE_BIKES_SHEET.cols,
    rows: RACE_BIKES_SHEET.rows,
    targetHeightPx: 72,
    sizeBadgeKind: 'biker',
    sizeBadgeLabel: `RACE · ${RACE_BIKES_SHEET.frameWidth}×${RACE_BIKES_SHEET.frameHeight} · 12F`,
    shadowWidth: 64,
    shadowHeight: 12,
    paletteHex: ['#3fa9f5', '#e63946', '#7c1d34', '#22d3ee', '#facc15'],
    appearanceBrief:
      'Danny Sexbang, Ninja Brian, and Arin Hanson riding hotwired glowing Berlin U-Bahn Turbo Hover-Bikes across ride0/ride1, jump wheelie, and blazing cyan-gold turbo boost frames — nose-locked so live mid-race driver swaps snap cleanly in place.',
    promptAnchor:
      'Streets of Rage 4 x Metal Slug x OutRun 32-bit arcade heroes on sleek glowing cyan-steel Berlin hover-chopper',
    defaultAnim: 'danny',
    animations: {
      danny: [...RACE_BIKE_FRAMES.danny.ride, RACE_BIKE_FRAMES.danny.wheelie, RACE_BIKE_FRAMES.danny.turbo],
      brian: [...RACE_BIKE_FRAMES.brian.ride, RACE_BIKE_FRAMES.brian.wheelie, RACE_BIKE_FRAMES.brian.turbo],
      arin: [...RACE_BIKE_FRAMES.arin.ride, RACE_BIKE_FRAMES.arin.wheelie, RACE_BIKE_FRAMES.arin.turbo],
      danny_ride: RACE_BIKE_FRAMES.danny.ride,
      brian_ride: RACE_BIKE_FRAMES.brian.ride,
      arin_ride: RACE_BIKE_FRAMES.arin.ride,
      turbo_all: [RACE_BIKE_FRAMES.danny.turbo, RACE_BIKE_FRAMES.brian.turbo, RACE_BIKE_FRAMES.arin.turbo]
    },
    animLabels: {
      danny: 'danny 4f',
      brian: 'brian 4f',
      arin: 'arin 4f',
      danny_ride: 'danny ride',
      brian_ride: 'brian ride',
      arin_ride: 'arin ride',
      turbo_all: 'turbo boost'
    }
  },
  {
    id: 'race-hazards',
    name: 'RIFT HIGHWAY HAZARDS & BOSS',
    category: 'world',
    roleLabel: '12-Frame Race Props & Pursuit Turret',
    worldTag: 'W2-R Rift Highway · 6×2 Sheet',
    textureKey: 'race-hazards',
    frameWidth: RACE_HAZARDS_SHEET.frameWidth,
    frameHeight: RACE_HAZARDS_SHEET.frameHeight,
    footAnchorY: 84,
    cols: RACE_HAZARDS_SHEET.cols,
    rows: RACE_HAZARDS_SHEET.rows,
    targetHeightPx: 74,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `RACE · ${RACE_HAZARDS_SHEET.frameWidth}×${RACE_HAZARDS_SHEET.frameHeight} · 12F`,
    paletteHex: ['#a855f7', '#22d3ee', '#facc15', '#ef4444', '#64748b'],
    appearanceBrief:
      'Complete W2-R Rift Highway obstacle & enemy cast: shootable concrete roadblock, jumpable violet plasma rift barrier, neon boost ramp, shimmering Golden Star Rings, Rival Spell-Bikers, Swooping Arcane Rift Drones, Rift Mine Orb, and the Retcon Pursuit Gunship Turret chase boss.',
    promptAnchor:
      'Modern-retro 32-bit arcade racing hazards, neon boost ramps, golden star rings, spell-bikers, drones, and floating arcane gunship turret',
    defaultAnim: 'pursuit_turret',
    animations: {
      all_12: Array.from({ length: RACE_HAZARDS_SHEET.totalFrames }, (_, i) => i),
      roadblock: [RACE_HAZARD_FRAMES.roadblock],
      rift_barrier: [RACE_HAZARD_FRAMES.rift_barrier],
      boost_ramp: [RACE_HAZARD_FRAMES.boost_ramp],
      star_rings: RACE_HAZARD_FRAMES.star_ring,
      spell_biker: RACE_HAZARD_FRAMES.rival_biker,
      rift_drone: RACE_HAZARD_FRAMES.rift_drone,
      rift_mine: [RACE_HAZARD_FRAMES.rift_mine],
      pursuit_turret: RACE_HAZARD_FRAMES.pursuit_turret
    },
    animLabels: {
      all_12: 'all 12f',
      roadblock: 'roadblock',
      rift_barrier: 'rift barrier',
      boost_ramp: 'boost ramp',
      star_rings: 'star rings 2f',
      spell_biker: 'spell-biker 2f',
      rift_drone: 'rift drone 2f',
      rift_mine: 'rift mine',
      pursuit_turret: 'pursuit turret 2f'
    }
  },
  {
    id: 'vertical-bikes',
    name: 'SPIRE ASCENT SKY-BIKES (12F)',
    category: 'biker',
    roleLabel: '12-Frame Top-Down Arcane Skiffs',
    worldTag: 'W3-R Spire Ascent · 4×3 Sheet',
    textureKey: 'vertical-bikes',
    frameWidth: 64,
    frameHeight: 64,
    footAnchorY: 58,
    cols: 4,
    rows: 3,
    targetHeightPx: 54,
    sizeBadgeKind: 'biker',
    sizeBadgeLabel: 'SHMUP · 64×64 · 12F',
    shadowWidth: 42,
    shadowHeight: 14,
    paletteHex: ['#3fa9f5', '#e63946', '#f59e0b', '#22d3ee', '#c084fc'],
    appearanceBrief:
      'Top-down vertical shooter crystal skiffs for Danny (cobalt/gold + red cape), Ninja Brian (obsidian stealth + cyan rim-lift & twin scarves), and Arin (fiery-red/bronze + maroon hoodie & blonde fringe) across straight, bank_L, bank_R, and turbo flames — nose-locked at minY=6px across all 3 rows.',
    promptAnchor:
      'Top-down 32-bit arcade shmup sky-skiffs flying north with crisp directional rim-light and nose-locked cross-row swap alignment',
    defaultAnim: 'danny',
    animations: {
      danny: [0, 1, 2, 3],
      brian: [4, 5, 6, 7],
      arin: [8, 9, 10, 11],
      straight: [0, 4, 8],
      bank_l: [1, 5, 9],
      bank_r: [2, 6, 10],
      turbo_all: [3, 7, 11]
    },
    animLabels: {
      danny: 'danny 4f',
      brian: 'brian 4f',
      arin: 'arin 4f',
      straight: 'straight',
      bank_l: 'bank L',
      bank_r: 'bank R',
      turbo_all: 'turbo'
    }
  },
  {
    id: 'vertical-hazards',
    name: 'SPIRE ASCENT HAZARDS & GOLEM (10F)',
    category: 'world',
    roleLabel: '10-Frame Vertical Shmup Hazards & Boss',
    worldTag: 'W3-R Spire Ascent · 5×2 Sheet',
    textureKey: 'vertical-hazards',
    frameWidth: 96,
    frameHeight: 96,
    footAnchorY: 88,
    cols: 5,
    rows: 2,
    targetHeightPx: 82,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: 'SHMUP · 96×96 · 10F',
    paletteHex: ['#a855f7', '#22d3ee', '#10b981', '#facc15', '#ef4444'],
    appearanceBrief:
      'Complete W3-R Retcon Spire Ascent top-down cast: Obsidian Pillar, Lightning Wall Emitter, Wind Boost Pad (^^^), Spread-Shot Orb, Arcane Aegis Shield Orb, 2-frame Swooping Gargoyle, Spire Spell-Turret, and 2-frame Spire Gatekeeper Golem mini-boss (idle & overdrive).',
    promptAnchor:
      'Top-down Gothic fantasy arcade shmup obstacles, glowing power orbs, swooping gargoyles, and armored obsidian Gatekeeper Golem',
    defaultAnim: 'gatekeeper_golem',
    animations: {
      all_10: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
      pillar: [0],
      lightning: [1],
      wind_pad: [2],
      orbs: [3, 4],
      gargoyle: [5, 6],
      turret: [7],
      gatekeeper_golem: [8, 9]
    },
    animLabels: {
      all_10: 'all 10f',
      pillar: 'obsidian pillar',
      lightning: 'lightning wall',
      wind_pad: 'wind pad',
      orbs: 'spread/shield orbs',
      gargoyle: 'gargoyle 2f',
      turret: 'spell-turret',
      gatekeeper_golem: 'gatekeeper golem 2f'
    }
  },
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
    name: 'PICKUPS & FLOOR WEAPONS (18F)',
    category: 'world',
    roleLabel: '18-Frame Cohesive AI Items',
    worldTag: 'Food · Score · All 12 Weapons',
    textureKey: 'items',
    frameWidth: ITEMS_SHEET.frameWidth,
    frameHeight: ITEMS_SHEET.frameHeight,
    footAnchorY: 32,
    cols: ITEMS_SHEET.cols,
    rows: ITEMS_SHEET.rows,
    targetHeightPx: 30,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `ITEMS · ${ITEMS_SHEET.frameWidth}×${ITEMS_SHEET.frameHeight} · 18F`,
    paletteHex: ['#f97316', '#facc15', '#38bdf8', '#a855f7', '#ef4444'],
    appearanceBrief:
      'Grounded pickup sprites for Haggis, Irn-Bru, Cassette, Vinyl, 1UP, Doner Kebab, all 7 melee weapons, plus 5 v3.0 shooting & multi-throw weapons (Synth Blaster, Berlin SMG, Arcane Caster, Kunai Pack, Irn-Bru Bombs).',
    promptAnchor: 'Cohesive painted 32-bit arcade pickups and floor weapons with crisp hue-tinted contours',
    defaultAnim: 'all_18',
    animations: {
      all_18: Array.from({ length: ITEMS_SHEET.totalFrames }, (_, i) => i),
      food: [ITEM_FRAMES.haggis, ITEM_FRAMES.irnbru, ITEM_FRAMES.doner],
      score: [ITEM_FRAMES.cassette, ITEM_FRAMES.vinyl, ITEM_FRAMES.oneup],
      melee: [
        ITEM_FRAMES.cone_bat,
        ITEM_FRAMES.lead_pipe,
        ITEM_FRAMES.club_mate,
        ITEM_FRAMES.ubahn_baton,
        ITEM_FRAMES.hero_sword,
        ITEM_FRAMES.buster_blade
      ],
      ranged_thrown: [
        ITEM_FRAMES.kunai,
        ITEM_FRAMES.synth_blaster,
        ITEM_FRAMES.berlin_smg,
        ITEM_FRAMES.arcane_repeater,
        ITEM_FRAMES.kunai_pack,
        ITEM_FRAMES.irnbru_bombs
      ]
    }
  },
  {
    id: 'world-held-weapons',
    name: 'HELD WEAPONS (12F · 4 ARCHETYPES)',
    category: 'world',
    roleLabel: '12-Frame Equipped Weapons',
    worldTag: 'Weapon Rig v3.0 · Per-Weapon Grip & Muzzle',
    textureKey: 'held-weapons',
    frameWidth: HELD_WEAPONS_SHEET.frameWidth,
    frameHeight: HELD_WEAPONS_SHEET.frameHeight,
    footAnchorY: HELD_WEAPONS_SHEET.gripY,
    cols: HELD_WEAPONS_SHEET.cols,
    rows: HELD_WEAPONS_SHEET.rows,
    targetHeightPx: 48,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `WEAPONS · ${HELD_WEAPONS_SHEET.frameWidth}×${HELD_WEAPONS_SHEET.frameHeight} · 12F`,
    gripPoint: { x: HELD_WEAPONS_SHEET.gripX, y: HELD_WEAPONS_SHEET.gripY },
    paletteHex: ['#f97316', '#94a3b8', '#22d3ee', '#f43f5e', '#a855f7'],
    appearanceBrief:
      'All 12 held weapons across 4 grip archetypes (melee_light, melee_heavy, ranged_gun, thrown_pack) with exact measured handle (gripX, gripY) and barrel/tip (muzzleX, muzzleY) coordinates — toggle SOCKETS & BOXES to verify!',
    promptAnchor: 'Cohesive 32-bit arcade melee bats, swords, cyber blasters, SMGs, arcane casters, kunai packs & fizz-bombs',
    defaultAnim: 'all_12',
    animations: {
      all_12: Array.from({ length: HELD_WEAPONS_SHEET.totalFrames }, (_, i) => i),
      cone_bat: [HELD_WEAPON_FRAMES.cone_bat],
      lead_pipe: [HELD_WEAPON_FRAMES.lead_pipe],
      kunai: [HELD_WEAPON_FRAMES.kunai],
      club_mate: [HELD_WEAPON_FRAMES.club_mate],
      ubahn_baton: [HELD_WEAPON_FRAMES.ubahn_baton],
      hero_sword: [HELD_WEAPON_FRAMES.hero_sword],
      buster_blade: [HELD_WEAPON_FRAMES.buster_blade],
      synth_blaster: [HELD_WEAPON_FRAMES.synth_blaster],
      berlin_smg: [HELD_WEAPON_FRAMES.berlin_smg],
      arcane_repeater: [HELD_WEAPON_FRAMES.arcane_repeater],
      kunai_pack: [HELD_WEAPON_FRAMES.kunai_pack],
      irnbru_bombs: [HELD_WEAPON_FRAMES.irnbru_bombs]
    }
  },
  {
    id: 'world-hand-clasps',
    name: 'FOREGROUND HAND-CLASPS (4×6)',
    category: 'world',
    roleLabel: '24-Frame 3-Layer In-Hand Occlusion',
    worldTag: 'Weapon Rig v3.0 · 4 Grip Styles × 6 Hero Rows',
    textureKey: 'hand-clasps',
    frameWidth: HAND_CLASPS_SHEET.frameWidth,
    frameHeight: HAND_CLASPS_SHEET.frameHeight,
    footAnchorY: 14,
    cols: HAND_CLASPS_SHEET.cols,
    rows: HAND_CLASPS_SHEET.rows,
    targetHeightPx: 14,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `CLASPS · ${HAND_CLASPS_SHEET.frameWidth}×${HAND_CLASPS_SHEET.frameHeight} · 24F`,
    paletteHex: ['#f2c29b', '#1e293b', '#e63946', '#facc15', '#7c1d34'],
    appearanceBrief:
      'Foreground finger/glove clasp overlays rendered over weapon handles (Layer 3) so bats, blades, and blasters sit naturally INSIDE the hero fist: 4 grip styles (melee_closed, heavy_twohand, gun_trigger, throw_pinch) × 6 hero rows (Danny, Brian, Arin + slots #4–#6).',
    promptAnchor: 'Crisp 16x16 pixel-art hero fingers & ninja glove grip overlays matched to skin and cuff palettes',
    defaultAnim: 'all_24',
    animations: {
      all_24: Array.from({ length: HAND_CLASPS_SHEET.totalFrames }, (_, i) => i),
      danny: [0, 1, 2, 3],
      brian: [4, 5, 6, 7],
      arin: [8, 9, 10, 11],
      future_slots: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]
    }
  },
  {
    id: 'world-fx-weapons',
    name: 'RANGED & THROWN WEAPON FX (12F)',
    category: 'world',
    roleLabel: '12-Frame 6×2 Projectile & Muzzle FX',
    worldTag: 'Muzzles · Bolts · Brass Casing · Fizz-Bomb',
    textureKey: 'fx-weapons',
    frameWidth: FX_WEAPONS_SHEET.frameWidth,
    frameHeight: FX_WEAPONS_SHEET.frameHeight,
    footAnchorY: 42,
    cols: FX_WEAPONS_SHEET.cols,
    rows: FX_WEAPONS_SHEET.rows,
    targetHeightPx: 40,
    sizeBadgeKind: 'world',
    sizeBadgeLabel: `W-FX · ${FX_WEAPONS_SHEET.frameWidth}×${FX_WEAPONS_SHEET.frameHeight} · 12F`,
    paletteHex: ['#38bdf8', '#fbbf24', '#a855f7', '#f97316', '#f8fafc'],
    appearanceBrief:
      'Dedicated v3.0 ranged/thrown combat FX atlas: starlight, SMG & arcane muzzle flashes, laser/SMG/arcane crystal bolts, ejecting spinning brass casing, tumbling Irn-Bru fizz-grenade, orange fizzy explosion splash, and spinning kunai.',
    promptAnchor: 'Crisp luminous 48x48 pixel-art muzzle flashes, arcade laser/crystal bolts, brass shell casings & fizzy blast',
    defaultAnim: 'all_12',
    animations: {
      all_12: Array.from({ length: FX_WEAPONS_SHEET.totalFrames }, (_, i) => i),
      muzzles: [FX_WEAPON_FRAMES.muzzle_star, FX_WEAPON_FRAMES.muzzle_smg, FX_WEAPON_FRAMES.muzzle_arcane],
      bolts: [FX_WEAPON_FRAMES.bolt_laser, FX_WEAPON_FRAMES.bolt_smg, FX_WEAPON_FRAMES.bolt_arcane],
      brass_casing: [FX_WEAPON_FRAMES.brass_casing],
      fizz_bomb: FX_WEAPON_ANIMS.fizz_bomb,
      fizz_splash: FX_WEAPON_ANIMS.fizz_splash,
      shuriken: [FX_WEAPON_FRAMES.shuriken_spin]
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
  if (animName === 'walk' && frameCount >= 10) return 62;
  if (animName === 'walk' && frameCount >= 8) return 90;
  if (animName === 'walk' && frameCount >= 6) return 95;
  if (animName === 'sprint') return 80;
  if (animName === 'dodge') return 65;
  if (animName === 'ride' && frameCount >= 4) return 85;
  if (animName === 'idle' && frameCount >= 3) return 185;
  if (animName === 'idle' && frameCount === 2) return 380;
  if (animName === 'jump' && frameCount >= 4) return 155;
  if (animName === 'back_attack') return 85;
  if (animName === 'weapon_shoot') return 110;
  if (animName === 'weapon_special' || animName === 'weapon_throw') return 190;
  if (animName === 'blitz' || animName === 'weapon_blitz') return frameCount >= 4 ? 75 : 120;
  if (animName.startsWith('weapon_swing') || animName.startsWith('jab') || animName === 'finisher') {
    return frameCount >= 4 ? 80 : 120;
  }
  if (animName === 'fly' && frameCount >= 6) return 90;
  if (animName === 'soar') return 125;
  if (animName === 'liftoff' || animName === 'land' || animName === 'hop') return 100;
  if (animName === 'tilt') return 240;
  if (animName === 'ruffle' || animName === 'caw' || animName === 'summon' || animName === 'hover') return 155;
  if (animName === 'nod' || animName === 'speak') return 190;
  if (animName === 'danny' || animName === 'brian' || animName === 'arin' || animName.endsWith('_ride')) return 145;
  if (animName.startsWith('hit_') || animName === 'star_burst' || animName === 'rage_ring') return 110;
  return 170;
}

function drawHeldWeaponSprite(
  ctx: CanvasRenderingContext2D,
  heldWeaponsImg: HTMLImageElement,
  weapon: ExtendedWeaponType,
  rig: WeaponRigTransform
): void {
  if (!heldWeaponsImg.complete || heldWeaponsImg.naturalWidth <= 0) return;
  const col = HELD_WEAPON_FRAMES[weapon];
  const def = ITEM_DEFS[weapon];
  const gripX = def.gripX ?? HELD_WEAPONS_SHEET.gripX;
  const gripY = def.gripY ?? HELD_WEAPONS_SHEET.gripY;
  const cellW = heldWeaponsImg.naturalWidth / HELD_WEAPONS_SHEET.cols;
  const cellH = heldWeaponsImg.naturalHeight;
  ctx.save();
  ctx.translate(rig.x, rig.y);
  ctx.rotate((rig.angleDeg * Math.PI) / 180);
  ctx.drawImage(
    heldWeaponsImg,
    col * cellW,
    0,
    cellW,
    cellH,
    -gripX,
    -gripY,
    HELD_WEAPONS_SHEET.frameWidth,
    HELD_WEAPONS_SHEET.frameHeight
  );
  ctx.restore();
}

function drawHandClaspOverlay(
  ctx: CanvasRenderingContext2D,
  handClaspsImg: HTMLImageElement,
  rig: WeaponRigTransform
): void {
  if (!rig.claspVisible || !handClaspsImg.complete || handClaspsImg.naturalWidth <= 0) return;
  const cellW = handClaspsImg.naturalWidth / HAND_CLASPS_SHEET.cols;
  const cellH = handClaspsImg.naturalHeight / HAND_CLASPS_SHEET.rows;
  const col = rig.claspFrame % HAND_CLASPS_SHEET.cols;
  const row = Math.floor(rig.claspFrame / HAND_CLASPS_SHEET.cols);
  ctx.save();
  ctx.translate(rig.x, rig.y);
  ctx.rotate((rig.angleDeg * Math.PI) / 180);
  ctx.drawImage(
    handClaspsImg,
    col * cellW,
    row * cellH,
    cellW,
    cellH,
    -HAND_CLASPS_SHEET.frameWidth / 2,
    -HAND_CLASPS_SHEET.frameHeight / 2,
    HAND_CLASPS_SHEET.frameWidth,
    HAND_CLASPS_SHEET.frameHeight
  );
  ctx.restore();
}

interface AnimatedCard {
  spec: ResolvedSpriteSpec;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  img: HTMLImageElement;
  activeAnim: string;
  animAccumMs: number;
  animStep: number;
  flipX: boolean;
  userPickedAnim: boolean;
  heroTier: '32f' | '56f' | '64f' | '100f';
  extendedSheetVerified: boolean;
  frameReadout: HTMLElement;
  metaEl: HTMLElement;
  pillsWrap: HTMLElement;
  el: HTMLElement;
}

interface HeroSandboxLinkRef {
  heroId: string;
  heroName: string;
  link: HTMLAnchorElement;
  meta: HTMLElement;
}

const ARCHETYPE_BADGE_SHORT: Readonly<Record<string, string>> = {
  melee_light: 'MELEE',
  melee_heavy: 'HEAVY',
  ranged_gun: 'GUN',
  thrown_pack: 'THROW'
};

function initCharactersTab(): void {
  const grid = document.getElementById('char-grid')!;
  const filterWrap = document.getElementById('char-filters')!;
  const playBtn = document.getElementById('anim-play-toggle') as HTMLButtonElement;
  const prevBtn = document.getElementById('anim-prev') as HTMLButtonElement;
  const stepBtn = document.getElementById('anim-step') as HTMLButtonElement;
  const speedSel = document.getElementById('anim-speed') as HTMLSelectElement;
  const zoomSel = document.getElementById('anim-zoom') as HTMLSelectElement;
  const heldWeaponSel = document.getElementById('hero-held-weapon') as HTMLSelectElement;
  const sandboxStageSel = document.getElementById('hero-sandbox-stage') as HTMLSelectElement;
  const auraBtn = document.getElementById('toggle-corvid-aura') as HTMLButtonElement;
  const socketBtn = document.getElementById('toggle-sockets') as HTMLButtonElement;
  const gridBtn = document.getElementById('toggle-grid') as HTMLButtonElement;
  const softContoursBtn = document.getElementById('toggle-soft-contours') as HTMLButtonElement;
  const modernColorBtn = document.getElementById('toggle-modern-color') as HTMLButtonElement;
  const scaleSection = document.getElementById('scale-comparison-section') as HTMLElement;
  const scaleToggleBtn = document.getElementById('toggle-scale-comparison') as HTMLButtonElement;
  const scaleHideBtn = document.getElementById('scale-strip-hide') as HTMLButtonElement;
  const scaleCanvas = document.getElementById('scale-comparison-canvas') as HTMLCanvasElement;
  const scaleCtx = scaleCanvas.getContext('2d')!;
  const scaleZoomBtn = document.getElementById('scale-strip-zoom') as HTMLButtonElement;

  // Populate Held Weapon live selector with ALL 12 weapons (melee + guns + thrown packs)
  for (const weaponKey of ALL_WEAPON_IDS) {
    const def = ITEM_DEFS[weaponKey];
    const archTag = ARCHETYPE_BADGE_SHORT[def.gripArchetype ?? 'melee_light'] ?? 'MELEE';
    const opt = document.createElement('option');
    opt.value = weaponKey;
    opt.textContent = `${def.label} [${archTag}] (${weaponKey})`;
    heldWeaponSel.appendChild(opt);
  }

  // Populate Sandbox Stage selector from WORLDS (shared with Tab 2 parallax previewer)
  const sandboxStageMap = populateStageSelect(sandboxStageSel);

  let playing = !isReducedMotion();
  let speed = 1;
  let zoom = 2;
  let scaleStripZoom = 2;
  let showScaleComparison = false;
  let selectedWeapon: ExtendedWeaponType | '' = '';
  let showAura = true;
  let showSockets = false;
  let showGrid = true;

  const syncPlayBtn = () => {
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.textContent = playing ? 'PLAYING' : 'PAUSED';
  };
  syncPlayBtn();

  const allSpecs: ResolvedSpriteSpec[] = [
    ...CHARACTER_BRIEFS.map(resolveBriefToV12),
    ...WORLD_SHOWCASE_SPECS
  ];

  const allChip = filterWrap.querySelector<HTMLButtonElement>('[data-filter="all"]');
  if (allChip) allChip.textContent = `All (${allSpecs.length})`;

  const cards: AnimatedCard[] = [];
  const cardById = new Map<string, AnimatedCard>();
  const heroLiveLinks: HeroSandboxLinkRef[] = [];
  const fbSummaryById = new Map<string, HTMLElement>();

  const toInspectorSpec = (spec: ResolvedSpriteSpec): InspectorCharacterSpec => {
    const loadedCard = cardById.get(spec.id);
    const anims: InspectorCharacterSpec['animations'] = {};
    const animLabels: Record<string, string> = { ...(spec.animLabels ?? {}) };

    const resolveDefaultWeapon = (animKey: string): ExtendedWeaponType | undefined => {
      if (spec.category !== 'hero') return undefined;
      if (animKey === 'weapon_heavy_rest' || animKey === 'weapon_swing_3') return 'buster_blade';
      if (animKey === 'weapon_aim' || animKey === 'weapon_fire_recoil' || animKey === 'weapon_shoot') return 'synth_blaster';
      if (animKey.startsWith('weapon_throw')) return 'kunai_pack';
      if (
        animKey === 'weapon_idle_ready' ||
        animKey === 'weapon_swing_1' ||
        animKey === 'weapon_swing_2' ||
        animKey === 'weapon_jump' ||
        animKey === 'weapon_blitz' ||
        animKey === 'weapon_special'
      ) {
        return 'hero_sword';
      }
      return undefined;
    };

    for (const [k, frames] of Object.entries(spec.animations)) {
      const defWpn = resolveDefaultWeapon(k);
      anims[k] = {
        frames,
        fps: 8,
        loop: true,
        stateName: k,
        ...(defWpn ? { defaultWeapon: defWpn } : {})
      };
    }

    // Add paired weapon stance & locomotion clips so heroes can be reviewed with small, big & ranged weapons attached
    if (spec.category === 'hero') {
      anims.stance_small_idle = {
        frames: HERO_V3_FRAMES.weapon_idle_ready,
        fps: 6,
        loop: true,
        stateName: 'idle',
        defaultWeapon: 'hero_sword',
        weaponGroup: 'small'
      };
      animLabels.stance_small_idle = 'Small Wpn: Idle';
      anims.stance_small_walk = {
        frames: HERO_V2_FRAMES.walk,
        fps: 14,
        loop: true,
        stateName: 'walk',
        defaultWeapon: 'hero_sword',
        weaponGroup: 'small'
      };
      animLabels.stance_small_walk = 'Small Wpn: Walk';
      anims.stance_small_swing = {
        frames: [...HERO_V2_FRAMES.weapon_swing_1, ...HERO_V2_FRAMES.weapon_swing_2],
        fps: 14,
        loop: true,
        stateName: 'weapon_swing_1',
        defaultWeapon: 'hero_sword',
        weaponGroup: 'small'
      };
      animLabels.stance_small_swing = 'Small Wpn: Swing';
      anims.stance_big_rest = {
        frames: HERO_V3_FRAMES.weapon_heavy_rest,
        fps: 6,
        loop: true,
        stateName: 'idle',
        defaultWeapon: 'buster_blade',
        weaponGroup: 'big'
      };
      animLabels.stance_big_rest = 'Big Wpn: Rest';
      anims.stance_big_walk = {
        frames: HERO_V2_FRAMES.walk,
        fps: 14,
        loop: true,
        stateName: 'walk',
        defaultWeapon: 'buster_blade',
        weaponGroup: 'big'
      };
      animLabels.stance_big_walk = 'Big Wpn: Walk';
      anims.stance_big_cleave = {
        frames: HERO_V2_FRAMES.weapon_swing_3,
        fps: 12,
        loop: true,
        stateName: 'weapon_swing_3',
        defaultWeapon: 'buster_blade',
        weaponGroup: 'big'
      };
      animLabels.stance_big_cleave = 'Big Wpn: Cleave';
      anims.stance_gun_walk = {
        frames: HERO_V2_FRAMES.walk,
        fps: 14,
        loop: true,
        stateName: 'walk',
        defaultWeapon: 'synth_blaster',
        weaponGroup: 'gun'
      };
      animLabels.stance_gun_walk = 'Ranged: Walk';
      anims.stance_gun_fire = {
        frames: HERO_V3_FRAMES.weapon_shoot,
        fps: 10,
        loop: true,
        stateName: 'weapon_shoot',
        defaultWeapon: 'synth_blaster',
        weaponGroup: 'gun'
      };
      animLabels.stance_gun_fire = 'Ranged: Fire';
    }

    return {
      id: spec.id,
      name: spec.name,
      roleLabel: spec.roleLabel,
      worldTag: spec.worldTag,
      category: spec.category,
      path: loadedCard?.img.src || `../assets/sprites/${spec.textureKey}.png`,
      cols: spec.cols,
      rows: spec.rows,
      frameWidth: spec.frameWidth,
      frameHeight: spec.frameHeight,
      footAnchorY: spec.footAnchorY,
      animations: anims,
      animLabels,
      defaultAnim: spec.defaultAnim
    };
  };

  const syncCardFeedbackBadge = (charId: string) => {
    const el = fbSummaryById.get(charId);
    if (!el) return;
    const { approved, needsChange } = getCharacterFeedbackCounts(charId);
    if (approved === 0 && needsChange === 0) {
      el.textContent = CHARACTER_PORTRAIT_MAP[charId] ? 'Anims + portrait ready' : 'All anims view';
      return;
    }
    const parts: string[] = [];
    if (approved > 0) parts.push(`<span class="fb-ok">OK ${approved}</span>`);
    if (needsChange > 0) parts.push(`<span class="fb-chg">CHG ${needsChange}</span>`);
    el.innerHTML = parts.join(' · ');
  };

  const inspector = createCharacterInspector(
    () => allSpecs.map(toInspectorSpec),
    (charId) => syncCardFeedbackBadge(charId)
  );

  const syncHeroLiveLinks = () => {
    const stageId = getSelectedSandboxStageId();
    const stageObj = sandboxStageMap.get(stageId);
    const stageShort = stageObj ? stageObj.stageNumber : stageId.toUpperCase();
    const weaponLabel = selectedWeapon ? ITEM_DEFS[selectedWeapon].label : 'Unarmed';

    for (const ref of heroLiveLinks) {
      const parts = [
        `stage=${encodeURIComponent(stageId)}`,
        `hero=${encodeURIComponent(ref.heroId)}`
      ];
      if (selectedWeapon) {
        parts.push(`weapon=${encodeURIComponent(selectedWeapon)}`);
      }
      const query = `?${parts.join('&')}`;
      ref.link.dataset.gameLink = query;
      ref.link.href = buildGameHref(query, false);
      ref.link.title = `Launch ${ref.heroName} in ${stageShort} (${weaponLabel}) with active Feature Flags`;
      ref.meta.textContent = `${stageShort} · ${weaponLabel}`;
    }
  };

  let charRafId: number | null = null;
  let charDirty = true;
  let lastTs = performance.now();

  const shouldTickContinuous = (): boolean =>
    activeTabId === 'tab-characters' && isDocumentVisible() && playing;

  const scheduleCharRender = () => {
    if (activeTabId !== 'tab-characters' || !isDocumentVisible()) {
      if (charRafId !== null) {
        cancelAnimationFrame(charRafId);
        charRafId = null;
      }
      return;
    }
    if (charRafId === null && (charDirty || playing)) {
      lastTs = performance.now();
      charRafId = requestAnimationFrame(render);
    }
  };

  const markCharDirty = () => {
    charDirty = true;
    scheduleCharRender();
  };

  const corvidFxImg = new Image();
  corvidFxImg.addEventListener('load', () => {
    recordRuntimeTextureDims('../assets/sprites/corvid-fx.png', corvidFxImg.naturalWidth, corvidFxImg.naturalHeight);
    markCharDirty();
  });
  corvidFxImg.src = '../assets/sprites/corvid-fx.png';

  const heldWeaponsImg = new Image();
  heldWeaponsImg.addEventListener('load', () => {
    recordRuntimeTextureDims('../assets/sprites/held-weapons.png', heldWeaponsImg.naturalWidth, heldWeaponsImg.naturalHeight);
    markCharDirty();
  });
  heldWeaponsImg.src = '../assets/sprites/held-weapons.png';

  const handClaspsImg = new Image();
  handClaspsImg.addEventListener('load', () => {
    recordRuntimeTextureDims('../assets/sprites/hand-clasps.png', handClaspsImg.naturalWidth, handClaspsImg.naturalHeight);
    markCharDirty();
  });
  handClaspsImg.src = '../assets/sprites/hand-clasps.png';

  const syncScaleCanvasSize = () => {
    scaleCanvas.style.width = `${scaleCanvas.width * scaleStripZoom}px`;
    scaleCanvas.style.height = `${scaleCanvas.height * scaleStripZoom}px`;
    scaleZoomBtn.textContent = `SCALE: ${scaleStripZoom}x`;
    scaleZoomBtn.setAttribute('aria-pressed', String(scaleStripZoom === 2));
  };
  syncScaleCanvasSize();

  const syncScaleComparisonVisibility = () => {
    scaleSection.hidden = !showScaleComparison;
    scaleToggleBtn.setAttribute('aria-pressed', String(showScaleComparison));
    scaleToggleBtn.setAttribute('aria-expanded', String(showScaleComparison));
    scaleToggleBtn.textContent = showScaleComparison ? 'SCALE COMPARE: ON' : 'SCALE COMPARE: OFF';
    if (showScaleComparison) {
      syncScaleCanvasSize();
      markCharDirty();
    }
  };
  syncScaleComparisonVisibility();

  const syncCanvasSize = (card: AnimatedCard) => {
    const { frameWidth, frameHeight } = card.spec;
    const effectiveZoom = frameWidth <= 24 ? Math.max(zoom * 2, 4) : frameWidth <= 64 ? Math.max(zoom, 2) : zoom;
    card.canvas.width = frameWidth;
    card.canvas.height = frameHeight;
    card.canvas.style.width = `${Math.round(frameWidth * effectiveZoom)}px`;
    card.canvas.style.height = `${Math.round(frameHeight * effectiveZoom)}px`;
  };

  const rebuildAnimPills = (card: AnimatedCard) => {
    const { spec, pillsWrap } = card;
    pillsWrap.innerHTML = '';
    for (const animName of Object.keys(spec.animations)) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const isCurrent = animName === card.activeAnim;
      btn.className = `anim-pill${isCurrent ? ' is-active' : ''}`;
      btn.setAttribute('aria-pressed', String(isCurrent));
      btn.textContent = spec.animLabels?.[animName] ?? animName;
      btn.addEventListener('click', () => {
        card.activeAnim = animName;
        card.userPickedAnim = true;
        card.animStep = 0;
        card.animAccumMs = 0;
        pillsWrap.querySelectorAll<HTMLButtonElement>('.anim-pill').forEach((p) => {
          const active = p === btn;
          p.classList.toggle('is-active', active);
          p.setAttribute('aria-pressed', String(active));
        });
        markCharDirty();
      });
      pillsWrap.appendChild(btn);
    }
  };

  const syncHeroBadge = (card: AnimatedCard, tier: '32f' | '56f' | '64f' | '100f') => {
    const tagsWrap = card.el.querySelector('.char-head-tags');
    if (!tagsWrap) return;
    card.el.querySelector('.hero-tier-tag')?.remove();
    if (tier === '32f') {
      delete card.el.dataset.hd;
      return;
    }
    card.el.dataset.hd = 'true';
    const tag = document.createElement('span');
    tag.className = tier === '100f' || tier === '64f' ? 'tag tag--v3 hero-tier-tag' : 'tag tag--hd hero-tier-tag';
    tag.textContent = tier === '100f' ? '100F V4' : tier === '64f' ? '64F V3' : '56F HD';
    tagsWrap.insertBefore(tag, tagsWrap.firstChild);
  };

  for (const spec of allSpecs) {
    const el = document.createElement('article');
    el.className = 'char-card';
    el.dataset.category = spec.category;
    const initHeroTier: '32f' | '56f' | '64f' | '100f' =
      spec.category !== 'hero'
        ? '32f'
        : spec.rows >= HERO_V4_SHEET.rows
          ? '100f'
          : spec.rows >= HERO_V3_SHEET.rows
            ? '64f'
            : spec.rows >= HERO_HD_SHEET.rows
            ? '56f'
            : '32f';
    if (initHeroTier !== '32f') {
      el.dataset.hd = 'true';
    }

    const tagClass = `tag--${spec.category}`;
    const sizeBadgeClass = `size-badge--${spec.sizeBadgeKind}`;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const img = new Image();

    const initHeroBadgeHtml =
      initHeroTier === '64f'
        ? '<span class="tag tag--v3 hero-tier-tag">64F V3</span>'
        : initHeroTier === '56f'
          ? '<span class="tag tag--hd hero-tier-tag">56F HD</span>'
          : '';

    el.innerHTML = `
      <div class="char-head">
        <div>
          <h3>${spec.name}</h3>
          <p class="char-meta">${spec.roleLabel} · ${spec.worldTag}</p>
        </div>
        <div class="char-head-tags">
          ${initHeroBadgeHtml}
          <span class="tag ${tagClass}">${spec.category}</span>
          <span class="size-badge ${sizeBadgeClass}">${spec.sizeBadgeLabel}</span>
        </div>
      </div>
      <div class="char-stage"></div>
      <div class="anim-pills"></div>
      <div class="char-inspect-bar">
        <span class="char-fb-summary"></span>
        <button type="button" class="studio-btn char-inspect-btn" title="View all animations &amp; portrait in parallel and save feedback">INSPECT ALL</button>
      </div>
      ${
        spec.category === 'hero'
          ? `<div class="hero-sandbox-bar">
               <span class="hero-sandbox-meta">W1-1 · Unarmed</span>
               <a
                 class="studio-btn studio-btn--primary hero-test-live-btn"
                 data-game-link="?stage=w1-1&amp;hero=${spec.id}"
                 href="../?stage=w1-1&amp;hero=${spec.id}"
                 target="_blank"
                 rel="noopener"
                 aria-label="TEST LIVE -> with ${spec.name}"
               >TEST LIVE -&gt;</a>
             </div>`
          : ''
      }
      <div class="char-foot">
        <span class="frame-readout">${spec.frameWidth}×${spec.frameHeight} · ${spec.defaultAnim}</span>
        <span class="char-foot-right">
          <button type="button" class="anim-pill card-flip-btn" aria-pressed="false" title="Mirror ${spec.name} horizontally">FLIP X</button>
          <span class="palette-dots">${spec.paletteHex
            .map((h) => `<span class="palette-dot" style="background:${h}" title="${h}"></span>`)
            .join('')}</span>
        </span>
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
    const metaEl = el.querySelector<HTMLElement>('.char-meta')!;
    const pillsWrap = el.querySelector<HTMLElement>('.anim-pills')!;
    const flipBtn = el.querySelector<HTMLButtonElement>('.card-flip-btn')!;
    const inspectBtn = el.querySelector<HTMLButtonElement>('.char-inspect-btn')!;
    const fbSummaryEl = el.querySelector<HTMLElement>('.char-fb-summary')!;
    fbSummaryById.set(spec.id, fbSummaryEl);
    syncCardFeedbackBadge(spec.id);
    inspectBtn.addEventListener('click', () => inspector.open(spec.id));
    canvas.addEventListener('click', () => inspector.open(spec.id));

    if (spec.category === 'hero') {
      const link = el.querySelector<HTMLAnchorElement>('.hero-test-live-btn');
      const meta = el.querySelector<HTMLElement>('.hero-sandbox-meta');
      if (link && meta) {
        heroLiveLinks.push({ heroId: spec.id, heroName: spec.name, link, meta });
      }
    }

    const card: AnimatedCard = {
      spec,
      canvas,
      ctx,
      img,
      activeAnim: spec.defaultAnim,
      animAccumMs: 0,
      animStep: 0,
      flipX: false,
      userPickedAnim: false,
      heroTier: initHeroTier,
      extendedSheetVerified: false,
      frameReadout,
      metaEl,
      pillsWrap,
      el
    };
    syncCanvasSize(card);
    rebuildAnimPills(card);

    // Verify 100f V4 (1200x1200) / 64f V3 (960x960) / 56f HD (960x840) / 32f Hero sheet on load
    const detectHeroSheetTier = () => {
      if (spec.category !== 'hero' || !img.complete || img.naturalHeight <= 0) {
        return;
      }
      const nextTier: '32f' | '56f' | '64f' | '100f' =
        img.naturalHeight >= HERO_V4_SHEET.frameHeight * HERO_V4_SHEET.rows
          ? '100f'
          : img.naturalHeight >= HERO_V3_SHEET.frameHeight * HERO_V3_SHEET.rows
            ? '64f'
            : img.naturalHeight >= HERO_HD_SHEET.frameHeight * HERO_HD_SHEET.rows
              ? '56f'
              : '32f';
      if (nextTier === card.heroTier) return;
      card.heroTier = nextTier;
      const baseWorldTag = spec.worldTag.replace(/\s*·\s*\d+f\s*(V4\s*|V3\s*|HD\s*)?Sheet$/i, '');
      if (nextTier === '100f') {
        spec.cols = HERO_V4_SHEET.cols;
        spec.rows = HERO_V4_SHEET.rows;
        spec.animations = HERO_V4_STUDIO_ANIMS;
        spec.animLabels = HERO_V4_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 100f V4 Sheet`;
      } else if (nextTier === '64f') {
        spec.cols = HERO_V3_SHEET.cols;
        spec.rows = HERO_V3_SHEET.rows;
        spec.animations = HERO_V3_STUDIO_ANIMS;
        spec.animLabels = HERO_V3_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 64f V3 Sheet`;
      } else if (nextTier === '56f') {
        spec.cols = HERO_HD_SHEET.cols;
        spec.rows = HERO_HD_SHEET.rows;
        spec.animations = HERO_V2_STUDIO_ANIMS;
        spec.animLabels = HERO_V2_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 56f HD Sheet`;
      } else {
        spec.cols = HERO_SHEET.cols;
        spec.rows = HERO_SHEET.rows;
        spec.animations = HERO_STUDIO_ANIMS;
        spec.animLabels = HERO_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 32f Sheet`;
      }
      card.metaEl.textContent = `${spec.roleLabel} · ${spec.worldTag}`;
      syncHeroBadge(card, nextTier);
      if (!card.userPickedAnim || !(card.activeAnim in spec.animations)) {
        card.activeAnim = 'walk';
        card.animStep = 0;
        card.animAccumMs = 0;
      }
      rebuildAnimPills(card);
    };

    // Verify 48f 8x6 / 24f 6x4 / 16f 4x4 / legacy 8f 4x2 sheets on Enemies, Miniboss & Bosses
    const detectExtendedCombatSheet = () => {
      if (
        card.extendedSheetVerified ||
        (spec.category !== 'boss' && spec.category !== 'enemy') ||
        !img.complete ||
        img.naturalHeight <= 0
      ) {
        return;
      }
      card.extendedSheetVerified = true;
      const isTrueBoss = spec.category === 'boss' && spec.textureKey.startsWith('boss-');
      const isBossV4 = isTrueBoss && img.naturalWidth >= spec.frameWidth * 8 && img.naturalHeight >= spec.frameHeight * 6;
      const isEnemyV4_36 = !isTrueBoss && img.naturalWidth >= spec.frameWidth * 6 && img.naturalHeight >= spec.frameHeight * 6;
      const isEnemyV4_30 = !isTrueBoss && img.naturalWidth >= spec.frameWidth * 6 && img.naturalHeight >= spec.frameHeight * 5;
      const isEnemyV4 = !isTrueBoss && img.naturalWidth >= spec.frameWidth * 6 && img.naturalHeight >= spec.frameHeight * 4;
      const is16f = img.naturalHeight >= spec.frameHeight * 4;
      const baseWorldTag = spec.worldTag.replace(/\s*·\s*\d+f\s*(V4\s*)?Sheet$/i, '');
      if (isBossV4) {
        spec.cols = 8;
        spec.rows = 6;
        spec.animations = BOSS_V4_STUDIO_ANIMS;
        spec.animLabels = BOSS_V4_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 48f V4 Sheet`;
      } else if (isEnemyV4_36) {
        spec.cols = 6;
        spec.rows = 6;
        spec.animations = ENEMY_V4_36_STUDIO_ANIMS;
        spec.animLabels = ENEMY_V4_36_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 36f V4 Sheet`;
      } else if (isEnemyV4_30) {
        spec.cols = 6;
        spec.rows = 5;
        spec.animations = ENEMY_V4_30_STUDIO_ANIMS;
        spec.animLabels = ENEMY_V4_30_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 30f V4 Sheet`;
      } else if (isEnemyV4) {
        spec.cols = 6;
        spec.rows = 4;
        spec.animations = ENEMY_V4_STUDIO_ANIMS;
        spec.animLabels = ENEMY_V4_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 24f V4 Sheet`;
      } else if (is16f) {
        spec.cols = 4;
        spec.rows = 4;
        spec.animations = isTrueBoss ? BOSS_EXTENDED_STUDIO_ANIMS : ENEMY_EXTENDED_STUDIO_ANIMS;
        spec.animLabels = isTrueBoss ? BOSS_EXTENDED_STUDIO_LABELS : ENEMY_EXTENDED_STUDIO_LABELS;
        spec.worldTag = `${baseWorldTag} · 16f Sheet`;
      } else {
        spec.cols = 4;
        spec.rows = 2;
        spec.animations = ENEMY_FRAMES;
        spec.animLabels = undefined;
        spec.worldTag = `${baseWorldTag} · 8f Sheet`;
      }
      card.metaEl.textContent = `${spec.roleLabel} · ${spec.worldTag}`;
      if (!card.userPickedAnim || !(card.activeAnim in spec.animations)) {
        card.activeAnim = 'walk';
        card.animStep = 0;
        card.animAccumMs = 0;
      }
      rebuildAnimPills(card);
    };

    const spriteRelSrc = `../assets/sprites/${spec.textureKey}.png`;
    img.addEventListener('load', () => {
      recordRuntimeTextureDims(spriteRelSrc, img.naturalWidth, img.naturalHeight);
      detectHeroSheetTier();
      detectExtendedCombatSheet();
      markCharDirty();
    });
    img.src = spriteRelSrc;
    if (img.complete && img.naturalWidth > 0) {
      recordRuntimeTextureDims(spriteRelSrc, img.naturalWidth, img.naturalHeight);
      detectHeroSheetTier();
      detectExtendedCombatSheet();
    }

    flipBtn.addEventListener('click', () => {
      card.flipX = !card.flipX;
      flipBtn.setAttribute('aria-pressed', String(card.flipX));
      flipBtn.textContent = card.flipX ? 'FLIPPED' : 'FLIP X';
      markCharDirty();
    });

    grid.appendChild(el);
    cards.push(card);
    cardById.set(spec.id, card);
  }

  syncHeroLiveLinks();

  const stepAll = (delta: number) => {
    playing = false;
    syncPlayBtn();
    for (const c of cards) {
      c.animStep += delta;
    }
    markCharDirty();
  };

  const togglePlaying = () => {
    playing = !playing;
    syncPlayBtn();
    markCharDirty();
  };

  filterWrap.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!btn) return;
    const f = btn.dataset.filter ?? 'all';
    setChipGroupActive(filterWrap, btn);
    for (const c of cards) {
      const isRaceSheet =
        c.spec.id.startsWith('race-') ||
        c.spec.id.startsWith('vertical-') ||
        c.spec.id.startsWith('vrace-');
      const show =
        f === 'all' ||
        c.spec.category === f ||
        (f === 'biker' && (c.spec.category === 'biker' || c.spec.category === 'npc')) ||
        (f === 'race' && isRaceSheet);
      c.el.style.display = show ? '' : 'none';
    }
    markCharDirty();
  });

  playBtn.addEventListener('click', togglePlaying);
  prevBtn.addEventListener('click', () => stepAll(-1));
  stepBtn.addEventListener('click', () => stepAll(1));

  speedSel.addEventListener('change', () => {
    speed = Number(speedSel.value) || 1;
    markCharDirty();
  });
  zoomSel.addEventListener('change', () => {
    zoom = Number(zoomSel.value) || 2;
    cards.forEach(syncCanvasSize);
    markCharDirty();
  });
  heldWeaponSel.addEventListener('change', () => {
    selectedWeapon = (heldWeaponSel.value as ExtendedWeaponType | '') || '';
    syncHeroLiveLinks();
    markCharDirty();
  });
  sandboxStageSel.addEventListener('change', () => {
    if (sandboxStageSel.value) {
      setSelectedSandboxStageId(sandboxStageSel.value);
    }
    syncHeroLiveLinks();
  });
  subscribeSandboxStage((stageId) => {
    if (sandboxStageSel.value !== stageId) {
      sandboxStageSel.value = stageId;
    }
    syncHeroLiveLinks();
  });
  scaleZoomBtn.addEventListener('click', () => {
    scaleStripZoom = scaleStripZoom === 2 ? 1 : 2;
    syncScaleCanvasSize();
  });
  scaleToggleBtn.addEventListener('click', () => {
    showScaleComparison = !showScaleComparison;
    syncScaleComparisonVisibility();
  });
  scaleHideBtn.addEventListener('click', () => {
    showScaleComparison = false;
    syncScaleComparisonVisibility();
  });
  auraBtn.addEventListener('click', () => {
    showAura = !showAura;
    auraBtn.setAttribute('aria-pressed', String(showAura));
    auraBtn.textContent = showAura ? 'CORVID AURA: ON' : 'CORVID AURA: OFF';
    markCharDirty();
  });
  socketBtn.addEventListener('click', () => {
    showSockets = !showSockets;
    socketBtn.setAttribute('aria-pressed', String(showSockets));
    markCharDirty();
  });
  gridBtn.addEventListener('click', () => {
    showGrid = !showGrid;
    gridBtn.setAttribute('aria-pressed', String(showGrid));
    markCharDirty();
  });
  softContoursBtn.disabled = true;
  softContoursBtn.setAttribute('aria-pressed', 'true');
  softContoursBtn.textContent = 'SOFT CONTOURS: ON';
  modernColorBtn.disabled = true;
  modernColorBtn.setAttribute('aria-pressed', 'true');
  modernColorBtn.textContent = 'MODERN COLOR: ON';

  // Keyboard shortcuts for Tab 1: `[` Prev, `]` Next, `Space` Play/Pause
  window.addEventListener('keydown', (e) => {
    if (activeTabId !== 'tab-characters') return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    const target = e.target as HTMLElement | null;
    const tag = target?.tagName ?? '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === '[') {
      e.preventDefault();
      stepAll(-1);
    } else if (e.key === ']') {
      e.preventDefault();
      stepAll(1);
    } else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') {
      e.preventDefault();
      togglePlaying();
    }
  });

  // Shared zero-alloc scratch transform for resolveWeaponRigTransform()
  const rigScratch: WeaponRigTransform = {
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

  const solveStudioHeroWeaponRig = (
    heroId: FighterId,
    activeAnim: string,
    frameIdx: number,
    stepInAnim: number,
    frameCount: number,
    anchorX: number,
    anchorY: number,
    nowMs: number,
    weaponId: ExtendedWeaponType | ''
  ): WeaponRigTransform => {
    const def = weaponId ? ITEM_DEFS[weaponId] : undefined;
    const progress = frameCount > 1 ? stepInAnim / (frameCount - 1) : 0;
    return resolveWeaponRigTransform(
      {
        heroId,
        state: activeAnim,
        frameIdx,
        progress,
        timeMs: nowMs,
        facing: 1,
        anchorX,
        anchorY,
        gripArchetype: def?.gripArchetype ?? 'melee_light',
        weaponId: weaponId || undefined,
        gripX: def?.gripX,
        gripY: def?.gripY,
        muzzleX: def?.muzzleX,
        muzzleY: def?.muzzleY,
        recoilPx: frameIdx === 59 ? (def?.rangedProfile?.recoilPx ?? 3) : 0
      },
      rigScratch
    );
  };

  // 1:1 Scale Comparison Renderer (Danny vs Baki vs Conehead vs Yujiro vs Colossus)
  const renderScaleComparison = (nowMs: number) => {
    const cw = scaleCanvas.width;
    const ch = scaleCanvas.height;
    const baselineY = 198;
    scaleCtx.clearRect(0, 0, cw, ch);
    scaleCtx.imageSmoothingEnabled = false;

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
      const stepInAnim = ((card.animStep % frames.length) + frames.length) % frames.length;
      const frameIdx = frames[stepInAnim];

      if (spec.shadowWidth && spec.shadowHeight) {
        scaleCtx.fillStyle = 'rgba(0, 0, 0, 0.48)';
        scaleCtx.beginPath();
        scaleCtx.ellipse(entry.cx, baselineY, spec.shadowWidth / 2, spec.shadowHeight / 2, 0, 0, Math.PI * 2);
        scaleCtx.fill();
      }

      const dx = Math.round(entry.cx - spec.frameWidth / 2);
      const dy = Math.round(baselineY - spec.footAnchorY);
      const rig =
        spec.category === 'hero' && selectedWeapon
          ? solveStudioHeroWeaponRig(
              spec.id as FighterId,
              card.activeAnim,
              frameIdx,
              stepInAnim,
              frames.length,
              entry.cx,
              baselineY,
              nowMs,
              selectedWeapon
            )
          : null;

      scaleCtx.save();
      if (card.flipX) {
        scaleCtx.translate(entry.cx * 2, 0);
        scaleCtx.scale(-1, 1);
      }
      if (rig && rig.visible && rig.behindBody && selectedWeapon) {
        drawHeldWeaponSprite(scaleCtx, heldWeaponsImg, selectedWeapon, rig);
      }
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
      if (rig && rig.visible && selectedWeapon) {
        if (!rig.behindBody) {
          drawHeldWeaponSprite(scaleCtx, heldWeaponsImg, selectedWeapon, rig);
        }
        drawHandClaspOverlay(scaleCtx, handClaspsImg, rig);
      }
      scaleCtx.restore();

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

    const colProf = ENTITY_SIZE_PROFILES.colossus;
    const colCx = 598;
    const colW = 68;
    const colH = colProf.targetHeightPx;
    const liveColossus = cardById.get('colossus') ?? cardById.get('boss-colossus');
    if (liveColossus && liveColossus.img.complete && liveColossus.img.naturalWidth > 0) {
      const { spec, img } = liveColossus;
      const frames = spec.animations[liveColossus.activeAnim] ?? [0];
      const frameIdx = frames[((liveColossus.animStep % frames.length) + frames.length) % frames.length];
      drawSheetFrameSafe(
        scaleCtx,
        img,
        spec.cols,
        spec.frameWidth,
        spec.frameHeight,
        frameIdx,
        Math.round(colCx - spec.frameWidth / 2),
        Math.round(baselineY - spec.footAnchorY),
        spec.frameWidth,
        spec.frameHeight
      );
      scaleCtx.fillStyle = '#d8b4fe';
      scaleCtx.textAlign = 'center';
      scaleCtx.fillText(`COLOSSUS ${colH}px`, colCx, ch - 6);
      scaleCtx.textAlign = 'left';
    } else {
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
    }
  };

  let auraPhase = 0;

  const render = (now: number) => {
    charRafId = null;
    if (activeTabId !== 'tab-characters' || !isDocumentVisible()) return;

    const dt = Math.min(80, Math.max(0, now - lastTs));
    lastTs = now;
    if (playing) {
      auraPhase += dt * 0.004;
    }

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

      const stepInAnim = ((card.animStep % frames.length) + frames.length) % frames.length;
      const frameIdx = frames[stepInAnim];

      const heroRig =
        spec.category === 'hero'
          ? solveStudioHeroWeaponRig(
              spec.id as FighterId,
              card.activeAnim,
              frameIdx,
              stepInAnim,
              frames.length,
              cw / 2,
              spec.footAnchorY,
              now,
              selectedWeapon
            )
          : null;

      ctx.save();
      if (card.flipX) {
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
      }

      // Layer 1 (optional behind-body heavy shoulder-rest weapon, e.g. Arin f57)
      if (spec.category === 'hero' && selectedWeapon && heroRig && heroRig.visible && heroRig.behindBody) {
        drawHeldWeaponSprite(ctx, heldWeaponsImg, selectedWeapon, heroRig);
      }

      const drawn = drawSheetFrameSafe(ctx, img, spec.cols, cw, ch, frameIdx, 0, 0, cw, ch);

      // Layers 2 & 3: Held Weapon at exact per-weapon (gripX, gripY) + foreground Hand-Clasp Overlay
      if (spec.category === 'hero' && selectedWeapon && heroRig && heroRig.visible) {
        if (!heroRig.behindBody) {
          drawHeldWeaponSprite(ctx, heldWeaponsImg, selectedWeapon, heroRig);
        }
        drawHandClaspOverlay(ctx, handClaspsImg, heroRig);
      }

      if (showSockets) {
        if (spec.category === 'hero' && heroRig) {
          // Green + on dominant NEAR-hand socket
          ctx.strokeStyle = '#3be07e';
          ctx.beginPath();
          ctx.moveTo(heroRig.x - 5, heroRig.y);
          ctx.lineTo(heroRig.x + 5, heroRig.y);
          ctx.moveTo(heroRig.x, heroRig.y - 5);
          ctx.lineTo(heroRig.x, heroRig.y + 5);
          ctx.stroke();
          // Cyan + on world-space muzzle/tip coordinate when a weapon is equipped
          if (selectedWeapon && heroRig.visible) {
            ctx.strokeStyle = '#22d3ee';
            ctx.beginPath();
            ctx.moveTo(heroRig.muzzleX - 4, heroRig.muzzleY);
            ctx.lineTo(heroRig.muzzleX + 4, heroRig.muzzleY);
            ctx.moveTo(heroRig.muzzleX, heroRig.muzzleY - 4);
            ctx.lineTo(heroRig.muzzleX, heroRig.muzzleY + 4);
            ctx.stroke();
          }
        }
        if (spec.id === 'world-held-weapons') {
          const wId = ALL_WEAPON_IDS[frameIdx];
          const wDef = wId ? ITEM_DEFS[wId] : undefined;
          const gx = wDef?.gripX ?? HELD_WEAPONS_SHEET.gripX;
          const gy = wDef?.gripY ?? HELD_WEAPONS_SHEET.gripY;
          ctx.strokeStyle = '#3be07e';
          ctx.beginPath();
          ctx.moveTo(gx - 6, gy);
          ctx.lineTo(gx + 6, gy);
          ctx.moveTo(gx, gy - 6);
          ctx.lineTo(gx, gy + 6);
          ctx.stroke();
          if (wDef?.muzzleX !== undefined && wDef?.muzzleY !== undefined) {
            ctx.strokeStyle = '#22d3ee';
            ctx.beginPath();
            ctx.moveTo(wDef.muzzleX - 5, wDef.muzzleY);
            ctx.lineTo(wDef.muzzleX + 5, wDef.muzzleY);
            ctx.moveTo(wDef.muzzleX, wDef.muzzleY - 5);
            ctx.lineTo(wDef.muzzleX, wDef.muzzleY + 5);
            ctx.stroke();
          }
        } else if (spec.gripPoint) {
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

      ctx.restore();

      if (showAura && spec.category === 'hero' && corvidFxImg.complete && corvidFxImg.naturalWidth > 0) {
        const fxCellW = corvidFxImg.naturalWidth / CORVID_FX_SHEET.cols;
        const fxCellH = corvidFxImg.naturalHeight;
        for (let i = 0; i < 3; i++) {
          const ang = auraPhase + i * ((Math.PI * 2) / 3);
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

      if (showSockets && spec.hurtboxRadiusX && spec.hurtboxHeightZ) {
        ctx.strokeStyle = 'rgba(72, 201, 214, 0.65)';
        ctx.strokeRect(
          Math.round(cw / 2 - spec.hurtboxRadiusX) + 0.5,
          Math.round(spec.footAnchorY - spec.hurtboxHeightZ) + 0.5,
          spec.hurtboxRadiusX * 2,
          spec.hurtboxHeightZ
        );
      }

      const dimNote =
        drawn && (drawn.srcW !== cw || drawn.srcH !== ch)
          ? `${drawn.srcW}×${drawn.srcH} -> ${cw}×${ch}`
          : `${cw}×${ch}`;
      const sockNote =
        showSockets && heroRig
          ? ` · hand(${heroRig.x - cw / 2},${spec.footAnchorY - heroRig.y}) c#${heroRig.claspFrame}${heroRig.behindBody ? ' BEHIND' : ''}`
          : '';
      card.frameReadout.textContent = `${dimNote} · ${card.activeAnim} [${stepInAnim + 1}/${frames.length} · #${frameIdx}]${sockNote}`;
    }

    if (showScaleComparison) {
      renderScaleComparison(now);
    }
    charDirty = false;

    if (shouldTickContinuous()) {
      charRafId = requestAnimationFrame(render);
    }
  };

  subscribeTabChange(() => scheduleCharRender());
  subscribeVisibility(() => scheduleCharRender());
  subscribeReducedMotion((reduced) => {
    if (reduced && playing) {
      playing = false;
      syncPlayBtn();
    }
    markCharDirty();
  });

  scheduleCharRender();
}

// ---------------------------------------------------------------------------
// Tab 2A: Live 480x360 5-Layer Parallax Stage Composite Previewer
// ---------------------------------------------------------------------------

function initParallaxPreviewer(): void {
  const canvas = document.getElementById('parallax-preview-canvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const stageSel = document.getElementById('parallax-stage-select') as HTMLSelectElement;
  const modeBadgeEl = document.getElementById('parallax-mode-badge');
  const playBtn = document.getElementById('parallax-play-toggle') as HTMLButtonElement;
  const speedSel = document.getElementById('parallax-speed') as HTMLSelectElement;
  const zoomBtn = document.getElementById('parallax-zoom-toggle') as HTMLButtonElement;
  const heroToggleBtn = document.getElementById('parallax-hero-toggle') as HTMLButtonElement;
  const heroSel = document.getElementById('parallax-hero-select') as HTMLSelectElement;
  const launchLink = document.getElementById('parallax-launch-stage') as HTMLAnchorElement;
  const scrollSlider = document.getElementById('parallax-scroll-x') as HTMLInputElement;
  const scrollAxisLabel = document.getElementById('parallax-scroll-axis-label');
  const scrollReadout = document.getElementById('parallax-scroll-readout')!;
  const telemetryEl = document.getElementById('parallax-telemetry')!;

  const chkSky = document.getElementById('layer-sky') as HTMLInputElement;
  const chkFar = document.getElementById('layer-far') as HTMLInputElement;
  const chkMidDyn = document.getElementById('layer-mid-dyn') as HTMLInputElement;
  const chkMid = document.getElementById('layer-mid') as HTMLInputElement;
  const chkRoad = document.getElementById('layer-road') as HTMLInputElement;
  const chkFg = document.getElementById('layer-fg') as HTMLInputElement;
  const chkLockDim = document.getElementById('parallax-lock-dim') as HTMLInputElement;
  const chkLaneGuides = document.getElementById('parallax-lane-guides') as HTMLInputElement;
  const midDynPill = chkMidDyn.closest<HTMLElement>('.check-pill');

  // Keep Hero Stride selector labels synced with live FIGHTER_MAP strideCyclePx
  Array.from(heroSel.options).forEach((opt) => {
    const f = FIGHTER_MAP[opt.value as FighterId];
    if (f) {
      const stride = f.strideCyclePx ?? ENTITY_SIZE_PROFILES.standard.strideCyclePx;
      const prettyName = f.id === 'brian' ? 'Ninja Brian' : f.id === 'danny' ? 'Danny' : 'Arin';
      opt.textContent = `${prettyName} (${f.walkSpeedX}px/s · ${stride}px)`;
    }
  });

  // Build stage map dynamically from WORLDS (shared with Tab 1 Hero sandbox launcher)
  const stageById = populateStageSelect(stageSel);

  let currentStage: StageDef = stageById.get(getSelectedSandboxStageId()) ?? WORLDS[0]?.stages[0]!;
  let currentVisuals = resolveStageVisuals(currentStage);
  let scrollX = 0;
  let speedMult = 1;
  let playing = !isReducedMotion();
  let heroStrideActive = false;
  let activeHeroId: FighterId = 'danny';
  let scale2x = true;

  let skyDriftAccum = 0;
  let farDriftAccum = 0;
  let fgCurrentAlpha = currentVisuals.foreground?.alpha ?? PARALLAX_BANDS.FOREGROUND.alpha;
  let trainX = GAME_WIDTH + 60;
  let trainCooldown = 0.6;
  let trainActive = false;
  let elapsedSec = 0;

  let rafId: number | null = null;
  let dirty = true;
  let lastTs = performance.now();

  const artCache = new Map<string, HTMLImageElement>();
  const tintCache = new Map<string, HTMLCanvasElement>();
  const heroSpriteCache = new Map<FighterId, HTMLImageElement>();
  const verticalBikesImg = new Image();
  let verticalBikesLoadedStarted = false;

  const shouldTickContinuous = (): boolean => {
    if (activeTabId !== 'tab-screens' || !isDocumentVisible()) return false;
    if (playing) return true;
    const targetFg = chkLockDim.checked
      ? (currentVisuals.foreground?.lockDimAlpha ?? PARALLAX_BANDS.FOREGROUND.lockDimAlpha)
      : (currentVisuals.foreground?.alpha ?? PARALLAX_BANDS.FOREGROUND.alpha);
    return Math.abs(fgCurrentAlpha - targetFg) > 0.005;
  };

  const scheduleDraw = () => {
    if (activeTabId !== 'tab-screens' || !isDocumentVisible()) {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      return;
    }
    if (rafId === null && (dirty || shouldTickContinuous())) {
      lastTs = performance.now();
      rafId = requestAnimationFrame(render);
    }
  };

  const markDirty = () => {
    dirty = true;
    scheduleDraw();
  };

  const ensureVerticalBikesImg = (): HTMLImageElement => {
    if (!verticalBikesLoadedStarted) {
      verticalBikesLoadedStarted = true;
      verticalBikesImg.addEventListener('load', () => {
        recordRuntimeTextureDims(
          '../assets/sprites/vertical-bikes.png',
          verticalBikesImg.naturalWidth,
          verticalBikesImg.naturalHeight
        );
        markDirty();
      });
      verticalBikesImg.src = '../assets/sprites/vertical-bikes.png';
    }
    return verticalBikesImg;
  };

  const getArtImage = (textureKey: string): HTMLImageElement => {
    let img = artCache.get(textureKey);
    if (!img) {
      const srcPath = `../assets/art/${textureKey}.png`;
      img = new Image();
      img.addEventListener('load', () => {
        recordRuntimeTextureDims(srcPath, img!.naturalWidth, img!.naturalHeight);
        markDirty();
      });
      img.src = srcPath;
      artCache.set(textureKey, img);
    }
    return img;
  };

  const getHeroSprite = (heroId: FighterId): HTMLImageElement => {
    let img = heroSpriteCache.get(heroId);
    if (!img) {
      const srcPath = `../assets/sprites/${FIGHTER_MAP[heroId].textureKey}.png`;
      img = new Image();
      img.addEventListener('load', () => {
        recordRuntimeTextureDims(srcPath, img!.naturalWidth, img!.naturalHeight);
        markDirty();
      });
      img.src = srcPath;
      heroSpriteCache.set(heroId, img);
    }
    return img;
  };

  const getTintedSource = (textureKey: string, img: HTMLImageElement, tint?: number): HTMLImageElement | HTMLCanvasElement => {
    if (tint === undefined || tint === 0xffffff) return img;
    const cacheKey = `${textureKey}:${tint.toString(16)}`;
    const existing = tintCache.get(cacheKey);
    if (existing) return existing;

    const off = document.createElement('canvas');
    off.width = img.naturalWidth;
    off.height = img.naturalHeight;
    const octx = off.getContext('2d')!;
    octx.drawImage(img, 0, 0);
    octx.globalCompositeOperation = 'multiply';
    const r = (tint >> 16) & 0xff;
    const g = (tint >> 8) & 0xff;
    const b = tint & 0xff;
    octx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    octx.fillRect(0, 0, off.width, off.height);
    octx.globalCompositeOperation = 'destination-in';
    octx.drawImage(img, 0, 0);
    tintCache.set(cacheKey, off);
    return off;
  };

  const drawTiledLayer = (
    spec: ParallaxLayerSpec,
    tileOffsetX: number,
    overrideAlpha?: number
  ): void => {
    const img = getArtImage(spec.textureKey);
    if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;

    const src = getTintedSource(spec.textureKey, img, spec.tint);
    const tileW = img.naturalWidth;
    const tileH = img.naturalHeight;
    const alpha = overrideAlpha !== undefined ? overrideAlpha : (spec.alpha ?? 1);
    const wrappedX = ((Math.round(tileOffsetX) % tileW) + tileW) % tileW;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, spec.y, GAME_WIDTH, spec.height);
    ctx.clip();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    for (let x = -wrappedX; x < GAME_WIDTH; x += tileW) {
      ctx.drawImage(src, x, spec.y, tileW, tileH);
    }
    ctx.restore();
  };

  const drawVerticalTiledStrip = (
    textureKey: string,
    dx: number,
    drawW: number,
    scrollOffsetY: number,
    flipX = false
  ): void => {
    const img = getArtImage(textureKey);
    if (!img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return;
    const tileH = img.naturalHeight;
    // Scroll downward (visual upward flight): positive scrollOffsetY moves image down
    const wrappedY = ((Math.round(scrollOffsetY) % tileH) + tileH) % tileH;

    ctx.save();
    ctx.beginPath();
    ctx.rect(dx, 0, drawW, GAME_HEIGHT);
    ctx.clip();
    if (flipX) {
      ctx.translate(dx + drawW, 0);
      ctx.scale(-1, 1);
      for (let y = wrappedY - tileH; y < GAME_HEIGHT; y += tileH) {
        ctx.drawImage(img, 0, y, drawW, tileH);
      }
    } else {
      for (let y = wrappedY - tileH; y < GAME_HEIGHT; y += tileH) {
        ctx.drawImage(img, dx, y, drawW, tileH);
      }
    }
    ctx.restore();
  };

  const maxScrollSpan = () => {
    if (currentStage.mode === 'vertical_race') {
      const cfg = currentStage.verticalRace ?? currentStage.verticalRaceConfig;
      return Math.max(256, cfg?.trackLength ?? currentStage.length);
    }
    if (currentStage.mode === 'roaming_boss' && currentStage.roamingBoss) {
      return Math.max(0, currentStage.roamingBoss.arenaWidth - GAME_WIDTH);
    }
    return Math.max(0, currentStage.length - GAME_WIDTH);
  };

  const syncPlayUi = () => {
    playBtn.setAttribute('aria-pressed', String(playing));
    playBtn.textContent = playing ? 'PLAYING' : 'PAUSED';
  };
  syncPlayUi();

  const syncZoomUi = () => {
    canvas.dataset.scale = scale2x ? '2x' : '1x';
    zoomBtn.setAttribute('aria-pressed', String(scale2x));
    zoomBtn.textContent = scale2x ? 'SCALE: 2x' : 'SCALE: 1x';
  };
  syncZoomUi();

  const syncHeroUi = () => {
    heroToggleBtn.setAttribute('aria-pressed', String(heroStrideActive));
    heroToggleBtn.textContent = heroStrideActive ? 'HERO STRIDE: ON' : 'HERO STRIDE: OFF';
  };
  syncHeroUi();

  const syncStageMetadata = () => {
    currentVisuals = resolveStageVisuals(currentStage);
    const isVertical = currentStage.mode === 'vertical_race';
    const isRoaming = currentStage.mode === 'roaming_boss';
    const maxSpan = maxScrollSpan();
    scrollX = Math.min(scrollX, maxSpan);
    scrollSlider.max = String(maxSpan);
    scrollSlider.value = String(Math.round(scrollX));
    scrollReadout.textContent = `${Math.round(scrollX)} / ${maxSpan}px`;
    if (scrollAxisLabel) {
      scrollAxisLabel.textContent = isVertical ? 'SCROLL Y' : isRoaming ? 'ARENA X' : 'SCROLL X';
    }

    if (modeBadgeEl) {
      if (currentStage.modeBadge) {
        modeBadgeEl.textContent = currentStage.modeBadge;
        modeBadgeEl.hidden = false;
      } else {
        modeBadgeEl.hidden = true;
      }
    }

    fgCurrentAlpha = chkLockDim.checked
      ? (currentVisuals.foreground?.lockDimAlpha ?? PARALLAX_BANDS.FOREGROUND.lockDimAlpha)
      : (currentVisuals.foreground?.alpha ?? PARALLAX_BANDS.FOREGROUND.alpha);

    const hasMidDyn = !isVertical && !isRoaming && Boolean(currentVisuals.midDynamicKey);
    if (midDynPill) {
      midDynPill.classList.toggle('is-unavailable', !hasMidDyn);
      midDynPill.title = hasMidDyn
        ? `Dynamic L1.5 layer: ${currentVisuals.midDynamicKey}`
        : 'This stage has no L1.5 dynamic layer (select W2-2 U8 Express Tunnel to preview the yellow U8 Train)';
    }

    if (isVertical) {
      const cfg = currentStage.verticalRace ?? currentStage.verticalRaceConfig;
      const roadKey = cfg?.roadTextureKey ?? cfg?.roadKey ?? currentStage.roadKey;
      const wallKey = cfg?.sideWallTextureKey ?? cfg?.wallKey ?? currentStage.midBgKey;
      const skyKey = cfg?.farBackdropKey ?? cfg?.skyKey ?? currentStage.skylineKey;
      getArtImage(skyKey);
      getArtImage(roadKey);
      getArtImage(wallKey);
      ensureVerticalBikesImg();

      const lanes = cfg?.laneXs ?? [96, 168, 240, 312, 384];
      const rMin = cfg?.roadMinX ?? 80;
      const rMax = cfg?.roadMaxX ?? 400;
      const pMinY = cfg?.playerMinY ?? currentStage.walkMinY;
      const pMaxY = cfg?.playerMaxY ?? currentStage.walkMaxY;
      telemetryEl.textContent =
        `${currentStage.stageNumber} [VERTICAL SHMUP] (${maxSpan}px · ${lanes.length} vertical lanes [${lanes.join(',')}])` +
        ` · roadX: ${rMin}..${rMax} · L0: ${skyKey} (0.18x Y) · L2 Walls: ${wallKey} (0.55x Y mirrored)` +
        ` · L3 Bridge: ${roadKey} (1.0x Y) · steerY: ${pMinY}..${pMaxY}`;
    } else if (isRoaming && currentStage.roamingBoss) {
      const cfg = currentStage.roamingBoss;
      getArtImage(cfg.floorTextureKey);
      telemetryEl.textContent =
        `${currentStage.stageNumber} [ROAMING BOSS 2D] (${cfg.arenaWidth}×${cfg.arenaHeight})` +
        ` · walk: x=${cfg.walkBounds.minX}..${cfg.walkBounds.maxX}, y=${cfg.walkBounds.minY}..${cfg.walkBounds.maxY}` +
        ` · ${cfg.zones.length} zones · ${cfg.cover.length} cover props · boss=${cfg.bossType}`;
    } else {
      // Eager-warm the selected stage's layer textures
      getArtImage(currentVisuals.sky.textureKey);
      getArtImage(currentVisuals.farLandmark.textureKey);
      getArtImage(currentVisuals.midground.textureKey);
      getArtImage(currentVisuals.road.textureKey);
      if (currentVisuals.foreground) getArtImage(currentVisuals.foreground.textureKey);
      if (currentVisuals.midDynamicKey) getArtImage(currentVisuals.midDynamicKey);

      const modePart = currentStage.modeBadge ? ` [${currentStage.modeBadge}]` : '';
      const lanesPart = currentStage.horizontalRace
        ? ` · ${currentStage.horizontalRace.laneYs.length} race lanes`
        : '';
      const fgPart = currentVisuals.foreground
        ? `L4: ${currentVisuals.foreground.textureKey} (${currentVisuals.foreground.scrollFactorX}x, α=${currentVisuals.foreground.alpha ?? 0.46} / lock=${currentVisuals.foreground.lockDimAlpha ?? 0.14})`
        : 'L4: none';
      const dynPart = currentVisuals.midDynamicKey ? ` · L1.5: ${currentVisuals.midDynamicKey}` : '';
      telemetryEl.textContent =
        `${currentStage.stageNumber}${modePart} (${currentStage.length}px${lanesPart}) · L0: ${currentVisuals.sky.textureKey} (${currentVisuals.sky.scrollFactorX}x)` +
        ` · L1: ${currentVisuals.farLandmark.textureKey} (${currentVisuals.farLandmark.scrollFactorX}x)${dynPart}` +
        ` · L2: ${currentVisuals.midground.textureKey} (${currentVisuals.midground.scrollFactorX}x)` +
        ` · L3: ${currentVisuals.road.textureKey} (1.0x) · ${fgPart} · walkY: ${currentStage.walkMinY}..${currentStage.walkMaxY}`;
    }

    launchLink.dataset.gameLink = `?stage=${currentStage.id}`;
    launchLink.href = buildGameHref(`?stage=${currentStage.id}`, false);

    trainActive = false;
    trainCooldown = 0.45;
    trainX = GAME_WIDTH + 60;
    markDirty();
  };

  const applyStageById = (stageId: string) => {
    const next = stageById.get(stageId);
    if (!next || next.id === currentStage.id) return;
    currentStage = next;
    stageSel.value = next.id;
    scrollX = 0;
    skyDriftAccum = 0;
    farDriftAccum = 0;
    syncStageMetadata();
  };

  stageSel.addEventListener('change', () => {
    applyStageById(stageSel.value);
    setSelectedSandboxStageId(currentStage.id);
  });

  subscribeSandboxStage((stageId) => {
    applyStageById(stageId);
  });

  playBtn.addEventListener('click', () => {
    playing = !playing;
    syncPlayUi();
    markDirty();
  });

  speedSel.addEventListener('change', () => {
    speedMult = Number(speedSel.value) || 1;
    markDirty();
  });

  zoomBtn.addEventListener('click', () => {
    scale2x = !scale2x;
    syncZoomUi();
  });

  heroToggleBtn.addEventListener('click', () => {
    heroStrideActive = !heroStrideActive;
    syncHeroUi();
    if (heroStrideActive) {
      getHeroSprite(activeHeroId);
      if (currentStage.mode === 'vertical_race') ensureVerticalBikesImg();
    }
    markDirty();
  });

  heroSel.addEventListener('change', () => {
    activeHeroId = (heroSel.value as FighterId) || 'danny';
    heroStrideActive = true;
    syncHeroUi();
    getHeroSprite(activeHeroId);
    if (currentStage.mode === 'vertical_race') ensureVerticalBikesImg();
    markDirty();
  });

  scrollSlider.addEventListener('input', () => {
    scrollX = Number(scrollSlider.value) || 0;
    scrollReadout.textContent = `${Math.round(scrollX)} / ${maxScrollSpan()}px`;
    markDirty();
  });

  [chkSky, chkFar, chkMidDyn, chkMid, chkRoad, chkFg, chkLockDim, chkLaneGuides].forEach((el) => {
    el.addEventListener('change', markDirty);
  });

  const renderVerticalRacePreview = () => {
    const cfg = currentStage.verticalRace ?? currentStage.verticalRaceConfig;
    const roadKey = cfg?.roadTextureKey ?? cfg?.roadKey ?? currentStage.roadKey;
    const wallKey = cfg?.sideWallTextureKey ?? cfg?.wallKey ?? currentStage.midBgKey;
    const skyKey = cfg?.farBackdropKey ?? cfg?.skyKey ?? currentStage.skylineKey;
    const roadMinX = cfg?.roadMinX ?? 80;
    const roadMaxX = cfg?.roadMaxX ?? 400;
    const roadW = roadMaxX - roadMinX;
    const laneXs = cfg?.laneXs ?? [96, 168, 240, 312, 384];
    const pMinY = cfg?.playerMinY ?? currentStage.walkMinY;
    const pMaxY = cfg?.playerMaxY ?? currentStage.walkMaxY;

    // L0 Sky backdrop scrolling vertically at 0.18x
    if (chkSky.checked) {
      drawVerticalTiledStrip(skyKey, 0, GAME_WIDTH, scrollX * 0.18);
      ctx.fillStyle = 'rgba(11, 10, 28, 0.36)';
      ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    }

    // L3 Orthographic vertical Gothic stone skyway (320x256 centered at roadMinX..roadMaxX)
    if (chkRoad.checked) {
      drawVerticalTiledStrip(roadKey, roadMinX, roadW, scrollX);
    }

    // L2 Mirrored side spire buttress walls (96x256 RGBA scrolling at 0.55x)
    if (chkMid.checked) {
      drawVerticalTiledStrip(wallKey, 0, 96, scrollX * 0.55, false);
      drawVerticalTiledStrip(wallKey, GAME_WIDTH - 96, 96, scrollX * 0.55, true);
    }

    // Optional Vertical Lane Guides & HUD Safe-Zone Ruler
    if (chkLaneGuides.checked) {
      ctx.save();
      // HUD safe-zone band (0..56px)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.52)';
      ctx.fillRect(0, 0, GAME_WIDTH, HUD_HEIGHT);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.85)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(0, HUD_HEIGHT - 0.5);
      ctx.lineTo(GAME_WIDTH, HUD_HEIGHT - 0.5);
      ctx.stroke();

      // Steering envelope (roadMinX..roadMaxX, playerMinY..playerMaxY)
      ctx.fillStyle = 'rgba(72, 201, 214, 0.08)';
      ctx.fillRect(roadMinX, pMinY, roadW, pMaxY - pMinY);
      ctx.strokeStyle = '#48c9d6';
      ctx.strokeRect(roadMinX + 0.5, pMinY + 0.5, roadW - 1, pMaxY - pMinY - 1);

      // 5 Vertical Lane Centerlines
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.7)';
      ctx.font = 'bold 8px monospace';
      laneXs.forEach((lx, idx) => {
        ctx.beginPath();
        ctx.moveTo(lx + 0.5, HUD_HEIGHT);
        ctx.lineTo(lx + 0.5, GAME_HEIGHT);
        ctx.stroke();
        ctx.fillStyle = '#e9d5ff';
        ctx.textAlign = 'center';
        ctx.fillText(`L${idx + 1} (${lx})`, lx, HUD_HEIGHT + 12);
      });
      ctx.textAlign = 'left';
      ctx.setLineDash([]);

      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#d8b4fe';
      ctx.fillText(`HUD SAFE ZONE (y=0..${HUD_HEIGHT})`, 8, 16);
      ctx.fillStyle = '#48c9d6';
      ctx.fillText(`roadMinX=${roadMinX}  roadMaxX=${roadMaxX}`, 8, GAME_HEIGHT - 8);
      ctx.fillStyle = '#f5b942';
      ctx.fillText(`steerY=${pMinY}..${pMaxY}`, GAME_WIDTH - 118, GAME_HEIGHT - 8);
      ctx.restore();
    }

    // Optional Hero Top-Down Sky-Bike Preview
    if (heroStrideActive) {
      const vb = ensureVerticalBikesImg();
      const row = activeHeroId === 'brian' ? 1 : activeHeroId === 'arin' ? 2 : 0;
      const bankCycle = Math.floor(elapsedSec * 2.2) % 4;
      const col = bankCycle === 1 ? 1 : bankCycle === 2 ? 2 : bankCycle === 3 ? 3 : 0;
      const frameIdx = row * 4 + col;
      const sx = Math.round(GAME_WIDTH / 2 + (col === 1 ? -14 : col === 2 ? 14 : 0));
      const sy = 264;
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 20, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      drawSheetFrameSafe(ctx, vb, 4, 64, 64, frameIdx, sx - 32, sy - 32, 64, 64);
      const colLabel = col === 1 ? 'BANK L' : col === 2 ? 'BANK R' : col === 3 ? 'TURBO' : 'STRAIGHT';
      const label = `${FIGHTER_MAP[activeHeroId].shortName} SKIFF · ${colLabel} (minY=6px lock)`;
      ctx.font = 'bold 9px monospace';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(11, 12, 18, 0.8)';
      ctx.fillRect(GAME_WIDTH - tw - 16, 8, tw + 10, 16);
      ctx.strokeStyle = '#48c9d6';
      ctx.strokeRect(GAME_WIDTH - tw - 15.5, 8.5, tw + 9, 15);
      ctx.fillStyle = '#f4f1e6';
      ctx.fillText(label, GAME_WIDTH - tw - 11, 19);
      ctx.restore();
    }
  };

  const renderRoamingBossMinimap = () => {
    const cfg = currentStage.roamingBoss;
    if (!cfg) return;
    const pad = 24;
    const availW = GAME_WIDTH - pad * 2;
    const availH = GAME_HEIGHT - pad * 2;
    const sc = Math.min(availW / Math.max(1, cfg.arenaWidth), availH / Math.max(1, cfg.arenaHeight));
    const mapW = Math.round(cfg.arenaWidth * sc);
    const mapH = Math.round(cfg.arenaHeight * sc);
    const ox = Math.round((GAME_WIDTH - mapW) / 2);
    const oy = Math.round((GAME_HEIGHT - mapH) / 2);

    ctx.save();
    ctx.fillStyle = '#0f1426';
    ctx.fillRect(ox, oy, mapW, mapH);
    ctx.strokeStyle = '#48c9d6';
    ctx.strokeRect(ox + 0.5, oy + 0.5, mapW - 1, mapH - 1);

    // Walkable bounds
    const wb = cfg.walkBounds;
    ctx.fillStyle = 'rgba(72, 201, 214, 0.12)';
    ctx.fillRect(
      ox + wb.minX * sc,
      oy + wb.minY * sc,
      (wb.maxX - wb.minX) * sc,
      (wb.maxY - wb.minY) * sc
    );

    // Arena zones
    ctx.font = 'bold 8px monospace';
    for (const z of cfg.zones) {
      const zx = ox + z.minX * sc;
      const zy = oy + z.minY * sc;
      const zw = (z.maxX - z.minX) * sc;
      const zh = (z.maxY - z.minY) * sc;
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
      ctx.strokeRect(zx + 0.5, zy + 0.5, zw - 1, zh - 1);
      ctx.fillStyle = '#e9d5ff';
      ctx.fillText(z.label, zx + 4, zy + 11);
    }

    // Cover props
    for (const c of cfg.cover) {
      ctx.fillStyle = '#f5b942';
      ctx.fillRect(ox + c.x * sc - 3, oy + c.groundY * sc - 3, 6, 6);
    }

    // Boss spawn marker
    const bx = ox + cfg.bossSpawnX * sc;
    const by = oy + cfg.bossSpawnY * sc;
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(bx, by, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fecaca';
    ctx.fillText(`BOSS (${cfg.bossType.toUpperCase()})`, bx + 8, by + 3);

    // 480x360 live camera viewport frame
    const camX = ox + Math.min(scrollX, Math.max(0, cfg.arenaWidth - GAME_WIDTH)) * sc;
    const camY = oy + Math.max(0, (cfg.arenaHeight - GAME_HEIGHT) / 2) * sc;
    ctx.strokeStyle = '#3be07e';
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(camX + 0.5, camY + 0.5, GAME_WIDTH * sc, GAME_HEIGHT * sc);
    ctx.setLineDash([]);
    ctx.restore();
  };

  const render = (now: number) => {
    rafId = null;
    if (activeTabId !== 'tab-screens' || !isDocumentVisible()) return;

    const dtMs = Math.min(64, Math.max(0, now - lastTs));
    const dtSec = dtMs / 1000;
    lastTs = now;

    const heroDef = FIGHTER_MAP[activeHeroId];
    const isVertical = currentStage.mode === 'vertical_race';
    const isRoaming = currentStage.mode === 'roaming_boss';
    const maxSpan = maxScrollSpan();

    if (playing) {
      elapsedSec += dtSec;
      const baseScrollSpeed = isVertical
        ? 300
        : heroStrideActive
          ? heroDef.walkSpeedX
          : currentStage.mode === 'horizontal_race'
            ? 280
            : 120;
      scrollX += baseScrollSpeed * speedMult * dtSec;
      if (maxSpan > 0 && scrollX > maxSpan) {
        scrollX = scrollX % maxSpan;
      }
      scrollSlider.value = String(Math.round(scrollX));
      scrollReadout.textContent = `${Math.round(scrollX)} / ${maxSpan}px`;

      const skyDrift = currentVisuals.sky.driftSpeedX ?? 0;
      if (skyDrift !== 0) skyDriftAccum += skyDrift * speedMult * dtSec;
      const farDrift = currentVisuals.farLandmark.driftSpeedX ?? 0;
      if (farDrift !== 0) farDriftAccum += farDrift * speedMult * dtSec;

      if (!isVertical && !isRoaming && currentVisuals.midDynamicKey) {
        if (!trainActive) {
          trainCooldown -= dtSec * speedMult;
          if (trainCooldown <= 0) {
            trainActive = true;
            trainX = GAME_WIDTH + 60;
          }
        } else {
          trainX -= 380 * speedMult * dtSec;
          if (trainX < -820) {
            trainActive = false;
            trainCooldown = 1.8;
          }
        }
      }
    }

    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#07080f';
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    if (isVertical) {
      renderVerticalRacePreview();
      dirty = false;
      if (shouldTickContinuous()) rafId = requestAnimationFrame(render);
      return;
    }

    if (isRoaming && currentStage.roamingBoss) {
      renderRoamingBossMinimap();
      dirty = false;
      if (shouldTickContinuous()) rafId = requestAnimationFrame(render);
      return;
    }

    // Smoothly ease L4 Foreground alpha between base alpha and Lock Dim alpha (0.14)
    const fgBaseAlpha = currentVisuals.foreground?.alpha ?? PARALLAX_BANDS.FOREGROUND.alpha;
    const fgLockAlpha = currentVisuals.foreground?.lockDimAlpha ?? PARALLAX_BANDS.FOREGROUND.lockDimAlpha;
    const targetFgAlpha = chkLockDim.checked ? fgLockAlpha : fgBaseAlpha;
    if (dtSec > 0 && !isReducedMotion()) {
      const ease = 1 - Math.exp(-10 * dtSec);
      fgCurrentAlpha += (targetFgAlpha - fgCurrentAlpha) * ease;
      if (Math.abs(fgCurrentAlpha - targetFgAlpha) < 0.002) fgCurrentAlpha = targetFgAlpha;
    } else {
      fgCurrentAlpha = targetFgAlpha;
    }

    // Layer 0: Sky
    if (chkSky.checked) {
      drawTiledLayer(
        currentVisuals.sky,
        scrollX * currentVisuals.sky.scrollFactorX + skyDriftAccum
      );
    }

    // Layer 1: Far Landmark
    if (chkFar.checked) {
      const farSpec = currentVisuals.farLandmark;
      const bobY =
        playing && currentVisuals.ambientPreset === 'berlin_fight_dome' && Math.sin(elapsedSec * 5.2) > 0.35
          ? -1
          : 0;
      drawTiledLayer(
        bobY !== 0 ? { ...farSpec, y: farSpec.y + bobY } : farSpec,
        scrollX * farSpec.scrollFactorX + farDriftAccum
      );
    }

    // Layer 1.5: Dynamic set-piece (BVG U8 Express Train)
    if (chkMidDyn.checked && currentVisuals.midDynamicKey) {
      const trainImg = getArtImage(currentVisuals.midDynamicKey);
      if (trainImg.complete && trainImg.naturalWidth > 0) {
        const band = PARALLAX_BANDS.MID_DYNAMIC;
        const drawTrainX = playing
          ? Math.round(trainX)
          : Math.round(GAME_WIDTH - (((scrollX * 1.15) % (GAME_WIDTH + trainImg.naturalWidth + 140)) - 40));
        if (playing ? trainActive : true) {
          ctx.save();
          // Soft warm amber headlight cone ahead of the U8 train
          const beamAlpha = playing ? 0.24 + 0.06 * Math.sin(elapsedSec * 22) : 0.26;
          const beamGrad = ctx.createLinearGradient(drawTrainX - 150, 0, drawTrainX + 10, 0);
          beamGrad.addColorStop(0, 'rgba(255, 240, 168, 0)');
          beamGrad.addColorStop(1, `rgba(255, 240, 168, ${beamAlpha})`);
          ctx.fillStyle = beamGrad;
          ctx.fillRect(drawTrainX - 150, band.y + 25, 160, 74);
          ctx.drawImage(trainImg, drawTrainX, band.y, trainImg.naturalWidth, Math.min(band.height, trainImg.naturalHeight));
          ctx.restore();
        }
      }
    }

    // Layer 2: Midground Architecture
    if (chkMid.checked) {
      drawTiledLayer(currentVisuals.midground, scrollX * currentVisuals.midground.scrollFactorX);
    }

    // Layer 3: Cohesive AI Road
    if (chkRoad.checked) {
      drawTiledLayer(currentVisuals.road, scrollX * currentVisuals.road.scrollFactorX);
      const curbAlpha = currentVisuals.curbShadowAlpha ?? 0.3;
      if (curbAlpha > 0) {
        ctx.fillStyle = `rgba(5, 6, 14, ${curbAlpha})`;
        ctx.fillRect(0, 208, GAME_WIDTH, 6);
        ctx.fillStyle = `rgba(5, 6, 14, ${curbAlpha * 0.45})`;
        ctx.fillRect(0, 214, GAME_WIDTH, 5);
      }
    }

    // Optional Walkable Lane Guides & HUD Safe-Zone Ruler (plus 5 Race Lanes on W2-R)
    if (chkLaneGuides.checked) {
      const minY = currentStage.walkMinY;
      const maxY = currentStage.walkMaxY;

      ctx.save();
      // HUD safe-zone band (0..56px)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.48)';
      ctx.fillRect(0, 0, GAME_WIDTH, HUD_HEIGHT);
      ctx.strokeStyle = 'rgba(168, 85, 247, 0.85)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(0, HUD_HEIGHT - 0.5);
      ctx.lineTo(GAME_WIDTH, HUD_HEIGHT - 0.5);
      ctx.stroke();

      // Playable walkable belt highlight
      ctx.fillStyle = 'rgba(72, 201, 214, 0.1)';
      ctx.fillRect(0, minY, GAME_WIDTH, maxY - minY);

      // walkMinY ruler
      ctx.strokeStyle = '#48c9d6';
      ctx.beginPath();
      ctx.moveTo(0, minY + 0.5);
      ctx.lineTo(GAME_WIDTH, minY + 0.5);
      ctx.stroke();

      // walkMaxY ruler
      ctx.strokeStyle = '#f5b942';
      ctx.beginPath();
      ctx.moveTo(0, maxY + 0.5);
      ctx.lineTo(GAME_WIDTH, maxY + 0.5);
      ctx.stroke();

      // Race highway lane centerlines (W2-R: 5 lanes)
      if (currentStage.horizontalRace?.laneYs.length) {
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.62)';
        ctx.font = 'bold 8px monospace';
        currentStage.horizontalRace.laneYs.forEach((ly, idx) => {
          ctx.beginPath();
          ctx.moveTo(0, ly + 0.5);
          ctx.lineTo(GAME_WIDTH, ly + 0.5);
          ctx.stroke();
          ctx.fillStyle = '#e9d5ff';
          ctx.fillText(`LANE ${idx + 1} (${ly}px)`, GAME_WIDTH - 86, ly - 3);
        });
      }

      ctx.setLineDash([]);

      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = '#d8b4fe';
      ctx.fillText(`HUD SAFE ZONE (y=0..${HUD_HEIGHT})`, 8, 16);
      ctx.fillStyle = '#48c9d6';
      ctx.fillText(`walkMinY = ${minY}px`, 8, minY - 4);
      ctx.fillStyle = '#f5b942';
      ctx.fillText(`walkMaxY = ${maxY}px`, 8, maxY + 11);
      ctx.restore();
    }

    // Hero-on-Road Stride Tester (walks at exact walkSpeedX / strideCyclePx between L3 Road & L4 FG!)
    if (heroStrideActive) {
      const heroImg = getHeroSprite(activeHeroId);
      const stridePx = heroDef.strideCyclePx ?? ENTITY_SIZE_PROFILES.standard.strideCyclePx;
      const isV2Hero =
        heroImg.complete && heroImg.naturalHeight >= HERO_HD_SHEET.frameHeight * HERO_HD_SHEET.rows;
      const walkFrames: readonly number[] = isV2Hero ? HERO_V2_FRAMES.walk : HERO_FRAMES.walk;
      const walkIdx = (((Math.floor((scrollX / Math.max(1, stridePx)) * walkFrames.length) % walkFrames.length) + walkFrames.length) % walkFrames.length);
      const frameIdx = walkFrames[walkIdx];
      const heroCx = 176;
      const heroGroundY = Math.round((currentStage.walkMinY + currentStage.walkMaxY) / 2);
      const stdProf = ENTITY_SIZE_PROFILES.standard;

      // Multi-ring feathered shadow
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.beginPath();
      ctx.ellipse(heroCx, heroGroundY + 2, stdProf.shadowWidth * 0.62, stdProf.shadowHeight * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
      ctx.beginPath();
      ctx.ellipse(heroCx, heroGroundY + 2, stdProf.shadowWidth * 0.44, stdProf.shadowHeight * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const dx = Math.round(heroCx - HERO_SHEET.frameWidth / 2);
      const dy = Math.round(heroGroundY - HERO_SHEET.footAnchorY);
      drawSheetFrameSafe(
        ctx,
        heroImg,
        HERO_SHEET.cols,
        HERO_SHEET.frameWidth,
        HERO_SHEET.frameHeight,
        frameIdx,
        dx,
        dy,
        HERO_SHEET.frameWidth,
        HERO_SHEET.frameHeight
      );

      // Subtle stride telemetry pill at top-right of canvas
      ctx.save();
      const isV3Hero = heroImg.naturalHeight >= HERO_V3_SHEET.frameHeight * HERO_V3_SHEET.rows;
      const hdTag = isV3Hero ? ' V3' : isV2Hero ? ' HD' : '';
      const label = `${heroDef.shortName}${hdTag} · ${heroDef.walkSpeedX}px/s · stride ${stridePx}px · W${walkIdx + 1}/${walkFrames.length}`;
      ctx.font = 'bold 9px monospace';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = 'rgba(11, 12, 18, 0.78)';
      ctx.fillRect(GAME_WIDTH - tw - 16, 8, tw + 10, 16);
      ctx.strokeStyle = '#48c9d6';
      ctx.strokeRect(GAME_WIDTH - tw - 15.5, 8.5, tw + 9, 15);
      ctx.fillStyle = '#f4f1e6';
      ctx.fillText(label, GAME_WIDTH - tw - 11, 19);
      ctx.restore();
    }

    // Layer 4: Foreground Parallax Silhouettes (passes in front of road & hero, auto-dims on lock!)
    if (chkFg.checked && currentVisuals.foreground) {
      drawTiledLayer(
        currentVisuals.foreground,
        scrollX * currentVisuals.foreground.scrollFactorX,
        fgCurrentAlpha
      );
    }

    dirty = false;
    if (shouldTickContinuous()) {
      rafId = requestAnimationFrame(render);
    }
  };

  syncStageMetadata();
  subscribeTabChange(() => scheduleDraw());
  subscribeVisibility(() => scheduleDraw());
  subscribeReducedMotion((reduced) => {
    if (reduced && playing) {
      playing = false;
      syncPlayUi();
    }
    markDirty();
  });
}

// ---------------------------------------------------------------------------
// Tab 2B: Art & Screens Gallery (Eager-Loaded, Categorized, Upgraded Lightbox)
// ---------------------------------------------------------------------------

type LightboxScale = 'fit' | '1x' | '2x';

function initArtTab(): void {
  const sectionsWrap = document.getElementById('art-sections')!;
  const filterWrap = document.getElementById('art-filters')!;
  const summaryEl = document.getElementById('art-summary-readout')!;
  const dlg = document.getElementById('art-lightbox') as HTMLDialogElement;
  const dlgTitle = document.getElementById('lightbox-title')!;
  const dlgMeta = document.getElementById('lightbox-meta')!;
  const dlgImg = document.getElementById('lightbox-img') as HTMLImageElement;
  const lbPrevBtn = document.getElementById('lightbox-prev') as HTMLButtonElement;
  const lbNextBtn = document.getElementById('lightbox-next') as HTMLButtonElement;
  const lbScaleBtns = Array.from(dlg.querySelectorAll<HTMLButtonElement>('.lightbox-scale-btn'));

  let loadedCount = 0;
  let pendingCount = 0;
  const totalCount = ART_CATALOG.length;
  let activeArtFilter = 'all';
  let currentLightboxScale: LightboxScale = 'fit';
  let currentLightboxIdx = 0;

  const updateSummary = () => {
    const extra = pendingCount > 0 ? ` · ${pendingCount} awaiting art generation` : ' · 100% loaded';
    summaryEl.textContent = `Eager-loaded thumbnails: ${loadedCount}/${totalCount} ready${extra} · Checkered backdrop verifies alpha cutouts`;
  };

  const getVisibleArtItems = (): ArtItem[] =>
    activeArtFilter === 'all' ? ART_CATALOG : ART_CATALOG.filter((i) => i.group === activeArtFilter);

  const applyLightboxScale = (scale: LightboxScale) => {
    currentLightboxScale = scale;
    dlgImg.dataset.scale = scale;
    for (const btn of lbScaleBtns) {
      btn.setAttribute('aria-pressed', String(btn.dataset.scale === scale));
    }
    if (scale === 'fit') {
      dlgImg.style.width = '';
      dlgImg.style.height = '';
    } else if (dlgImg.naturalWidth > 0 && dlgImg.naturalHeight > 0) {
      const mult = scale === '2x' ? 2 : 1;
      dlgImg.style.width = `${dlgImg.naturalWidth * mult}px`;
      dlgImg.style.height = `${dlgImg.naturalHeight * mult}px`;
    }
  };

  const renderLightboxAt = (index: number) => {
    const visible = getVisibleArtItems();
    if (visible.length === 0) return;
    currentLightboxIdx = ((index % visible.length) + visible.length) % visible.length;
    const item = visible[currentLightboxIdx];
    dlgImg.style.width = '';
    dlgImg.style.height = '';
    dlgTitle.textContent = item.title;
    dlgMeta.textContent = `[${currentLightboxIdx + 1}/${visible.length}] ${item.note} · ${item.path}`;
    dlgImg.src = item.path;
    dlgImg.alt = item.title;
    if (dlgImg.complete && dlgImg.naturalWidth > 0) {
      dlgMeta.textContent = `[${currentLightboxIdx + 1}/${visible.length}] ${item.note} · actual ${dlgImg.naturalWidth}×${dlgImg.naturalHeight} · ${item.path}`;
      applyLightboxScale(currentLightboxScale);
    } else {
      dlgImg.dataset.scale = currentLightboxScale;
      for (const btn of lbScaleBtns) {
        btn.setAttribute('aria-pressed', String(btn.dataset.scale === currentLightboxScale));
      }
    }
  };

  dlgImg.addEventListener('load', () => {
    if (!dlg.open) return;
    const visible = getVisibleArtItems();
    const item = visible[currentLightboxIdx];
    if (item && dlgImg.naturalWidth > 0) {
      dlgMeta.textContent = `[${currentLightboxIdx + 1}/${visible.length}] ${item.note} · actual ${dlgImg.naturalWidth}×${dlgImg.naturalHeight} · ${item.path}`;
    }
    applyLightboxScale(currentLightboxScale);
  });

  lbScaleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const scale = (btn.dataset.scale as LightboxScale) || 'fit';
      applyLightboxScale(scale);
    });
  });

  lbPrevBtn.addEventListener('click', () => renderLightboxAt(currentLightboxIdx - 1));
  lbNextBtn.addEventListener('click', () => renderLightboxAt(currentLightboxIdx + 1));

  dlg.addEventListener('keydown', (e) => {
    if (!dlg.open) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      renderLightboxAt(currentLightboxIdx - 1);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      renderLightboxAt(currentLightboxIdx + 1);
    } else if (e.key === '1') {
      e.preventDefault();
      applyLightboxScale('1x');
    } else if (e.key === '2') {
      e.preventDefault();
      applyLightboxScale('2x');
    } else if (e.key === '0' || e.key.toLowerCase() === 'f') {
      e.preventDefault();
      applyLightboxScale('fit');
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dlg.close();
    }
  });

  // Live 4-frame calm animated portrait showcase bar (3 Heroes + 5 Bosses + Elder Corvid, 384x96)
  type PortraitMoodFrame = PortraitFrame;
  type PortraitGlobalMood = 'talk' | PortraitMoodFrame;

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

  const PORTRAIT_SHOWCASE_DEFS: readonly PortraitShowcaseDef[] = [
    {
      id: 'danny',
      portraitKey: 'portrait-danny',
      name: 'DANNY SEXBANG',
      role: 'hero',
      roleBadge: 'HERO',
      animPath: '../assets/art/portrait-danny-anim.png',
      fallbackPath: '../assets/art/portrait-danny.png',
      moodLabels: ['NEUTRAL', 'HALF-OPEN TALK', 'OPEN TALK', 'BATTLE SHOUT (f3)']
    },
    {
      id: 'brian',
      portraitKey: 'portrait-brian',
      name: 'NINJA BRIAN',
      role: 'hero',
      roleBadge: 'HERO',
      animPath: '../assets/art/portrait-brian-anim.png',
      fallbackPath: '../assets/art/portrait-brian.png',
      moodLabels: ['NEUTRAL', 'HALF-LID BLINK', 'CALM BLINK', 'DEATH GLARE (f3)']
    },
    {
      id: 'arin',
      portraitKey: 'portrait-arin',
      name: 'ARIN HANSON',
      role: 'hero',
      roleBadge: 'HERO',
      animPath: '../assets/art/portrait-arin-anim.png',
      fallbackPath: '../assets/art/portrait-arin.png',
      moodLabels: ['NEUTRAL', 'HALF-OPEN TALK', 'OPEN TALK', 'GRUMP RAGE (f3)']
    },
    {
      id: 'boss-conehead',
      portraitKey: 'portrait-boss_cone',
      name: 'LORD CONEHEAD',
      role: 'boss',
      roleBadge: 'W1 BOSS',
      animPath: '../assets/art/portrait-boss-conehead-anim.png',
      fallbackPath: '../assets/art/portrait-boss_cone.png',
      moodLabels: ['STERN SCOWL', 'HALF-OPEN TALK', 'OPEN TALK', 'CONE LIGHTNING (f3)']
    },
    {
      id: 'boss-sven',
      portraitKey: 'portrait-boss_sven',
      name: 'SVEN GATEKEEPER',
      role: 'boss',
      roleBadge: 'W2-1 BOSS',
      animPath: '../assets/art/portrait-boss-sven-anim.png',
      fallbackPath: '../assets/art/portrait-boss_sven.png',
      moodLabels: ['STOIC FROWN', 'HALF-OPEN TALK', 'OPEN TALK', 'CLUB STROBE (f3)']
    },
    {
      id: 'boss-baki',
      portraitKey: 'portrait-boss_baki',
      name: 'BAKI HANMA',
      role: 'boss',
      roleBadge: 'W2 BOSS',
      animPath: '../assets/art/portrait-boss-baki-anim.png',
      fallbackPath: '../assets/art/portrait-boss_baki.png',
      moodLabels: ['STOIC STARE', 'HALF-OPEN TALK', 'OPEN TALK', 'DEMON-BRAIN (f3)']
    },
    {
      id: 'boss-yujiro',
      portraitKey: 'portrait-boss_yujiro',
      name: 'YUJIRO HANMA',
      role: 'boss',
      roleBadge: 'W2-3 BOSS',
      animPath: '../assets/art/portrait-boss-yujiro-anim.png',
      fallbackPath: '../assets/art/portrait-boss_yujiro.png',
      moodLabels: ['OGRE SMIRK', 'HALF-OPEN TALK', 'OPEN TALK', 'CRIMSON ROAR (f3)']
    },
    {
      id: 'boss-jk',
      portraitKey: 'portrait-jk',
      name: 'J.K. SCOWLING',
      role: 'boss',
      roleBadge: 'FINAL BOSS',
      animPath: '../assets/art/portrait-boss-jk-anim.png',
      fallbackPath: '../assets/art/portrait-jk.png',
      moodLabels: ['PURSED SCOWL', 'HALF-OPEN TALK', 'OPEN TALK', 'ARCANE ROAR (f3)']
    },
    {
      id: 'corvid-elder',
      portraitKey: 'portrait-corvid_elder',
      name: 'ELDER CORVID',
      role: 'npc',
      roleBadge: 'SANCTUARY',
      animPath: '../assets/art/portrait-corvid-elder-anim.png',
      fallbackPath: '../assets/art/portrait-corvid_elder.png',
      moodLabels: ['SERENE BEAK', '2px BEAK HINGE', '5px BEAK HINGE', 'STARLIGHT PROPHECY (f3)']
    }
  ];

  interface PortraitPreviewCard {
    def: PortraitShowcaseDef;
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    animImg: HTMLImageElement;
    fallbackImg: HTMLImageElement;
    labelEl: HTMLElement;
    moodBtns: HTMLButtonElement[];
    pinnedMood: PortraitMoodFrame | null;
  }

  const portraitPreviews: PortraitPreviewCard[] = [];
  const groupEls: Array<{ id: ArtGroupId; el: HTMLElement }> = [];

  // Calm 4-Frame Vowel-Envelope Cadence (v3.0): smooth 0->1->2->1->0 talking (ZERO f3 speech flashing!)
  // Brian uses serene upper-eyelid blink cadence; f3 Battle Shout is strictly isolated behind TEST BATTLE SHOUT (f3).
  const PORTRAIT_TALK_STEP_MS = 180;
  const PORTRAIT_VOWEL_CYCLE: readonly (0 | 1 | 2)[] = [0, 1, 2, 1, 0, 1, 2, 1, 0, 0, 0, 0];
  const BRIAN_BLINK_CYCLE: readonly (0 | 1 | 2)[] = [0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 1, 0];
  let globalPortraitMood: PortraitGlobalMood = 'talk';
  let portraitTick = 0;
  let portraitTimer: number | null = null;

  const resolveCardFrame = (card: PortraitPreviewCard): PortraitMoodFrame => {
    if (card.pinnedMood !== null) return card.pinnedMood;
    if (globalPortraitMood !== 'talk') return globalPortraitMood;
    if (isReducedMotion()) return 0;
    const seq = isBlinkOnlyPortrait(card.def.portraitKey) ? BRIAN_BLINK_CYCLE : PORTRAIT_VOWEL_CYCLE;
    return seq[portraitTick % seq.length];
  };

  const syncPortraitCardButtons = (card: PortraitPreviewCard, activeFrame: PortraitMoodFrame) => {
    for (const btn of card.moodBtns) {
      const m = Number(btn.dataset.mood) as PortraitMoodFrame;
      btn.setAttribute('aria-pressed', String(m === activeFrame));
    }
  };

  const drawPortraitStripsOnce = () => {
    for (const p of portraitPreviews) {
      const { def, ctx, canvas, animImg, fallbackImg, labelEl } = p;
      const frameIdx = resolveCardFrame(p);
      syncPortraitCardButtons(p, frameIdx);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      if (animImg.complete && animImg.naturalWidth > 0) {
        const cols = Math.max(1, Math.round(animImg.naturalWidth / HERO_PORTRAIT_ANIM_SHEET.frameWidth));
        const safeIdx = Math.min(frameIdx, cols - 1);
        const cellW = animImg.naturalWidth / cols;
        const cellH = animImg.naturalHeight;
        ctx.drawImage(animImg, safeIdx * cellW, 0, cellW, cellH, 0, 0, canvas.width, canvas.height);
        labelEl.textContent = `${Math.round(cellW)}×${cellH} (${cols}f) · F${safeIdx}: ${def.moodLabels[safeIdx]}`;
      } else if (fallbackImg.complete && fallbackImg.naturalWidth > 0) {
        ctx.drawImage(fallbackImg, 0, 0, canvas.width, canvas.height);
        labelEl.textContent = `${fallbackImg.naturalWidth}×${fallbackImg.naturalHeight} · Static (strip pending)`;
      }
    }
  };

  const syncPortraitTimer = () => {
    const portraitsVisible = activeArtFilter === 'all' || activeArtFilter === 'portraits';
    const anyFollowingAuto =
      globalPortraitMood === 'talk' && portraitPreviews.some((p) => p.pinnedMood === null);
    const shouldAnimate =
      activeTabId === 'tab-screens' &&
      isDocumentVisible() &&
      portraitsVisible &&
      anyFollowingAuto &&
      !isReducedMotion();

    if (activeTabId === 'tab-screens' && portraitsVisible) {
      drawPortraitStripsOnce();
    }

    if (shouldAnimate && portraitTimer === null) {
      portraitTimer = window.setInterval(() => {
        if (
          activeTabId !== 'tab-screens' ||
          !isDocumentVisible() ||
          isReducedMotion() ||
          globalPortraitMood !== 'talk'
        ) {
          syncPortraitTimer();
          return;
        }
        portraitTick = (portraitTick + 1) % PORTRAIT_VOWEL_CYCLE.length;
        requestAnimationFrame(drawPortraitStripsOnce);
      }, PORTRAIT_TALK_STEP_MS);
    } else if (!shouldAnimate && portraitTimer !== null) {
      window.clearInterval(portraitTimer);
      portraitTimer = null;
    }
  };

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

    if (groupMeta.id === 'portraits') {
      const moodToolbar = document.createElement('div');
      moodToolbar.className = 'portrait-mood-toolbar';
      moodToolbar.innerHTML = `
        <div class="controls-row">
          <span class="ctrl-label" id="portrait-mood-label">LIVE 4-FRAME PORTRAIT SHOWCASE (9 STRIPS · 0-&gt;1-&gt;2-&gt;1-&gt;0 CALM SPEECH)</span>
          <span class="tag tag--v3">OUTROI_MAD = 0.00</span>
        </div>
        <div class="controls-row">
          <div class="chip-row" id="portrait-global-moods" role="group" aria-labelledby="portrait-mood-label">
            <button type="button" class="chip is-active" data-mood="talk" aria-pressed="true">VOWEL TALK (0-&gt;1-&gt;2-&gt;1-&gt;0)</button>
            <button type="button" class="chip" data-mood="0" aria-pressed="false">F0 NEUTRAL</button>
            <button type="button" class="chip" data-mood="1" aria-pressed="false">F1 HALF-OPEN</button>
            <button type="button" class="chip" data-mood="2" aria-pressed="false">F2 OPEN TALK</button>
          </div>
          <button
            type="button"
            class="studio-btn portrait-shout-btn"
            id="portrait-test-shout-btn"
            aria-pressed="false"
            title="Isolated dramatic battle shout / Death Glare / prophecy frame (f3) — never flashed during speech"
          >
            TEST BATTLE SHOUT (f3)
          </button>
        </div>
      `;
      const globalMoodWrap = moodToolbar.querySelector<HTMLElement>('#portrait-global-moods')!;
      const testShoutBtn = moodToolbar.querySelector<HTMLButtonElement>('#portrait-test-shout-btn')!;
      const clearGlobalChips = () => {
        globalMoodWrap.querySelectorAll<HTMLButtonElement>('.chip').forEach((c) => {
          c.classList.remove('is-active');
          c.setAttribute('aria-pressed', 'false');
        });
      };

      globalMoodWrap.addEventListener('click', (e) => {
        const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
        if (!chip) return;
        const raw = chip.dataset.mood ?? 'talk';
        globalPortraitMood = raw === 'talk' ? 'talk' : (Number(raw) as PortraitMoodFrame);
        setChipGroupActive(globalMoodWrap, chip);
        testShoutBtn.setAttribute('aria-pressed', 'false');
        for (const p of portraitPreviews) {
          p.pinnedMood = null;
        }
        syncPortraitTimer();
      });

      testShoutBtn.addEventListener('click', () => {
        const activating = globalPortraitMood !== 3;
        if (activating) {
          globalPortraitMood = 3;
          clearGlobalChips();
          testShoutBtn.setAttribute('aria-pressed', 'true');
        } else {
          globalPortraitMood = 'talk';
          const talkChip = globalMoodWrap.querySelector<HTMLButtonElement>('[data-mood="talk"]');
          if (talkChip) setChipGroupActive(globalMoodWrap, talkChip);
          testShoutBtn.setAttribute('aria-pressed', 'false');
        }
        for (const p of portraitPreviews) {
          p.pinnedMood = null;
        }
        syncPortraitTimer();
      });
      section.appendChild(moodToolbar);

      const animBar = document.createElement('div');
      animBar.className = 'portrait-anim-bar';

      for (const def of PORTRAIT_SHOWCASE_DEFS) {
        const card = document.createElement('div');
        card.className = 'portrait-anim-card';
        card.dataset.role = def.role;

        const canvas = document.createElement('canvas');
        canvas.width = HERO_PORTRAIT_ANIM_SHEET.frameWidth;
        canvas.height = HERO_PORTRAIT_ANIM_SHEET.frameHeight;
        canvas.setAttribute('aria-label', `${def.name} live 4-frame animated portrait preview`);
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;

        const animImg = new Image();
        animImg.addEventListener('load', () => {
          recordRuntimeTextureDims(def.animPath, animImg.naturalWidth, animImg.naturalHeight);
          drawPortraitStripsOnce();
        });
        animImg.src = def.animPath;
        const fallbackImg = new Image();
        fallbackImg.addEventListener('load', drawPortraitStripsOnce);
        fallbackImg.src = def.fallbackPath;

        const roleTagClass = def.role === 'hero' ? 'tag--hero' : def.role === 'boss' ? 'tag--boss' : 'tag--npc';
        const info = document.createElement('div');
        info.className = 'portrait-anim-info';
        const isBrian = isBlinkOnlyPortrait(def.portraitKey);
        info.innerHTML = `
          <div class="portrait-anim-head">
            <h3>${def.name}</h3>
            <span class="tag ${roleTagClass}">${def.roleBadge}</span>
          </div>
          <p class="portrait-frame-label">96×96 (4f) · Calm Animated Portrait</p>
          <div class="portrait-card-moods" role="group" aria-label="${def.name} 4-frame mood preview">
            <button type="button" class="portrait-mood-btn" data-mood="0" aria-pressed="true" aria-label="F0 NEUTRAL — ${def.name}">F0</button>
            <button type="button" class="portrait-mood-btn" data-mood="1" aria-pressed="false" aria-label="F1 ${isBrian ? 'HALF BLINK' : 'HALF TALK'} — ${def.name}">${isBrian ? 'F1 LID' : 'F1 HALF'}</button>
            <button type="button" class="portrait-mood-btn" data-mood="2" aria-pressed="false" aria-label="F2 ${isBrian ? 'CALM BLINK' : 'OPEN TALK'} — ${def.name}">${isBrian ? 'F2 BLINK' : 'F2 OPEN'}</button>
            <button type="button" class="portrait-mood-btn portrait-shout-btn" data-mood="3" aria-pressed="false" aria-label="F3 BATTLE SHOUT — ${def.name}">SHOUT f3</button>
          </div>
        `;
        card.appendChild(canvas);
        card.appendChild(info);
        animBar.appendChild(card);

        const moodBtns = Array.from(info.querySelectorAll<HTMLButtonElement>('.portrait-mood-btn'));
        const previewEntry: PortraitPreviewCard = {
          def,
          canvas,
          ctx,
          animImg,
          fallbackImg,
          labelEl: info.querySelector<HTMLElement>('.portrait-frame-label')!,
          moodBtns,
          pinnedMood: null
        };

        for (const btn of moodBtns) {
          btn.addEventListener('click', () => {
            const mood = Number(btn.dataset.mood) as PortraitMoodFrame;
            // Clicking the already-pinned mood returns this card to global mode; otherwise pin chosen mood
            previewEntry.pinnedMood = previewEntry.pinnedMood === mood ? null : mood;
            syncPortraitTimer();
          });
        }

        portraitPreviews.push(previewEntry);
      }
      section.appendChild(animBar);

      // Compact Calm Vowel-Envelope PortraitTalkController & BanterOverlay (192x50) Inspector
      interface BanterInspectorSample {
        label: string;
        trigger: string;
        speaker: string;
        portraitKey: string;
        portraitId: string;
        accentHex: string;
        text: string;
        priority?: boolean;
      }

      const PORTRAIT_KEY_TO_SHOWCASE_ID: Readonly<Record<string, string>> = {
        'portrait-danny': 'danny',
        'portrait-brian': 'brian',
        'portrait-arin': 'arin',
        'portrait-boss_cone': 'boss-conehead',
        'portrait-boss_sven': 'boss-sven',
        'portrait-boss_baki': 'boss-baki',
        'portrait-boss_yujiro': 'boss-yujiro',
        'portrait-jk': 'boss-jk',
        'portrait-corvid_elder': 'corvid-elder'
      };

      const PORTRAIT_SAMPLES: readonly BanterInspectorSample[] = [
        { label: 'Danny Sexbang', trigger: 'portrait', speaker: 'DANNY', portraitKey: 'portrait-danny', portraitId: 'danny', accentHex: '#3fa9f5', text: 'STRAIGHT UP THE SPIRE! BLAST THOSE GARGOYLES!' },
        { label: 'Ninja Brian (Silent Blink)', trigger: 'portrait', speaker: 'BRIAN', portraitKey: 'portrait-brian', portraitId: 'brian', accentHex: '#e63946', text: '... (DODGES EVERY LASER WITHOUT BLINKING.)' },
        { label: 'Arin Hanson', trigger: 'portrait', speaker: 'ARIN', portraitKey: 'portrait-arin', portraitId: 'arin', accentHex: '#f59e0b', text: 'WHO IS THE VIDEO GAME BOY?! I AM!' },
        { label: 'Lord Conehead', trigger: 'portrait', speaker: 'LORD CONEHEAD', portraitKey: 'portrait-boss_cone', portraitId: 'boss-conehead', accentHex: '#f97316', text: 'NAE ROCKSTAR PASSES THIS PIER! DUKE STREET!' },
        { label: 'Sven Gatekeeper', trigger: 'portrait', speaker: 'SVEN', portraitKey: 'portrait-boss_sven', portraitId: 'boss-sven', accentHex: '#38bdf8', text: 'HEUTE LEIDER NICHT. NO CAPES ON THE FLOOR.' },
        { label: 'Baki Hanma', trigger: 'portrait', speaker: 'BAKI HANMA', portraitKey: 'portrait-boss_baki', portraitId: 'boss-baki', accentHex: '#ef4444', text: 'SHOW ME IF YOU CAN EVEN TOUCH MY SHADOW!' },
        { label: 'Yujiro Hanma', trigger: 'portrait', speaker: 'YUJIRO HANMA', portraitKey: 'portrait-boss_yujiro', portraitId: 'boss-yujiro', accentHex: '#dc2626', text: 'KUKUKU... MY DEMON BACK WAS STILL ASLEEP!' },
        { label: 'J.K. Scowling', trigger: 'portrait', speaker: 'J.K. SCOWLING', portraitKey: 'portrait-jk', portraitId: 'boss-jk', accentHex: '#c084fc', text: 'NOW MEET MY FINAL DRAFT! RETCON METEORS!' },
        { label: 'Elder Corvid', trigger: 'portrait', speaker: 'ELDER CORVID', portraitKey: 'portrait-corvid_elder', portraitId: 'corvid-elder', accentHex: '#a855f7', text: 'WE NEVER FORGET A LOYAL FRIEND OR GIFT!' }
      ];

      const banterToSample = (b: BanterEntry): BanterInspectorSample => ({
        label: `${b.trigger} · ${b.id}`,
        trigger: b.trigger,
        speaker: b.speaker,
        portraitKey: b.portraitKey,
        portraitId: PORTRAIT_KEY_TO_SHOWCASE_ID[b.portraitKey] ?? 'danny',
        accentHex: `#${b.accentColor.toString(16).padStart(6, '0')}`,
        text: b.text,
        priority: b.priority
      });

      const triggers: readonly ('all' | 'portraits9' | BanterTrigger)[] = [
        'all',
        'portraits9',
        'stage_start',
        'wave_clear',
        'hero_swap',
        'assist_call',
        'weapon_pickup',
        'boss_phase',
        'high_combo'
      ];

      const inspector = document.createElement('div');
      inspector.className = 'banter-inspector-card';
      inspector.innerHTML = `
        <div class="banter-inspector-head">
          <div>
            <h3 style="margin:0;font-size:0.8rem;color:#f5b942;">
              BANTER OVERLAY (192×50) &amp; CALM VOWEL-ENVELOPE TALK SIMULATOR
            </h3>
            <p class="studio-subtitle">
              Live PortraitTalkController (0-&gt;1-&gt;2-&gt;1-&gt;0 smooth speech, Brian-only calm blinks, 0 f3 speech flashing) across all 52 banter lines &amp; 9 portraits
            </p>
          </div>
          <div class="controls-row">
            <label class="ctrl-label" for="banter-filter-select">
              POOL
              <select id="banter-filter-select"></select>
            </label>
            <button type="button" class="studio-btn" id="banter-prev-btn">PREV</button>
            <button type="button" class="studio-btn" id="banter-next-btn">NEXT</button>
            <button type="button" class="studio-btn studio-btn--primary" id="banter-replay-btn">REPLAY TALK</button>
            <button type="button" class="studio-btn portrait-shout-btn" id="banter-shout-btn" aria-pressed="false">TEST SHOUT (f3)</button>
          </div>
        </div>
        <div class="banter-inspector-body">
          <div class="banter-canvas-wrap">
            <canvas id="banter-overlay-canvas" width="192" height="50" aria-label="192 by 50 BanterOverlay live preview"></canvas>
          </div>
          <div class="banter-meta-col">
            <div class="controls-row">
              <span class="tag tag--v3" id="banter-roi-badge">OUTROI_MAD = 0.00</span>
              <span class="tag tag--steps" id="banter-cadence-badge">VOWEL 0-&gt;1-&gt;2-&gt;1-&gt;0 · F0</span>
              <span class="tag tag--new" id="banter-len-badge">0/46 CHARS</span>
              <span class="tag tag--v21" id="banter-ascii-badge">ASCII 32..126 OK</span>
              <span class="tag tag--bars" id="banter-idx-badge">1 / ${IN_STAGE_BANTER.length}</span>
            </div>
            <p class="banter-line-readout" id="banter-line-readout"></p>
          </div>
        </div>
      `;

      const poolSel = inspector.querySelector<HTMLSelectElement>('#banter-filter-select')!;
      for (const trig of triggers) {
        const opt = document.createElement('option');
        opt.value = trig;
        if (trig === 'all') opt.textContent = `All Banter (${IN_STAGE_BANTER.length})`;
        else if (trig === 'portraits9') opt.textContent = 'All 9 Stabilized 4f Portraits';
        else {
          const cnt = IN_STAGE_BANTER.filter((b) => b.trigger === trig).length;
          opt.textContent = `${trig} (${cnt})`;
        }
        poolSel.appendChild(opt);
      }

      const bCanvas = inspector.querySelector<HTMLCanvasElement>('#banter-overlay-canvas')!;
      const bCtx = bCanvas.getContext('2d')!;
      const bPrev = inspector.querySelector<HTMLButtonElement>('#banter-prev-btn')!;
      const bNext = inspector.querySelector<HTMLButtonElement>('#banter-next-btn')!;
      const bReplay = inspector.querySelector<HTMLButtonElement>('#banter-replay-btn')!;
      const bShoutBtn = inspector.querySelector<HTMLButtonElement>('#banter-shout-btn')!;
      const bCadenceBadge = inspector.querySelector<HTMLElement>('#banter-cadence-badge')!;
      const bLenBadge = inspector.querySelector<HTMLElement>('#banter-len-badge')!;
      const bAsciiBadge = inspector.querySelector<HTMLElement>('#banter-ascii-badge')!;
      const bIdxBadge = inspector.querySelector<HTMLElement>('#banter-idx-badge')!;
      const bLineReadout = inspector.querySelector<HTMLElement>('#banter-line-readout')!;

      const previewById = new Map<string, PortraitPreviewCard>();
      for (const p of portraitPreviews) previewById.set(p.def.id, p);

      const banterTalkCtrl = new PortraitTalkController();
      let bPool: BanterInspectorSample[] = IN_STAGE_BANTER.map(banterToSample);
      let bIdx = 0;
      let bFrame: PortraitMoodFrame = 0;
      let bForceShout = false;
      let bRafId: number | null = null;
      let bLastTs = 0;
      let bElapsedMs = 0;

      const wrapCanvasText = (text: string, maxWidthPx: number): string[] => {
        const words = text.split(' ');
        const lines: string[] = [];
        let cur = '';
        for (const w of words) {
          const next = cur ? `${cur} ${w}` : w;
          if (bCtx.measureText(next).width <= maxWidthPx || !cur) {
            cur = next;
          } else {
            lines.push(cur);
            cur = w;
          }
        }
        if (cur) lines.push(cur);
        return lines.slice(0, 3);
      };

      const drawBanterOverlay = () => {
        const sample = bPool[bIdx];
        if (!sample) return;
        const pCard = previewById.get(sample.portraitId);

        bCtx.clearRect(0, 0, 192, 50);
        bCtx.imageSmoothingEnabled = false;

        // Matches BanterOverlay.ts: bg #070914 @ 0.92 + 1px accent border
        bCtx.fillStyle = 'rgba(7, 9, 20, 0.96)';
        bCtx.fillRect(0, 0, 192, 50);
        bCtx.strokeStyle = sample.accentHex;
        bCtx.lineWidth = 1;
        bCtx.strokeRect(0.5, 0.5, 191, 49);

        // Portrait bezel at (3, 8) 34x34
        bCtx.fillStyle = '#0d1020';
        bCtx.fillRect(3, 8, 34, 34);
        bCtx.strokeStyle = sample.accentHex;
        bCtx.strokeRect(3.5, 8.5, 33, 33);

        const drawFrame: PortraitMoodFrame = bForceShout ? 3 : bFrame;
        if (pCard && pCard.animImg.complete && pCard.animImg.naturalWidth > 0) {
          const cols = Math.max(1, Math.round(pCard.animImg.naturalWidth / HERO_PORTRAIT_ANIM_SHEET.frameWidth));
          const safeIdx = Math.min(drawFrame, cols - 1);
          const cellW = pCard.animImg.naturalWidth / cols;
          const cellH = pCard.animImg.naturalHeight;
          bCtx.drawImage(pCard.animImg, safeIdx * cellW, 0, cellW, cellH, 4, 9, 32, 32);
        } else if (pCard && pCard.fallbackImg.complete && pCard.fallbackImg.naturalWidth > 0) {
          bCtx.drawImage(pCard.fallbackImg, 4, 9, 32, 32);
        }

        // Speaker name at (41, 4) & wrapped body at (41, 15) inside maxWidth=146
        bCtx.font = 'bold 8px monospace';
        bCtx.fillStyle = sample.accentHex;
        bCtx.fillText(sample.speaker.slice(0, 16), 41, 12);

        bCtx.font = '7px monospace';
        bCtx.fillStyle = '#f2f4fa';
        const wrapped = wrapCanvasText(sample.text.slice(0, 48), 146);
        wrapped.forEach((ln, li) => {
          bCtx.fillText(ln, 41, 22 + li * 10);
        });

        const len = sample.text.length;
        const asciiOk = !/[^\x20-\x7e]/.test(sample.text);
        const isSilent = sample.text.trimStart().startsWith('...');
        const isBrian = isBlinkOnlyPortrait(sample.portraitKey);
        bCadenceBadge.textContent = bForceShout
          ? 'ISOLATED SHOUT TEST · F3'
          : isBrian
            ? `BRIAN CALM BLINK · F${drawFrame}`
            : isSilent
              ? `SILENT (...) · F${drawFrame} LOCK`
              : `VOWEL 0->1->2->1->0 · F${drawFrame}`;
        bLenBadge.textContent = `${len}/46 CHARS`;
        bLenBadge.className = `tag ${len <= 46 ? 'tag--new' : 'tag--boss'}`;
        bAsciiBadge.textContent = asciiOk ? 'ASCII 32..126 OK' : 'NON-ASCII FAIL';
        bAsciiBadge.className = `tag ${asciiOk ? 'tag--v21' : 'tag--boss'}`;
        bIdxBadge.textContent = `${bIdx + 1} / ${bPool.length}`;
        const prioNote = sample.priority ? ' · PRIORITY' : '';
        bLineReadout.textContent = `[${sample.label}${prioNote}] ${sample.speaker}: "${sample.text}"`;
      };

      const stopBanterBurst = () => {
        if (bRafId !== null) {
          cancelAnimationFrame(bRafId);
          bRafId = null;
        }
      };

      const tickBanterBurst = (now: number) => {
        bRafId = null;
        if (activeTabId !== 'tab-screens' || !isDocumentVisible() || bForceShout) {
          return;
        }
        const sample = bPool[bIdx];
        if (!sample) return;
        const dtMs = Math.min(50, Math.max(0, now - bLastTs));
        bLastTs = now;
        bElapsedMs += dtMs;
        const nextFrame = banterTalkCtrl.updateTimed(dtMs, sample.text);
        if (nextFrame !== bFrame) {
          bFrame = nextFrame;
          drawBanterOverlay();
        }
        if (bElapsedMs < 2400 || bFrame !== 0) {
          bRafId = requestAnimationFrame(tickBanterBurst);
        }
      };

      const startBanterBurst = () => {
        stopBanterBurst();
        bForceShout = false;
        bShoutBtn.setAttribute('aria-pressed', 'false');
        const sample = bPool[bIdx];
        if (!sample) return;
        banterTalkCtrl.startLine(sample.portraitKey, sample.text, 0);
        bFrame = 0;
        bElapsedMs = 0;
        drawBanterOverlay();
        if (isReducedMotion()) {
          return;
        }
        bLastTs = performance.now();
        bRafId = requestAnimationFrame(tickBanterBurst);
      };

      const refreshPool = () => {
        const val = poolSel.value;
        if (val === 'all') bPool = IN_STAGE_BANTER.map(banterToSample);
        else if (val === 'portraits9') bPool = [...PORTRAIT_SAMPLES];
        else bPool = IN_STAGE_BANTER.filter((b) => b.trigger === val).map(banterToSample);
        bIdx = 0;
        startBanterBurst();
      };

      poolSel.addEventListener('change', refreshPool);
      bPrev.addEventListener('click', () => {
        bIdx = (bIdx - 1 + bPool.length) % bPool.length;
        startBanterBurst();
      });
      bNext.addEventListener('click', () => {
        bIdx = (bIdx + 1) % bPool.length;
        startBanterBurst();
      });
      bReplay.addEventListener('click', startBanterBurst);
      bShoutBtn.addEventListener('click', () => {
        bForceShout = !bForceShout;
        bShoutBtn.setAttribute('aria-pressed', String(bForceShout));
        if (bForceShout) {
          stopBanterBurst();
          drawBanterOverlay();
        } else {
          startBanterBurst();
        }
      });

      // Redraw BanterOverlay whenever any portrait strip finishes loading
      for (const p of portraitPreviews) {
        p.animImg.addEventListener('load', drawBanterOverlay);
      }
      subscribeTabChange((tabId) => {
        if (tabId !== 'tab-screens') stopBanterBurst();
        else drawBanterOverlay();
      });
      subscribeVisibility(() => {
        if (!isDocumentVisible()) stopBanterBurst();
      });

      section.appendChild(inspector);
      drawBanterOverlay();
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
        recordRuntimeTextureDims(item.path, img.naturalWidth, img.naturalHeight);
        const dims = `${img.naturalWidth}×${img.naturalHeight}`;
        dimPill.textContent = item.badge ? `${item.badge} · ${dims}` : dims;
        updateSummary();
      });
      if (img.complete && img.naturalWidth > 0) {
        recordRuntimeTextureDims(item.path, img.naturalWidth, img.naturalHeight);
      }
      img.addEventListener('error', () => {
        pendingCount += 1;
        dimPill.textContent = item.badge ? `${item.badge} · PENDING` : 'PENDING';
        dimPill.classList.add('is-pending');
        updateSummary();
      });

      btn.addEventListener('click', () => {
        const visible = getVisibleArtItems();
        const idx = visible.indexOf(item);
        currentLightboxScale = 'fit';
        renderLightboxAt(idx >= 0 ? idx : 0);
        dlg.showModal();
      });

      grid.appendChild(btn);
    }

    section.appendChild(grid);
    sectionsWrap.appendChild(section);
    groupEls.push({ id: groupMeta.id, el: section });
  }

  filterWrap.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!btn) return;
    activeArtFilter = btn.dataset.filter ?? 'all';
    setChipGroupActive(filterWrap, btn);
    for (const g of groupEls) {
      g.el.style.display = activeArtFilter === 'all' || g.id === activeArtFilter ? '' : 'none';
    }
    syncPortraitTimer();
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

  subscribeTabChange(() => syncPortraitTimer());
  subscribeVisibility(() => syncPortraitTimer());
  subscribeReducedMotion(() => syncPortraitTimer());
  syncPortraitTimer();
}

// ---------------------------------------------------------------------------
// Tab 3: Music & SFX Jukebox (Hybrid Studio MP3 + Warm Web Audio v3 · 21 Tracks · 65 SFX)
// ---------------------------------------------------------------------------

const V21_TRACKS = new Set<string>(['spire_ascent', 'colossus_arena']);
const V2_TRACKS = new Set<string>(['rift_highway', 'banter_groove']);

const WAVE6_V3_SFX = new Set<string>([
  'gun_laser',
  'gun_smg',
  'gun_arcane',
  'grenade_bounce',
  'gun_empty_click'
]);

const WAVE5_V21_SFX = new Set<string>([
  'wind_boost',
  'golem_roar',
  'shield_pickup',
  'colossus_stomp'
]);

const WAVE4_V2_SFX = new Set<string>([
  'dodge_roll',
  'sprint_step',
  'back_attack',
  'assist_call',
  'super_burst',
  'bike_turbo',
  'rift_laser',
  'ramp_jump',
  'banter_pop',
  'crow_flock',
  'crow_wing_flap'
]);

const NEW_V12_SFX = new Set<string>([
  'weapon_swing_blunt',
  'weapon_cleave',
  'weapon_hit_metal',
  'weapon_hit_blade',
  'weapon_break',
  'prop_glass_smash',
  'armor_absorb',
  'armor_break',
  'weapon_throw',
  'land_thud',
  'combo_rank',
  'boss_warning',
  'grapple_grab',
  'oneup_fanfare',
  'boss_slam',
  'pause_toggle',
  'arcade_countdown',
  'wall_bounce'
]);

const WAVE2B_SFX = new Set<string>([
  'armor_absorb',
  'armor_break',
  'weapon_throw',
  'land_thud',
  'combo_rank',
  'boss_warning',
  'grapple_grab',
  'oneup_fanfare',
  'boss_slam',
  'pause_toggle'
]);

const WAVE3_SFX = new Set<string>(['arcade_countdown', 'wall_bounce']);

const SECTION_LABEL_FALLBACK: Readonly<Record<string, string>> = {
  A: 'GROOVE',
  A2: 'LIFT',
  B: 'CHORUS',
  C: 'SOLO'
};

const INTENSITY_PILL_LABELS: Readonly<Record<CombatIntensityLevel, string>> = {
  0: 'INTENSITY 0 · NORMAL',
  1: 'INTENSITY 1 · HYPE',
  2: 'INTENSITY 2 · BOSS FURY'
};

type StudioMp3TrackState = 'unknown' | 'loading' | 'mp3' | 'fallback';

function initAudioTab(): void {
  const deck = document.getElementById('jukebox-deck')!;
  const kickerEl = document.getElementById('audio-engine-kicker')!;
  const sourcePillEl = document.getElementById('audio-source-pill');
  const mixPillEl = document.getElementById('audio-mix-pill')!;
  const progressPillEl = document.getElementById('audio-progress-pill')!;
  const intensityPillEl = document.getElementById('audio-intensity-pill')!;
  const btnMixModern = document.getElementById('btn-mix-modern') as HTMLButtonElement;
  const btnMixClassic = document.getElementById('btn-mix-classic') as HTMLButtonElement;
  const intensityBtns = Array.from(deck.querySelectorAll<HTMLButtonElement>('.intensity-btn'));
  const btnPauseMuffle = document.getElementById('btn-pause-muffle') as HTMLButtonElement;
  const trackList = document.getElementById('track-list')!;
  const trackHeading = document.getElementById('track-list-heading')!;
  const sfxBoard = document.getElementById('sfx-board')!;
  const sfxHeading = document.getElementById('sfx-board-heading')!;
  const sfxFilters = document.getElementById('sfx-filters')!;
  const nowTitle = document.getElementById('now-playing-title')!;
  const nowSub = document.getElementById('now-playing-sub')!;
  const nowInspiration = document.getElementById('now-playing-inspiration');
  const stopBtn = document.getElementById('btn-audio-stop') as HTMLButtonElement;
  const volSlider = document.getElementById('audio-volume') as HTMLInputElement;
  const specCanvas = document.getElementById('spectrum-canvas') as HTMLCanvasElement;
  const sctx = specCanvas.getContext('2d')!;

  // Dev Studio runs at `/studio/` while `trackManifest.ts` points at `./assets/audio/<id>.mp3`
  // relative to the root game page. Rewrite ONLY `./assets/audio/*.mp3` fetches inside `/studio/`
  // to `../assets/audio/*.mp3` and observe live MP3 streaming vs Warm Synth v3 fallback status!
  const mp3StateByTrack = new Map<string, StudioMp3TrackState>();
  const isFileProtocol = window.location.protocol === 'file:';
  let onMp3StateChanged: () => void = () => {};

  if (!isFileProtocol && typeof window.fetch === 'function') {
    const origFetch = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      if (typeof input === 'string' && /^\.\/assets\/audio\/([a-z0-9_]+)\.mp3$/i.test(input)) {
        const match = input.match(/^\.\/assets\/audio\/([a-z0-9_]+)\.mp3$/i);
        const trackId = match ? match[1] : '';
        const resolvedUrl = `../assets/audio/${trackId}.mp3`;
        if (trackId) {
          mp3StateByTrack.set(trackId, 'loading');
          onMp3StateChanged();
        }
        return origFetch(resolvedUrl, init)
          .then((res) => {
            if (trackId) {
              mp3StateByTrack.set(trackId, res.ok ? 'mp3' : 'fallback');
              onMp3StateChanged();
            }
            return res;
          })
          .catch((err) => {
            if (trackId) {
              mp3StateByTrack.set(trackId, 'fallback');
              onMp3StateChanged();
            }
            throw err;
          });
      }
      return origFetch(input, init);
    };
  }

  const totalMp3Bytes = Object.values(STUDIO_TRACK_MANIFEST).reduce((acc, m) => acc + m.bytes, 0);
  const totalMp3MiB = (totalMp3Bytes / (1024 * 1024)).toFixed(2);
  const maxBars = MUSIC_TRACK_CATALOG.reduce((m, t) => Math.max(m, t.bars ?? 4), 4);
  const maxSteps = maxBars * 16;

  trackHeading.textContent = `SOUNDTRACK (${MUSIC_TRACK_CATALOG.length} STUDIO MP3 TRACKS · ${totalMp3MiB} MiB)`;
  sfxHeading.textContent = `SFX SOUNDBOARD (${SFX_CATALOG.length})`;
  nowSub.textContent = `${MUSIC_TRACK_CATALOG.length} studio-mastered 96kbps MP3s (${totalMp3MiB} MiB, up to ${maxBars} bars / ${maxSteps} steps) + Warm Web Audio v3 fallback · ${SFX_CATALOG.length} dual-mode SFX`;

  let currentMixModern = true;
  let pauseMuffled = false;
  let combatIntensity: CombatIntensityLevel = fmSynth.getCombatIntensity();
  let audioRafId: number | null = null;
  let sfxTailUntilMs = 0;
  let lastReducedDrawMs = 0;

  const syncSourcePill = () => {
    if (!sourcePillEl) return;
    if (!currentMixModern) {
      sourcePillEl.textContent = 'CLASSIC 16-BIT';
      sourcePillEl.className = 'tag tag--classic';
      return;
    }
    if (isFileProtocol) {
      sourcePillEl.textContent = 'WARM SYNTH V3';
      sourcePillEl.className = 'tag tag--warm';
      return;
    }
    const cur = fmSynth.getCurrentTrack();
    const state = cur ? (mp3StateByTrack.get(cur) ?? 'unknown') : 'unknown';
    if (state === 'fallback') {
      sourcePillEl.textContent = 'WARM SYNTH V3 (FALLBACK)';
      sourcePillEl.className = 'tag tag--warm';
    } else if (state === 'loading') {
      sourcePillEl.textContent = 'STREAMING MP3 -> WARM V3';
      sourcePillEl.className = 'tag tag--warm';
    } else {
      sourcePillEl.textContent = 'STUDIO MP3 (96K)';
      sourcePillEl.className = 'tag tag--mp3';
    }
  };
  onMp3StateChanged = syncSourcePill;

  const syncMixUi = (modern: boolean) => {
    currentMixModern = modern;
    deck.dataset.mix = modern ? 'modern' : 'classic';
    kickerEl.textContent = modern ? 'HYBRID STUDIO ENGINE v3.0' : 'CLASSIC 16-BIT YM2612 FM';
    mixPillEl.textContent = pauseMuffled
      ? '650Hz PAUSE MUFFLE · LIVE A/B'
      : modern
        ? 'STUDIO MP3 / WARM V3 · LIVE A/B'
        : 'CLASSIC 16-BIT FM · LIVE A/B';
    btnMixModern.setAttribute('aria-pressed', String(modern));
    btnMixClassic.setAttribute('aria-pressed', String(!modern));
    syncSourcePill();
  };

  const syncCombatIntensityUi = (level: CombatIntensityLevel) => {
    combatIntensity = level;
    deck.dataset.intensity = String(level);
    intensityPillEl.dataset.intensity = String(level);
    intensityPillEl.textContent = INTENSITY_PILL_LABELS[level];
    for (const btn of intensityBtns) {
      const btnLevel = Number(btn.dataset.intensity) as CombatIntensityLevel;
      btn.setAttribute('aria-pressed', String(btnLevel === level));
    }
  };

  const setCombatIntensity = (level: CombatIntensityLevel) => {
    fmSynth.setCombatIntensity(level);
    syncCombatIntensityUi(fmSynth.getCombatIntensity());
  };

  const setPauseMuffle = (enabled: boolean) => {
    pauseMuffled = enabled;
    fmSynth.setPausedMuffle(enabled);
    deck.dataset.muffled = String(enabled);
    btnPauseMuffle.setAttribute('aria-pressed', String(enabled));
    btnPauseMuffle.textContent = enabled ? 'PAUSE MUFFLE: ON (650Hz)' : 'PAUSE MUFFLE: OFF';
    syncMixUi(currentMixModern);
  };

  fmSynth.setModernMix(currentMixModern);
  syncMixUi(currentMixModern);
  syncCombatIntensityUi(combatIntensity);

  const setAudioMix = (modern: boolean) => {
    fmSynth.unlock();
    fmSynth.setModernMix(modern);
    syncMixUi(modern);
  };

  btnMixModern.addEventListener('click', () => setAudioMix(true));
  btnMixClassic.addEventListener('click', () => setAudioMix(false));
  for (const btn of intensityBtns) {
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      const raw = Number(btn.dataset.intensity);
      const level: CombatIntensityLevel = raw >= 2 ? 2 : raw <= 0 ? 0 : 1;
      setCombatIntensity(level);
    });
  }
  btnPauseMuffle.addEventListener('click', () => {
    fmSynth.unlock();
    setPauseMuffle(!pauseMuffled);
  });


  const bins = new Uint8Array(32);
  const peaks = new Float32Array(32);

  const updateProgressPill = () => {
    const pos = fmSynth.getPlaybackPosition();
    if (pos.playing && pos.totalBars > 0) {
      const sec = String(pos.section);
      const secLabel =
        (pos as { sectionLabel?: string }).sectionLabel ?? SECTION_LABEL_FALLBACK[sec] ?? '';
      const labelPart = secLabel ? ` (${secLabel})` : '';
      progressPillEl.textContent = `BAR ${pos.bar}/${pos.totalBars} · SEC ${sec}${labelPart}`;
      progressPillEl.dataset.section = sec;
    } else {
      progressPillEl.textContent = 'BAR --/-- · IDLE';
      progressPillEl.dataset.section = 'idle';
    }
  };

  const drawSpectrumFrame = (now: number) => {
    audioRafId = null;
    if (activeTabId !== 'tab-audio' || !isDocumentVisible()) return;

    updateProgressPill();

    const reduced = isReducedMotion();
    if (reduced && now - lastReducedDrawMs < 140) {
      if (fmSynth.isPlaying() || now < sfxTailUntilMs) {
        audioRafId = requestAnimationFrame(drawSpectrumFrame);
      }
      return;
    }
    lastReducedDrawMs = now;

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
    let anyPeakAboveFloor = false;
    const barW = Math.floor(w / 32) - 2;
    const intensityLightLift = pauseMuffled ? 0 : combatIntensity === 2 ? 7 : combatIntensity === 1 ? 4 : 0;
    for (let i = 0; i < 32; i++) {
      const val = bins[i] / 255;
      const bh = Math.max(2, Math.round(val * (h - 8)));
      if (bh >= peaks[i]) {
        peaks[i] = bh;
      } else {
        peaks[i] = Math.max(2, peaks[i] - (reduced ? 3.5 : 0.9));
      }
      if (peaks[i] > 2.1) anyPeakAboveFloor = true;

      if (active && bins[i] > 1) {
        if (currentMixModern) {
          const hue =
            combatIntensity === 2 && !pauseMuffled
              ? 352 - Math.round((i / 31) * 58)
              : 190 + Math.round((i / 31) * 115);
          sctx.fillStyle = `hsl(${hue}, 88%, ${(pauseMuffled ? 48 : 60) + intensityLightLift}%)`;
        } else {
          const hue = 46 - Math.round((i / 31) * 34);
          sctx.fillStyle = `hsl(${hue}, 92%, ${(pauseMuffled ? 44 : 54) + intensityLightLift}%)`;
        }
      } else {
        sctx.fillStyle = '#252b45';
      }
      const x = i * (barW + 2) + 1;
      sctx.fillRect(x, h - bh - 2, barW, bh);

      if (peaks[i] > 3) {
        sctx.fillStyle =
          combatIntensity === 2 && !pauseMuffled
            ? '#fca5a5'
            : currentMixModern
              ? '#f4f1e6'
              : '#f5b942';
        sctx.fillRect(x, h - Math.round(peaks[i]) - 4, barW, 2);
      }
    }

    if (fmSynth.isPlaying() || now < sfxTailUntilMs || maxBin > 1 || anyPeakAboveFloor) {
      audioRafId = requestAnimationFrame(drawSpectrumFrame);
    }
  };

  const wakeAudioVisuals = (sfxTailMs = 0) => {
    if (sfxTailMs > 0) {
      sfxTailUntilMs = Math.max(sfxTailUntilMs, performance.now() + sfxTailMs);
    }
    if (activeTabId !== 'tab-audio' || !isDocumentVisible()) {
      if (audioRafId !== null) {
        cancelAnimationFrame(audioRafId);
        audioRafId = null;
      }
      return;
    }
    if (audioRafId === null) {
      audioRafId = requestAnimationFrame(drawSpectrumFrame);
    }
  };

  const rows = new Map<string, HTMLButtonElement>();
  const syncActiveRow = () => {
    const cur = fmSynth.getCurrentTrack();
    rows.forEach((btn, id) => {
      const playingThis = id === cur;
      btn.classList.toggle('is-playing', playingThis);
      btn.setAttribute('aria-pressed', String(playingThis));
    });
  };

  for (const t of MUSIC_TRACK_CATALOG) {
    const bars = t.bars ?? 4;
    const steps = bars * 16;
    const mp3Meta = STUDIO_TRACK_MANIFEST[t.id as MusicTrackExt];
    const mp3Kb = mp3Meta ? Math.round(mp3Meta.bytes / 1024) : 0;
    const isV21Track = V21_TRACKS.has(t.id);
    const isV2Track = V2_TRACKS.has(t.id);
    const trackVerBadge = isV21Track
      ? '<span class="tag tag--v21">V2.1</span>'
      : isV2Track
        ? '<span class="tag tag--v2">V2.0</span>'
        : '';
    const inspiration = (t as { inspiration?: string }).inspiration;
    const barsClass = bars >= 16 ? 'tag--bars-16' : 'tag--bars';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'track-row';
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `
      <span class="track-info">
        <span class="track-title-row">
          <strong>${escapeHtml(t.title)}</strong>
          ${trackVerBadge}
        </span>
        <small>${escapeHtml(t.world)} · ${escapeHtml(t.mood)}</small>
        ${
          inspiration
            ? `<span class="track-inspiration" title="Stylistic homage DNA">★ ${escapeHtml(inspiration)}</span>`
            : ''
        }
      </span>
      <span class="track-badges">
        ${mp3Kb > 0 ? `<span class="tag tag--mp3">${mp3Kb}KB MP3</span>` : ''}
        <span class="tag ${barsClass}">${bars} BARS</span>
        <span class="tag tag--steps">${steps} STEPS</span>
        <span class="tag tag--enemy">${t.bpm} BPM</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.setModernMix(true);
      fmSynth.setMusicVolume(Number(volSlider.value));
      fmSynth.setPausedMuffle(pauseMuffled);
      fmSynth.playTrack(t.id);
      syncCombatIntensityUi(fmSynth.getCombatIntensity());
      syncSourcePill();
      nowTitle.textContent = `PLAYING: ${t.title}`;
      const mp3Note = mp3Meta ? ` · ${mp3Kb}KB Studio MP3 (${mp3Meta.durationSec.toFixed(1)}s)` : '';
      nowSub.textContent = `${t.world} · ${t.bpm} BPM · ${bars} BARS / ${steps} STEPS${mp3Note} · ${t.mood} (${t.id})`;
      if (nowInspiration) {
        if (inspiration) {
          nowInspiration.textContent = `★ Homage DNA: ${inspiration}`;
          nowInspiration.hidden = false;
        } else {
          nowInspiration.textContent = '';
          nowInspiration.hidden = true;
        }
      }
      syncActiveRow();
      wakeAudioVisuals();
    });
    trackList.appendChild(btn);
    rows.set(t.id, btn);
  }

  // SFX category filter chips + all 65 SFX buttons automatically derived from SFX_CATALOG (incl. 5 v3.0 weapon SFX)
  const sfxCategorySet = new Set(SFX_CATALOG.map((s) => s.category));
  if (!sfxCategorySet.has('Racing')) sfxCategorySet.add('Racing');
  const sfxCategories = Array.from(sfxCategorySet);
  const sfxCounts = new Map<string, number>();
  for (const s of SFX_CATALOG) {
    sfxCounts.set(s.category, (sfxCounts.get(s.category) ?? 0) + 1);
  }
  const sfxBtns: Array<{ category: string; el: HTMLButtonElement }> = [];

  const makeFilterChip = (label: string, value: string, active = false) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `chip${active ? ' is-active' : ''}`;
    chip.setAttribute('aria-pressed', String(active));
    chip.dataset.filter = value;
    chip.textContent = label;
    return chip;
  };
  sfxFilters.appendChild(makeFilterChip(`All (${SFX_CATALOG.length})`, 'all', true));
  for (const cat of sfxCategories) {
    sfxFilters.appendChild(makeFilterChip(`${cat} (${sfxCounts.get(cat) ?? 0})`, cat));
  }

  for (const sfx of SFX_CATALOG) {
    const isV3 = WAVE6_V3_SFX.has(sfx.id);
    const isV21 = WAVE5_V21_SFX.has(sfx.id);
    const isV2 = WAVE4_V2_SFX.has(sfx.id);
    const isWave3 = WAVE3_SFX.has(sfx.id);
    const isWave2B = WAVE2B_SFX.has(sfx.id);
    const isNew = NEW_V12_SFX.has(sfx.id);
    const badgeHtml = isV3
      ? ' <span class="tag tag--v3">V3.0</span>'
      : isV21
        ? ' <span class="tag tag--v21">V2.1</span>'
        : isV2
          ? ' <span class="tag tag--v2">V2.0</span>'
          : isWave3
            ? ' <span class="tag tag--w3">W3 NEW</span>'
            : isWave2B
              ? ' <span class="tag tag--new">NEW</span>'
              : isNew
                ? ' <span class="tag tag--new">V1.2</span>'
                : '';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `sfx-btn${isV3 || isV21 || isV2 ? ' sfx-btn--v2' : isNew ? ' sfx-btn--new' : ''}`;
    btn.innerHTML = `
      <strong>${escapeHtml(sfx.label)}${badgeHtml}</strong>
      <small>${escapeHtml(sfx.category)} · ${escapeHtml(sfx.id)}</small>
    `;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.setModernMix(true);
      fmSynth.sfx(sfx.id);
      wakeAudioVisuals(1600);
    });
    sfxBoard.appendChild(btn);
    sfxBtns.push({ category: sfx.category, el: btn });
  }

  sfxFilters.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!chip) return;
    const f = chip.dataset.filter ?? 'all';
    setChipGroupActive(sfxFilters, chip);
    for (const s of sfxBtns) {
      s.el.style.display = f === 'all' || s.category === f ? '' : 'none';
    }
  });

  stopBtn.addEventListener('click', () => {
    fmSynth.stopMusic();
    setCombatIntensity(0);
    if (pauseMuffled) setPauseMuffle(false);
    nowTitle.textContent = 'Stopped';
    nowSub.textContent = `Select any of ${MUSIC_TRACK_CATALOG.length} Studio MP3 tracks or ${SFX_CATALOG.length} SFX buttons to audition`;
    if (nowInspiration) {
      nowInspiration.textContent = '';
      nowInspiration.hidden = true;
    }
    syncActiveRow();
    syncSourcePill();
    updateProgressPill();
    wakeAudioVisuals(400);
  });

  volSlider.addEventListener('input', () => {
    fmSynth.setMusicVolume(Number(volSlider.value));
  });

  subscribeTabChange((tabId) => {
    if (tabId !== 'tab-audio') {
      if (combatIntensity !== 0 || fmSynth.getCombatIntensity() !== 0) {
        setCombatIntensity(0);
      }
      if (pauseMuffled) setPauseMuffle(false);
      if (audioRafId !== null) {
        cancelAnimationFrame(audioRafId);
        audioRafId = null;
      }
    } else {
      wakeAudioVisuals();
    }
  });

  subscribeVisibility(() => wakeAudioVisuals());
  wakeAudioVisuals();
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

  const stageById = new Map<string, StageDef>();
  for (const world of WORLDS) {
    for (const st of world.stages) {
      stageById.set(st.id, st);
    }
  }

  for (const ph of Object.values(STORY_PHASES)) {
    const card = document.createElement('article');
    card.className = 'phase-card';
    card.style.borderLeftColor = ph.accentHex;
    card.innerHTML = `
      <div class="char-head">
        <h3>${escapeHtml(ph.name)}</h3>
        <span class="tag" style="color:${ph.accentHex}">${escapeHtml(ph.shortBadge)}</span>
      </div>
      <p>${escapeHtml(ph.description)}</p>
      <p style="color:#a2abc6">DMG ×${ph.damageMultiplier} · SPD ×${ph.speedMultiplier} · SP Cost ×${ph.specialHpCostMultiplier} · Swap ${ph.swapCooldownMs}ms</p>
    `;
    phasesGrid.appendChild(card);
  }

  const orderedNodes = [...STORY_NODES].sort((a, b) => a.order - b.order);
  for (const node of orderedNodes) {
    const stage = node.stageId ? stageById.get(node.stageId) : undefined;
    const modeBadgeHtml = stage?.modeBadge
      ? `<span class="tag tag--race">${escapeHtml(stage.modeBadge)}</span>`
      : '';
    const card = document.createElement('article');
    card.className = 'node-card';
    card.style.borderTopColor = node.accentColor;
    card.innerHTML = `
      <div class="char-head">
        <h3>${escapeHtml(node.title)}</h3>
        <span class="node-head-tags">
          ${modeBadgeHtml}
          <span class="tag" style="color:${node.status === 'implemented' ? '#3be07e' : '#48c9d6'}">${escapeHtml(node.status)}</span>
        </span>
      </div>
      <p class="node-sub">${escapeHtml(node.subtitle)} · vs. ${escapeHtml(node.antagonist)}</p>
      <p>${escapeHtml(node.summary)}</p>
      <div class="node-impact"><strong>Gameplay Impact:</strong> ${escapeHtml(node.gameplayImpact)}</div>
      ${
        node.studioLaunchQuery
          ? `<a class="studio-btn studio-btn--primary" data-game-link="${escapeHtml(node.studioLaunchQuery)}" href="${buildGameHref(node.studioLaunchQuery)}" aria-label="TEST IN GAME — ${escapeHtml(node.title)}">TEST IN GAME</a>`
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
// Tab 5: Game Settings (Feature flags productized; 2P Friendly Fire lives in SettingsStore)
// ---------------------------------------------------------------------------

function initFlagsTab(): void {
  const grid = document.getElementById('flags-grid')!;
  const filterWrap = document.getElementById('flags-filters')!;
  const piPresetBtn = document.getElementById('btn-flags-pi-preset') as HTMLButtonElement;
  const resetBtn = document.getElementById('btn-flags-reset')!;
  const copyBtn = document.getElementById('btn-flags-copy')!;
  const launchLink = document.getElementById('btn-flags-launch') as HTMLAnchorElement;
  const queryPreview = document.getElementById('flags-query-preview')!;
  const statusEl = document.getElementById('flags-status')!;
  const tabBadge = document.getElementById('tab-flags-badge')!;

  piPresetBtn.style.display = 'none';
  filterWrap.style.display = '';
  copyBtn.style.display = '';
  filterWrap.innerHTML = `
    <button type="button" class="chip is-active" data-filter="all" aria-pressed="true">All (${1 + VISUAL_FLAG_KEYS.length})</button>
    <button type="button" class="chip" data-filter="settings" aria-pressed="false">Settings (1)</button>
    <button type="button" class="chip" data-filter="visual_pitch" aria-pressed="false">Visual Pitches (${VISUAL_FLAG_KEYS.length})</button>
  `;

  const cards: Array<{ kind: 'settings' | 'visual_pitch'; el: HTMLElement }> = [];
  let activeFilter: 'all' | 'settings' | 'visual_pitch' = 'all';

  // 1. Existing 2P Friendly Fire Setting Card
  const ffCard = document.createElement('article');
  ffCard.className = 'flag-card';
  const enabled = settingsStore.get().friendlyFire;
  ffCard.innerHTML = `
    <div class="flag-card-top">
      <div>
        <h3>2P FRIENDLY FIRE</h3>
        <code class="flag-key">settings.friendlyFire</code>
      </div>
      <label class="flag-switch-label" for="setting-switch-friendly-fire">
        <span class="flag-state-text${enabled ? ' is-on' : ''}">${enabled ? 'ON' : 'OFF'}</span>
        <input
          type="checkbox"
          id="setting-switch-friendly-fire"
          switch
          ${enabled ? 'checked' : ''}
          aria-label="Toggle 2P Friendly Fire"
        />
      </label>
    </div>
    <p class="flag-desc">Classic arcade 2P Co-Op friendly fire (players can accidentally strike or knock down each other).</p>
    <div class="flag-badges">
      <span class="tag tag--combat">settings</span>
      <span class="tag tag--enemy">DEFAULT: OFF</span>
    </div>
  `;
  const ffInput = ffCard.querySelector<HTMLInputElement>('#setting-switch-friendly-fire')!;
  const ffStateText = ffCard.querySelector<HTMLElement>('.flag-state-text')!;
  ffInput.addEventListener('change', () => {
    settingsStore.update({ friendlyFire: ffInput.checked });
    statusEl.textContent = `settings.friendlyFire -> ${ffInput.checked ? 'ON' : 'OFF'} (saved to localStorage)`;
  });
  grid.appendChild(ffCard);
  cards.push({ kind: 'settings', el: ffCard });

  // 2. All Visual Experiment Multi-Variant Flags (Batches 05, 07 and 08)
  const selects = new Map<string, HTMLSelectElement>();
  const pitchByFlag = new Map(VISUAL_PITCHES.map((p) => [p.flagKey, p]));

  for (const key of VISUAL_FLAG_KEYS) {
    const pitch = pitchByFlag.get(key);
    const variants = (VISUAL_FLAG_VARIANTS as Record<string, readonly string[]>)[key] ?? [];
    const curVal = visualFlags.get(key);
    const vCard = document.createElement('article');
    vCard.className = 'flag-card';
    const selId = `vf-select-${key}`;
    vCard.innerHTML = `
      <div class="flag-card-top">
        <div>
          <h3>${escapeHtml(pitch ? `${pitch.id}: ${pitch.title}` : key)}</h3>
          <code class="flag-key">vf.${escapeHtml(key)}</code>
        </div>
        <select id="${selId}" class="vf-variant-select" aria-label="Variant for ${escapeHtml(key)}">
          ${variants
            .map((v) => {
              const pVar = pitch?.variants.find((x) => x.id === v);
              return `<option value="${escapeHtml(v)}"${v === curVal ? ' selected' : ''}>${escapeHtml(pVar ? pVar.label : v)}</option>`;
            })
            .join('')}
        </select>
      </div>
      <p class="flag-desc">${escapeHtml(pitch?.tagline ?? 'Multi-variant visual experiment flag.')}</p>
      <div class="flag-badges">
        <span class="tag tag--v3">visual-pitch</span>
        ${pitch ? `<span class="tag tag--engine">${escapeHtml(pitch.batchId)}</span>` : ''}
        ${pitch ? `<span class="tag pitch-scale-badge pitch-scale--${pitch.scale}">SCALE: ${pitch.scale}</span>` : ''}
        <span class="tag tag--enemy">DEFAULT: OFF</span>
      </div>
    `;
    const sel = vCard.querySelector<HTMLSelectElement>(`#${selId}`)!;
    sel.addEventListener('change', () => {
      visualFlags.set(key, sel.value as never);
      statusEl.textContent = `vf.${key} -> ${sel.value}`;
    });
    grid.appendChild(vCard);
    selects.set(key, sel);
    cards.push({ kind: 'visual_pitch', el: vCard });
  }

  const syncUi = () => {
    const on = settingsStore.get().friendlyFire;
    ffInput.checked = on;
    ffStateText.textContent = on ? 'ON' : 'OFF';
    ffStateText.classList.toggle('is-on', on);

    for (const key of VISUAL_FLAG_KEYS) {
      const sel = selects.get(key);
      if (sel) sel.value = visualFlags.get(key);
    }

    const activeCount = (on ? 1 : 0) + visualFlags.getActiveCount();
    tabBadge.hidden = activeCount === 0;
    tabBadge.textContent = String(activeCount);

    const qs = visualFlags.toQueryString();
    queryPreview.textContent = qs ? `?vf=${qs}` : '?vf=(all default off)';
    launchLink.href = qs ? `../?stage=w1-1&vf=${qs}` : '../?stage=w1-1';
    syncAllGameLinks();
  };

  filterWrap.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!chip) return;
    activeFilter = (chip.dataset.filter as 'all' | 'settings' | 'visual_pitch') ?? 'all';
    setChipGroupActive(filterWrap, chip);
    for (const c of cards) {
      c.el.style.display = activeFilter === 'all' || c.kind === activeFilter ? '' : 'none';
    }
  });

  copyBtn.addEventListener('click', async () => {
    const qs = visualFlags.toQueryString();
    const url = `${window.location.origin}${window.location.pathname.replace(/studio\/.*$/, '')}${qs ? `?vf=${qs}` : ''}`;
    try {
      await navigator.clipboard.writeText(url);
      statusEl.textContent = 'Copied shareable ?vf= URL!';
    } catch {
      statusEl.textContent = qs ? `Query: ?vf=${qs}` : 'All flags are OFF.';
    }
  });

  resetBtn.addEventListener('click', () => {
    settingsStore.update({ friendlyFire: false });
    visualFlags.resetAll();
    statusEl.textContent = '2P Friendly Fire and all visual flags reset to OFF.';
  });

  syncUi();
  settingsStore.subscribe(syncUi);
  visualFlags.subscribe(syncUi);
  syncVisualStylePreview();
}

// ---------------------------------------------------------------------------
// Tab 5A: Live Asset & Pi Zero 2 W VRAM Telemetry Strip
// ---------------------------------------------------------------------------

function initVramTelemetryStrip(): void {
  const progressBar = document.getElementById('vram-progress-bar') as HTMLProgressElement | null;
  const readoutEl = document.getElementById('vram-readout');
  const subEl = document.getElementById('vram-telemetry-sub');
  const audioPill = document.getElementById('vram-pill-audio');
  const heroPills: Record<FighterId, HTMLElement | null> = {
    danny: document.getElementById('vram-pill-danny'),
    brian: document.getElementById('vram-pill-brian'),
    arin: document.getElementById('vram-pill-arin')
  };
  if (!progressBar || !readoutEl || !subEl) return;

  if (audioPill) {
    audioPill.textContent = `${MUSIC_TRACK_CATALOG.length} STUDIO MP3S · ${SFX_CATALOG.length} SFX`;
  }

  const VRAM_WARN_MB = 64.0;
  const VRAM_FAIL_MB = 72.0;

  const renderTelemetry = () => {
    let totalBytes = 0;
    let maxEdge = 0;
    let maxEdgeName = 'n/a';
    for (const entry of measuredTextures.values()) {
      totalBytes += entry.vramBytes;
      const edge = Math.max(entry.width, entry.height);
      if (edge > maxEdge) {
        maxEdge = edge;
        maxEdgeName = `${entry.relPath.split('/').pop()} (${entry.width}×${entry.height})`;
      }
    }
    const vramMb = totalBytes / (1024 * 1024);
    const level = vramMb > VRAM_FAIL_MB ? 'fail' : vramMb > VRAM_WARN_MB ? 'warn' : 'ok';
    progressBar.max = VRAM_WARN_MB;
    progressBar.value = Math.min(VRAM_WARN_MB, Number(vramMb.toFixed(2)));
    progressBar.dataset.level = level;

    const headroomMb = VRAM_WARN_MB - vramMb;
    const headroomLabel =
      headroomMb >= 0 ? `+${headroomMb.toFixed(2)} MB to WARN` : `${Math.abs(headroomMb).toFixed(2)} MB OVER WARN`;
    readoutEl.textContent = `${vramMb.toFixed(2)} / ${VRAM_WARN_MB.toFixed(1)} MB RGBA8`;
    subEl.textContent =
      `Measured ${measuredTextures.size} active runtime PNGs · ${headroomLabel} (HARD FAIL @ ${VRAM_FAIL_MB} MB)` +
      ` · Max edge: ${maxEdgeName} (<= 1280px cap)`;

    const heroNames: Record<FighterId, string> = { danny: 'DANNY', brian: 'BRIAN', arin: 'ARIN' };
    (['danny', 'brian', 'arin'] as FighterId[]).forEach((hid) => {
      const pill = heroPills[hid];
      if (!pill) return;
      const dims = heroSheetDims.get(hid);
      if (!dims) {
        pill.textContent = `${heroNames[hid]} LOADING...`;
        return;
      }
      const isV3 = dims.height >= HERO_V3_SHEET.frameHeight * HERO_V3_SHEET.rows;
      const isHd = dims.height >= HERO_HD_SHEET.frameHeight * HERO_HD_SHEET.rows;
      if (isV3) {
        pill.textContent = `${heroNames[hid]} 64F V3 (${dims.width}×${dims.height})`;
        pill.className = 'tag tag--v3';
      } else if (isHd) {
        pill.textContent = `${heroNames[hid]} 56F HD (${dims.width}×${dims.height})`;
        pill.className = 'tag tag--hd';
      } else {
        pill.textContent = `${heroNames[hid]} 32F (${dims.width}×${dims.height})`;
        pill.className = 'tag tag--boss';
      }
    });
  };

  subscribeVramTelemetry(renderTelemetry);
  subscribeTabChange((tabId) => {
    if (tabId === 'tab-flags') renderTelemetry();
  });
  renderTelemetry();
}

// ---------------------------------------------------------------------------
// Tab 5B: Arcade Records Summary & Safe Double-Click Confirm Reset Utility
// ---------------------------------------------------------------------------

function initArcadeRecordsCard(): void {
  const summaryEl = document.getElementById('records-summary');
  const tbody = document.getElementById('records-leaderboard-body');
  const resetBtn = document.getElementById('btn-records-reset') as HTMLButtonElement | null;
  const statusEl = document.getElementById('records-status');
  if (!summaryEl || !tbody || !resetBtn || !statusEl) return;

  const totalStages = WORLDS.reduce((acc, w) => acc + w.stages.length, 0);
  let confirmArmed = false;
  let disarmTimer: number | null = null;

  const disarmReset = (silent = true) => {
    if (disarmTimer !== null) {
      window.clearTimeout(disarmTimer);
      disarmTimer = null;
    }
    confirmArmed = false;
    resetBtn.dataset.confirm = 'false';
    resetBtn.textContent = 'RESET HIGH SCORES';
    if (!silent) {
      statusEl.textContent = 'Reset canceled.';
    }
  };

  const renderRecords = () => {
    const leaderboard = progressStore.getLeaderboard();
    const totalClears = progressStore.getTotalClears();
    const highestWorld = progressStore.getHighestWorld();
    const topScore = progressStore.getTopScore();
    const stageBestCount = Object.keys(progressStore.getState().stageBests).length;

    summaryEl.textContent =
      `Total Clears: ${totalClears} · Stages Cleared: ${stageBestCount}/${totalStages}` +
      ` · Highest World: W${highestWorld} · Top Score: ${topScore.toLocaleString('en-US')}`;

    tbody.innerHTML = '';
    leaderboard.forEach((entry, idx) => {
      const tr = document.createElement('tr');

      const tdRank = document.createElement('td');
      tdRank.className = 'record-rank';
      tdRank.textContent = `#${idx + 1}`;

      const tdInit = document.createElement('td');
      tdInit.textContent = entry.initials;

      const tdHero = document.createElement('td');
      tdHero.textContent = entry.heroId.toUpperCase();

      const tdWorld = document.createElement('td');
      tdWorld.textContent = `W${entry.worldReached} · ${entry.difficulty.toUpperCase()}`;

      const tdGrade = document.createElement('td');
      const gradeBadge = document.createElement('span');
      gradeBadge.className = `record-grade record-grade--${entry.grade}`;
      gradeBadge.textContent = entry.grade;
      tdGrade.appendChild(gradeBadge);

      const tdScore = document.createElement('td');
      tdScore.className = 'record-score';
      tdScore.textContent = entry.score.toLocaleString('en-US');

      const tdType = document.createElement('td');
      const typeTag = document.createElement('span');
      typeTag.className = `tag ${entry.isDefault ? 'tag--engine' : 'tag--new'}`;
      typeTag.textContent = entry.isDefault ? 'DEFAULT' : 'SAVED';
      tdType.appendChild(typeTag);

      tr.append(tdRank, tdInit, tdHero, tdWorld, tdGrade, tdScore, tdType);
      tbody.appendChild(tr);
    });
  };

  resetBtn.addEventListener('click', () => {
    if (!confirmArmed) {
      confirmArmed = true;
      resetBtn.dataset.confirm = 'true';
      resetBtn.textContent = 'CONFIRM RESET? (CLICK AGAIN)';
      statusEl.textContent =
        'Click RESET HIGH SCORES again within 4s to clear saved high scores & stage records.';
      disarmTimer = window.setTimeout(() => {
        disarmReset(true);
        statusEl.textContent = '';
      }, 4000);
      return;
    }

    disarmReset(true);
    progressStore.resetProgress();
    renderRecords();
    statusEl.textContent = 'Saved arcade records & high scores reset to factory defaults.';
  });

  resetBtn.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && confirmArmed) {
      e.preventDefault();
      disarmReset(false);
    }
  });

  subscribeTabChange((tabId) => {
    if (tabId !== 'tab-flags' && confirmArmed) {
      disarmReset(true);
    } else if (tabId === 'tab-flags') {
      renderRecords();
    }
  });

  progressStore.subscribe(renderRecords);
  renderRecords();
}

initTabs();
syncVisualStylePreview();
initCharactersTab();
initParallaxPreviewer();
initArtTab();
initAudioTab();
initStoryTab();
initStoryPitchTab({ subscribeTabChange, subscribeVisibility, subscribeReducedMotion });
initVisualPitchesTab({
  subscribeTabChange,
  subscribeVisibility,
  subscribeReducedMotion,
  onFlagsChanged: syncAllGameLinks
});
initFlagsTab();
initVramTelemetryStrip();
initArcadeRecordsCard();
syncAllGameLinks();
