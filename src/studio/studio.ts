import {
  fmSynth,
  MUSIC_TRACK_CATALOG,
  SFX_CATALOG,
  type CombatIntensityLevel
} from '../audio/fmSynth';
import { GAME_HEIGHT, GAME_WIDTH, HUD_HEIGHT } from '../config/display';
import { IN_STAGE_BANTER, type BanterEntry, type BanterTrigger } from '../data/banter';
import { FIGHTER_MAP } from '../data/characters';
import { ENEMY_DEFS } from '../data/enemies';
import { ENTITY_SIZE_PROFILES, resolveEntitySize } from '../data/entitySizes';
import { ITEM_DEFS } from '../data/items';
import {
  BIKER_FRAMES,
  BIKER_SHEET,
  CORVID_ELDER_FRAMES,
  CORVID_ELDER_SHEET,
  CORVID_FX_SHEET,
  CORVID_SANCTUARY_FRAMES,
  CORVID_SANCTUARY_SHEET,
  CORVID_SHEET,
  ENEMY_FRAMES,
  FX_FRAMES,
  FX_SHEET,
  GO_ARROW_SHEET,
  HELD_WEAPON_FRAMES,
  HELD_WEAPONS_SHEET,
  HERO_FRAMES,
  HERO_HD_SHEET,
  HERO_PORTRAIT_ANIM_SHEET,
  HERO_SHEET,
  HERO_V2_FRAMES,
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
import { WEAPON_SOCKETS, type FistSocket, type HeroWeaponSockets } from '../data/weaponSockets';
import { WORLDS } from '../data/worlds';
import {
  FEATURE_FLAG_CATALOG,
  featureFlags,
  type FeatureFlagKey,
  type FeatureFlagMeta
} from '../systems/FeatureFlags';
import { progressStore } from '../systems/ProgressStore';
import type {
  EnemyType,
  EntitySizeClass,
  FighterId,
  ParallaxLayerSpec,
  StageDef,
  WeaponType
} from '../types/game';

// Apply any session `?ff=...` overrides passed directly to /studio/
featureFlags.applyUrlOverrides();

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

type StudioTabId = 'tab-characters' | 'tab-screens' | 'tab-audio' | 'tab-story' | 'tab-flags';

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

function setChipGroupActive(container: HTMLElement, activeBtn: HTMLButtonElement): void {
  container.querySelectorAll<HTMLButtonElement>('.chip').forEach((chip) => {
    const isActive = chip === activeBtn;
    chip.classList.toggle('is-active', isActive);
    chip.setAttribute('aria-pressed', String(isActive));
  });
}

function syncVisualStylePreview(): void {
  const studioMain = document.getElementById('studio-main');
  const softContours = featureFlags.isEnabled('softTintedOutlines');
  const modernColor = featureFlags.isEnabled('modernColorDepth');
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
    title: 'PORTRAITS, 9 ANIMATED STRIPS & HUD ICONS',
    subtitle: '96×96 portraits · 9× 288×96 head-locked 3-frame strips (outROI_MAD=0.00) · BanterOverlay 190ms Inspector · 36×36 HUD icons'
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
    title: 'COHESIVE WORLD, CORVID & RACE SPRITESHEETS + BMFONTS',
    subtitle: 'AI-painted props, items, held weapons, combat FX, living Corvid Sanctuary, W2-R/W3-R race sheets & BMFonts'
  }
];

const ART_CATALOG: ArtItem[] = [
  // ---- PORTRAITS & ALL 9 ANIMATED STRIPS (3 HEROES + 5 BOSSES + ELDER CORVID) ----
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
  {
    title: 'Lord Conehead Animated Strip (3f)',
    path: '../assets/art/portrait-boss-conehead-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 stoic glare / smug talk / cone lightning roar',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  {
    title: 'Sven Gatekeeper Animated Strip (3f)',
    path: '../assets/art/portrait-boss-sven-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 deadpan stare / stern talk / club strobe roar',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  {
    title: 'Baki Hanma Animated Strip (3f)',
    path: '../assets/art/portrait-boss-baki-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 fierce stare / martial smirk / Demon-Brain roar',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  {
    title: 'Yujiro Hanma Animated Strip (3f)',
    path: '../assets/art/portrait-boss-yujiro-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 Ogre grin / mocking talk / crimson lightning roar',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  {
    title: 'J.K. Scowling Animated Strip (3f)',
    path: '../assets/art/portrait-boss-jk-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 haughty scowl / sneer talk / arcane violet roar',
    alphaBackdrop: true,
    badge: '3-FRAME'
  },
  {
    title: 'Elder Corvid Animated Strip (3f)',
    path: '../assets/art/portrait-corvid-elder-anim.png',
    group: 'portraits',
    note: '288×96 · 3×1 serene gaze / speaking beak / starlight prophecy',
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

  // ---- COHESIVE AI ROADS (HORIZONTAL 256x150-158 & VERTICAL 320x256) ----
  { title: 'Road: Glasgow Cobbles', path: '../assets/art/road-glasgow.png', group: 'roads', note: '256×150 · Wet granite & sandstone curb' },
  { title: 'Road: Clockwork Subway', path: '../assets/art/road-subway.png', group: 'roads', note: '256×150 · Flagstones & orange safety strip' },
  { title: 'Road: Clyde Docks', path: '../assets/art/road-docks.png', group: 'roads', note: '256×150 · Wharf concrete, timber & rift glint' },
  { title: 'Road: Berlin Kreuzberg', path: '../assets/art/road-berlin.png', group: 'roads', note: '256×150 · Wet asphalt & red bike lane' },
  { title: 'Road: Berlin U8 Platform', path: '../assets/art/road-ubahn.png', group: 'roads', note: '256×150 · Terrazzo slabs & ribbed safety edge' },
  { title: 'Road: Baki Fight Dome Pit', path: '../assets/art/road-baki-arena.png', group: 'roads', note: '256×150 · Packed sand & cracked concrete ring' },
  { title: 'Road: Rift Highway Deck', path: '../assets/art/road-rift-highway.png', group: 'roads', note: '256×158 · W2-R 5-lane high-speed neon astral highway', badge: 'V2.0' },
  { title: 'Road: Emerald Ruins', path: '../assets/art/road-zelda.png', group: 'roads', note: '256×150 · Mossy flagstones & wildflower edge' },
  { title: 'Road: Airship Timber Deck', path: '../assets/art/road-airship.png', group: 'roads', note: '256×150 · Sunlit planks & brass rail trim' },
  { title: 'Road: Spire Ascent Skyway (W3-R)', path: '../assets/art/road-spire-ascent.png', group: 'roads', note: '320×256 RGB · W3-R vertical Gothic runic sky-bridge (5 lanes)', badge: 'VERT · V2.1' },
  { title: 'Road: Retcon Spire Marble', path: '../assets/art/road-throne.png', group: 'roads', note: '256×150 · Obsidian slabs & royal runner' },

  // ---- COHESIVE WORLD, CORVID & RACE SPRITESHEETS & FONTS ----
  { title: 'Sanctuary Raven Sheet (16f)', path: '../assets/sprites/corvid-sanctuary.png', group: 'sheets', note: '16 frames · 64×48 · 4×4 living Corvid Sanctuary flock', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Elder Corvid Full-Body (8f)', path: '../assets/sprites/corvid-elder.png', group: 'sheets', note: '8 frames · 96×80 · 4×2 Raven Oracle sage', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Rift Highway Turbo Bikes (12f)', path: '../assets/sprites/race-bikes.png', group: 'sheets', note: '12 frames · 96×96 · 4×3 Danny / Brian / Arin hover-bikes', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Rift Highway Hazards & Boss (12f)', path: '../assets/sprites/race-hazards.png', group: 'sheets', note: '12 frames · 96×96 · 6×2 roadblock, barrier, ramp, rings, turret', alphaBackdrop: true, badge: 'V2.0' },
  { title: 'Spire Ascent Sky-Bikes (12f)', path: '../assets/sprites/vertical-bikes.png', group: 'sheets', note: '12 frames · 64×64 · 4×3 top-down Danny / Brian / Arin skiffs', alphaBackdrop: true, badge: 'V2.1' },
  { title: 'Spire Ascent Hazards & Golem (10f)', path: '../assets/sprites/vertical-hazards.png', group: 'sheets', note: '10 frames · 96×96 · 5×2 pillar, lightning, wind pad, orbs, gargoyle, Golem', alphaBackdrop: true, badge: 'V2.1' },
  { title: 'World Props Sheet', path: '../assets/sprites/props.png', group: 'sheets', note: '17 frames · 72×96 · footAnchorY 88', alphaBackdrop: true },
  { title: 'Pickups & Items Sheet', path: '../assets/sprites/items.png', group: 'sheets', note: '13 frames · 36×36 · food, score, weapons', alphaBackdrop: true },
  { title: 'Held Weapons (Fist Grip)', path: '../assets/sprites/held-weapons.png', group: 'sheets', note: '7 frames · 60×60 · grip (12, 48)', alphaBackdrop: true },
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

// 56-frame 8x7 HD Hero layout (960x840) — auto-detected when img.naturalHeight >= 840
const HERO_V2_WALK_FRAMES: readonly number[] = HERO_V2_FRAMES.walk;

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

// Extended 16-frame 4x4 Boss layout (0..7 preserved, 8..13 smooth 6-frame walk, 14 guard, 15 battle roar)
const BOSS_EXTENDED_STUDIO_ANIMS: Record<string, readonly number[]> = {
  walk: [8, 9, 10, 11, 12, 13],
  idle: [0],
  attack1: [4],
  attack2: [5],
  guard: [14],
  roar: [15],
  hurt: [6],
  knockdown: [7]
};

const BOSS_EXTENDED_STUDIO_LABELS: Record<string, string> = {
  walk: 'walk 6f',
  idle: 'idle',
  attack1: 'attack1',
  attack2: 'attack2',
  guard: 'guard',
  roar: 'roar',
  hurt: 'hurt',
  knockdown: 'knockdown'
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
    // All 3 playable heroes (Danny, Brian, Arin) now ship 56-frame 960x840 HD sheets!
    return {
      id: brief.id,
      name: brief.name,
      category: 'hero',
      roleLabel: brief.roleLabel,
      worldTag: `${brief.worldTag} · 56f HD Sheet`,
      textureKey: fighterDef?.textureKey ?? brief.textureKey,
      frameWidth: HERO_HD_SHEET.frameWidth,
      frameHeight: HERO_HD_SHEET.frameHeight,
      footAnchorY: HERO_HD_SHEET.footAnchorY,
      cols: HERO_HD_SHEET.cols,
      rows: HERO_HD_SHEET.rows,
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
      animations: HERO_V2_STUDIO_ANIMS,
      animLabels: HERO_V2_STUDIO_LABELS
    };
  }

  if (brief.category === 'biker') {
    const heightPx = brief.targetHeightPx || 88;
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

  // Derive enemies & bosses directly from ENEMY_DEFS + ENTITY_SIZE_PROFILES (single source of truth)
  const enemyKey = (brief.enemyType ?? brief.id) as EnemyType;
  const enemyDef = ENEMY_DEFS[enemyKey];
  const prof = resolveEntitySize(
    enemyDef ?? {
      sizeClass: brief.sizeClass,
      isBoss: brief.category === 'boss'
    }
  );
  const targetHeightPx = enemyDef?.sizeOverride?.targetHeightPx ?? brief.targetHeightPx ?? prof.targetHeightPx;
  return {
    id: brief.id,
    name: brief.name,
    category: brief.category,
    roleLabel: brief.roleLabel,
    worldTag: brief.worldTag,
    textureKey: enemyDef?.textureKey ?? brief.textureKey,
    frameWidth: prof.frameWidth,
    frameHeight: prof.frameHeight,
    footAnchorY: prof.footAnchorY,
    cols: 4,
    rows: 2,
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
    animations: ENEMY_FRAMES
  };
}

const WORLD_SHOWCASE_SPECS: ResolvedSpriteSpec[] = [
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
  if (animName === 'walk' && frameCount >= 10) return 65;
  if (animName === 'walk' && frameCount >= 6) return 95;
  if (animName === 'sprint') return 64;
  if (animName === 'dodge') return 65;
  if (animName === 'idle' && frameCount >= 3) return 185;
  if (animName === 'jump' && frameCount >= 4) return 155;
  if (animName === 'back_attack') return 85;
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

interface HeroWeaponPose {
  socket: FistSocket;
  angleDeg: number;
  showWeapon: boolean;
}

type ExtendedHeroWeaponSockets = HeroWeaponSockets & {
  sprintFrames?: FistSocket[];
  weaponMid?: FistSocket;
};

/**
 * Resolves exact Hero fist socket & weapon rotation across both 32-frame v1.2
 * and 56-frame v2.0 HD sheets (10f walk [0..7, 29, 30], 6f sprint [34..39],
 * 4f dodge [40..43], smeared combos, weapon_mid [46], and back_attack [51]).
 */
function resolveHeroWeaponPose(
  heroId: FighterId,
  activeAnim: string,
  frameIdx: number,
  stepInAnim: number,
  isHdHero = false
): HeroWeaponPose | null {
  const socks = WEAPON_SOCKETS[heroId] as ExtendedHeroWeaponSockets | undefined;
  if (!socks) return null;

  const windup = socks.weaponWindup ?? { x: socks.idle.x - 10, y: socks.idle.y + 8 };
  const cleave = socks.weaponCleave ?? { x: socks.cross.x + 8, y: socks.cross.y - 2 };
  const weaponMid = socks.weaponMid ?? {
    x: Math.round((windup.x + cleave.x) / 2),
    y: Math.round((windup.y + cleave.y) / 2)
  };

  // Hide held weapon on knockdown, throw, specials, and dodge roll (matching Fighter.ts)
  if (
    frameIdx === 24 ||
    frameIdx === 25 ||
    frameIdx === 26 ||
    frameIdx === 27 ||
    frameIdx === 47 ||
    frameIdx === 53 ||
    frameIdx === 54 ||
    (frameIdx >= 40 && frameIdx <= 43)
  ) {
    return { socket: socks.idle, angleDeg: -26, showWeapon: false };
  }

  // Walk cycle: 10f HD ([0..7, 29, 30]) or 8f classic ([0..7])
  const walkFramesList: readonly number[] = isHdHero ? HERO_V2_WALK_FRAMES : HERO_FRAMES.walk;
  const walkPos = walkFramesList.indexOf(frameIdx);
  if (walkPos !== -1) {
    const wf = socks.walkFrames;
    const walkSock =
      wf && wf.length > 0 ? (wf[walkPos] ?? wf[walkPos % wf.length] ?? socks.walk) : socks.walk;
    const cycleLen = walkFramesList.length;
    const angleDeg = -24 + Math.sin((walkPos / cycleLen) * Math.PI * 2) * 7;
    return { socket: walkSock, angleDeg, showWeapon: true };
  }

  // Sprint cycle (34..39): 6-frame forward-leaning sprint (with sprintFrames -> blitz fallback)
  if (frameIdx >= 34 && frameIdx <= 39) {
    const sprintIdx = frameIdx - 34;
    const sf = socks.sprintFrames;
    const sprintSock =
      sf && sf.length > 0 ? (sf[sprintIdx] ?? sf[sprintIdx % sf.length] ?? socks.blitz) : socks.blitz;
    const angleDeg =
      activeAnim === 'weapon_blitz' || activeAnim === 'blitz'
        ? -18 + sprintIdx * 6
        : -32 + Math.sin((sprintIdx / 6) * Math.PI * 2) * 8;
    return { socket: sprintSock, angleDeg, showWeapon: true };
  }

  // Idle frames (8, 9, 10, 31)
  if ((frameIdx >= 8 && frameIdx <= 10) || frameIdx === 31) {
    return { socket: socks.idle, angleDeg: -26, showWeapon: true };
  }

  // Jump frames (32 takeoff, 11 rise, 33 apex, 12 fall, 13 jump_kick)
  if (frameIdx === 32) {
    return { socket: socks.idle, angleDeg: -34, showWeapon: true };
  }
  if (frameIdx === 11 || frameIdx === 12 || frameIdx === 13 || frameIdx === 33) {
    const angleDeg = activeAnim === 'weapon_jump' ? -95 : frameIdx === 33 ? -54 : -48;
    const sock = activeAnim === 'weapon_jump' ? windup : socks.jump;
    return { socket: sock, angleDeg, showWeapon: true };
  }
  if (frameIdx === 14) {
    return { socket: { x: socks.walk.x + 2, y: Math.max(24, socks.walk.y - 14) }, angleDeg: 24, showWeapon: true };
  }
  if (frameIdx === 15 || frameIdx === 52) {
    return { socket: socks.idle, angleDeg: frameIdx === 52 ? -48 : -42, showWeapon: true };
  }

  // Row 2 (16..23) & Row 5/6 HD combat breakdowns (44..51)
  if (frameIdx === 16) {
    if (activeAnim === 'weapon_blitz' || activeAnim === 'blitz') {
      return { socket: socks.jab, angleDeg: -38, showWeapon: true };
    }
    return { socket: socks.idle, angleDeg: -36, showWeapon: true };
  }
  if (frameIdx === 17) {
    if (activeAnim === 'weapon_throw') {
      return { socket: socks.jab, angleDeg: 32, showWeapon: true };
    }
    if (activeAnim === 'weapon_swing_2') {
      return { socket: socks.jab, angleDeg: 4, showWeapon: true };
    }
    return { socket: socks.jab, angleDeg: 42, showWeapon: true };
  }
  if (frameIdx === 18) {
    if (activeAnim === 'weapon_swing_2') {
      return { socket: socks.cross, angleDeg: 4, showWeapon: true };
    }
    return { socket: socks.cross, angleDeg: 46, showWeapon: true };
  }
  if (frameIdx === 19) {
    return { socket: windup, angleDeg: activeAnim === 'weapon_swing_3' ? -110 : -92, showWeapon: true };
  }
  if (frameIdx === 20) {
    return { socket: socks.cross, angleDeg: 72, showWeapon: true };
  }
  if (frameIdx === 21) {
    return { socket: socks.blitz, angleDeg: 46, showWeapon: true };
  }
  if (frameIdx === 22) {
    if (activeAnim === 'weapon_throw') {
      return { socket: windup, angleDeg: -115, showWeapon: true };
    }
    if (activeAnim === 'weapon_swing_2') {
      return { socket: windup, angleDeg: -74, showWeapon: true };
    }
    if (activeAnim === 'weapon_swing_3') {
      return { socket: windup, angleDeg: -130, showWeapon: true };
    }
    return { socket: windup, angleDeg: -82, showWeapon: true };
  }
  if (frameIdx === 23) {
    if (activeAnim === 'weapon_swing_2') {
      return { socket: cleave, angleDeg: 78, showWeapon: true };
    }
    if (activeAnim === 'weapon_swing_3') {
      return { socket: cleave, angleDeg: stepInAnim >= 3 ? 88 : 102, showWeapon: true };
    }
    if (activeAnim === 'weapon_jump') {
      return { socket: cleave, angleDeg: 80, showWeapon: true };
    }
    return { socket: cleave, angleDeg: 76, showWeapon: true };
  }
  if (frameIdx === 44) {
    return { socket: weaponMid, angleDeg: 14, showWeapon: true };
  }
  if (frameIdx === 45) {
    return { socket: cleave, angleDeg: 86, showWeapon: true };
  }
  if (frameIdx === 46) {
    const angleDeg =
      activeAnim === 'weapon_throw' ? -24 : activeAnim === 'weapon_jump' ? 18 : 12;
    return { socket: weaponMid, angleDeg, showWeapon: true };
  }
  if (frameIdx === 48) {
    return { socket: socks.jab, angleDeg: 16, showWeapon: true };
  }
  if (frameIdx === 49) {
    return {
      socket: socks.idle,
      angleDeg: activeAnim.startsWith('weapon_swing') ? -42 : -22,
      showWeapon: true
    };
  }
  if (frameIdx === 50) {
    return { socket: socks.cross, angleDeg: 20, showWeapon: true };
  }
  if (frameIdx === 51) {
    return { socket: { x: -socks.jab.x, y: socks.jab.y }, angleDeg: -148, showWeapon: true };
  }

  // Victory (28, 55)
  return { socket: socks.idle, angleDeg: -58, showWeapon: true };
}

function drawHeldWeaponAtSocket(
  ctx: CanvasRenderingContext2D,
  heldWeaponsImg: HTMLImageElement,
  weapon: WeaponType,
  sx: number,
  sy: number,
  angleDeg: number
): void {
  if (!heldWeaponsImg.complete || heldWeaponsImg.naturalWidth <= 0) return;
  const col = HELD_WEAPON_FRAMES[weapon];
  const cellW = heldWeaponsImg.naturalWidth / HELD_WEAPONS_SHEET.cols;
  const cellH = heldWeaponsImg.naturalHeight;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate((angleDeg * Math.PI) / 180);
  ctx.drawImage(
    heldWeaponsImg,
    col * cellW,
    0,
    cellW,
    cellH,
    -HELD_WEAPONS_SHEET.gripX,
    -HELD_WEAPONS_SHEET.gripY,
    HELD_WEAPONS_SHEET.frameWidth,
    HELD_WEAPONS_SHEET.frameHeight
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
  hdHeroDetected: boolean;
  extendedBossDetected: boolean;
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
  const scaleCanvas = document.getElementById('scale-comparison-canvas') as HTMLCanvasElement;
  const scaleCtx = scaleCanvas.getContext('2d')!;
  const scaleZoomBtn = document.getElementById('scale-strip-zoom') as HTMLButtonElement;

  // Populate Held Weapon live selector from HELD_WEAPON_FRAMES + ITEM_DEFS
  for (const weaponKey of Object.keys(HELD_WEAPON_FRAMES) as WeaponType[]) {
    const def = ITEM_DEFS[weaponKey];
    const opt = document.createElement('option');
    opt.value = weaponKey;
    opt.textContent = `${def.label} (${weaponKey})`;
    heldWeaponSel.appendChild(opt);
  }

  // Populate Sandbox Stage selector from WORLDS (shared with Tab 2 parallax previewer)
  const sandboxStageMap = populateStageSelect(sandboxStageSel);

  let playing = !isReducedMotion();
  let speed = 1;
  let zoom = 2;
  let scaleStripZoom = 2;
  let selectedWeapon: WeaponType | '' = '';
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

  const syncScaleCanvasSize = () => {
    scaleCanvas.style.width = `${scaleCanvas.width * scaleStripZoom}px`;
    scaleCanvas.style.height = `${scaleCanvas.height * scaleStripZoom}px`;
    scaleZoomBtn.textContent = `SCALE: ${scaleStripZoom}x`;
    scaleZoomBtn.setAttribute('aria-pressed', String(scaleStripZoom === 2));
  };
  syncScaleCanvasSize();

  const syncCanvasSize = (card: AnimatedCard) => {
    const { frameWidth, frameHeight } = card.spec;
    const effectiveZoom = frameWidth <= 64 ? Math.max(zoom, 2) : zoom;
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

  for (const spec of allSpecs) {
    const el = document.createElement('article');
    el.className = 'char-card';
    el.dataset.category = spec.category;
    const initHdHero = spec.category === 'hero' && spec.rows >= HERO_HD_SHEET.rows;
    if (initHdHero) {
      el.dataset.hd = 'true';
    }

    const tagClass = `tag--${spec.category}`;
    const sizeBadgeClass = `size-badge--${spec.sizeBadgeKind}`;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const img = new Image();

    el.innerHTML = `
      <div class="char-head">
        <div>
          <h3>${spec.name}</h3>
          <p class="char-meta">${spec.roleLabel} · ${spec.worldTag}</p>
        </div>
        <div class="char-head-tags">
          ${initHdHero ? '<span class="tag tag--hd">56F HD</span>' : ''}
          <span class="tag ${tagClass}">${spec.category}</span>
          <span class="size-badge ${sizeBadgeClass}">${spec.sizeBadgeLabel}</span>
        </div>
      </div>
      <div class="char-stage"></div>
      <div class="anim-pills"></div>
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
      hdHeroDetected: initHdHero,
      extendedBossDetected: false,
      frameReadout,
      metaEl,
      pillsWrap,
      el
    };
    syncCanvasSize(card);
    rebuildAnimPills(card);

    // Verify 56-frame 8x7 HD Hero sheet (960x840) on load (with graceful 32f fallback for future WIP heroes)
    const detectHdHeroSheet = () => {
      if (spec.category !== 'hero' || !img.complete || img.naturalHeight <= 0) {
        return;
      }
      const isActualHd = img.naturalHeight >= HERO_HD_SHEET.frameHeight * HERO_HD_SHEET.rows;
      if (!isActualHd && card.hdHeroDetected) {
        card.hdHeroDetected = false;
        delete card.el.dataset.hd;
        spec.rows = HERO_SHEET.rows;
        spec.animations = HERO_STUDIO_ANIMS;
        spec.animLabels = HERO_STUDIO_LABELS;
        const baseWorldTag = spec.worldTag.replace(/\s*·\s*\d+f\s*(HD\s*)?Sheet$/i, '');
        spec.worldTag = `${baseWorldTag} · 32f Sheet`;
        card.metaEl.textContent = `${spec.roleLabel} · ${spec.worldTag}`;
        card.el.querySelector('.tag--hd')?.remove();
        if (!(card.activeAnim in spec.animations)) {
          card.activeAnim = 'walk';
          card.animStep = 0;
        }
        rebuildAnimPills(card);
        return;
      }
      if (!isActualHd || card.hdHeroDetected) {
        return;
      }
      card.hdHeroDetected = true;
      card.el.dataset.hd = 'true';
      spec.rows = HERO_HD_SHEET.rows;
      spec.animations = HERO_V2_STUDIO_ANIMS;
      spec.animLabels = HERO_V2_STUDIO_LABELS;
      spec.defaultAnim = 'walk';
      const baseWorldTag = spec.worldTag.replace(/\s*·\s*\d+f\s*(HD\s*)?Sheet$/i, '');
      spec.worldTag = `${baseWorldTag} · 56f HD Sheet`;
      card.metaEl.textContent = `${spec.roleLabel} · ${spec.worldTag}`;
      if (!card.el.querySelector('.tag--hd')) {
        const tagsWrap = card.el.querySelector('.char-head-tags');
        if (tagsWrap) {
          const hdTag = document.createElement('span');
          hdTag.className = 'tag tag--hd';
          hdTag.textContent = '56F HD';
          tagsWrap.insertBefore(hdTag, tagsWrap.firstChild);
        }
      }
      if (!card.userPickedAnim || !(card.activeAnim in spec.animations)) {
        card.activeAnim = 'walk';
        card.animStep = 0;
        card.animAccumMs = 0;
      }
      rebuildAnimPills(card);
    };

    // Auto-detect 16-frame 4x4 Boss sheets (naturalHeight >= frameHeight * 4) -> walk 6f + guard + roar
    const detectExtendedBossSheet = () => {
      if (
        card.extendedBossDetected ||
        spec.category !== 'boss' ||
        !img.complete ||
        img.naturalHeight < spec.frameHeight * 4
      ) {
        return;
      }
      card.extendedBossDetected = true;
      spec.rows = 4;
      spec.animations = BOSS_EXTENDED_STUDIO_ANIMS;
      spec.animLabels = BOSS_EXTENDED_STUDIO_LABELS;
      spec.defaultAnim = 'walk';
      card.metaEl.textContent = `${spec.roleLabel} · ${spec.worldTag} · 16f Sheet`;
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
      detectHdHeroSheet();
      detectExtendedBossSheet();
      markCharDirty();
    });
    img.src = spriteRelSrc;
    if (img.complete && img.naturalWidth > 0) {
      recordRuntimeTextureDims(spriteRelSrc, img.naturalWidth, img.naturalHeight);
      detectHdHeroSheet();
      detectExtendedBossSheet();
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
    selectedWeapon = (heldWeaponSel.value as WeaponType | '') || '';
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
  softContoursBtn.addEventListener('click', () => {
    featureFlags.toggle('softTintedOutlines');
  });
  modernColorBtn.addEventListener('click', () => {
    featureFlags.toggle('modernColorDepth');
  });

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

  // 1:1 Scale Comparison Renderer (Danny vs Baki vs Conehead vs Yujiro vs Colossus)
  const renderScaleComparison = () => {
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
      scaleCtx.save();
      if (card.flipX) {
        scaleCtx.translate(entry.cx * 2, 0);
        scaleCtx.scale(-1, 1);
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
      if (spec.category === 'hero' && selectedWeapon) {
        const pose = resolveHeroWeaponPose(
          spec.id as FighterId,
          card.activeAnim,
          frameIdx,
          stepInAnim,
          card.hdHeroDetected
        );
        if (pose && pose.showWeapon) {
          drawHeldWeaponAtSocket(
            scaleCtx,
            heldWeaponsImg,
            selectedWeapon,
            Math.round(entry.cx + pose.socket.x),
            Math.round(baselineY - pose.socket.y),
            pose.angleDeg
          );
        }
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

      const heroPose =
        spec.category === 'hero'
          ? resolveHeroWeaponPose(
              spec.id as FighterId,
              card.activeAnim,
              frameIdx,
              stepInAnim,
              card.hdHeroDetected
            )
          : null;

      ctx.save();
      if (card.flipX) {
        ctx.translate(cw, 0);
        ctx.scale(-1, 1);
      }

      const drawn = drawSheetFrameSafe(ctx, img, spec.cols, cw, ch, frameIdx, 0, 0, cw, ch);

      // Live Held Weapon anchored at (12, 48) onto the Hero's fist socket
      if (spec.category === 'hero' && selectedWeapon && heroPose && heroPose.showWeapon) {
        const sx = Math.round(cw / 2 + heroPose.socket.x);
        const sy = Math.round(spec.footAnchorY - heroPose.socket.y);
        drawHeldWeaponAtSocket(ctx, heldWeaponsImg, selectedWeapon, sx, sy, heroPose.angleDeg);
      }

      if (showSockets) {
        if (spec.category === 'hero' && heroPose) {
          const sx = Math.round(cw / 2 + heroPose.socket.x);
          const sy = Math.round(spec.footAnchorY - heroPose.socket.y);
          ctx.strokeStyle = '#3be07e';
          ctx.beginPath();
          ctx.moveTo(sx - 5, sy);
          ctx.lineTo(sx + 5, sy);
          ctx.moveTo(sx, sy - 5);
          ctx.lineTo(sx, sy + 5);
          ctx.stroke();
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
        showSockets && heroPose ? ` · fist(${heroPose.socket.x},${heroPose.socket.y})` : '';
      card.frameReadout.textContent = `${dimNote} · ${card.activeAnim} [${stepInAnim + 1}/${frames.length} · #${frameIdx}]${sockNote}`;
    }

    renderScaleComparison();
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
      const hdTag = isV2Hero ? ' HD' : '';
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

  // Live 3-frame animated portrait showcase bar (3 Heroes + 5 Bosses + Elder Corvid)
  type PortraitMoodFrame = 0 | 1 | 2;
  type PortraitGlobalMood = 'auto' | PortraitMoodFrame;

  interface PortraitShowcaseDef {
    id: string;
    name: string;
    role: 'hero' | 'boss' | 'npc';
    roleBadge: string;
    animPath: string;
    fallbackPath: string;
    moodLabels: readonly [string, string, string];
  }

  const PORTRAIT_SHOWCASE_DEFS: readonly PortraitShowcaseDef[] = [
    {
      id: 'danny',
      name: 'DANNY SEXBANG',
      role: 'hero',
      roleBadge: 'HERO',
      animPath: '../assets/art/portrait-danny-anim.png',
      fallbackPath: '../assets/art/portrait-danny.png',
      moodLabels: ['NEUTRAL', 'BLINK / TALK', 'BATTLE SHOUT']
    },
    {
      id: 'brian',
      name: 'NINJA BRIAN',
      role: 'hero',
      roleBadge: 'HERO',
      animPath: '../assets/art/portrait-brian-anim.png',
      fallbackPath: '../assets/art/portrait-brian.png',
      moodLabels: ['NEUTRAL', 'GLARE / TALK', 'BATTLE SHOUT']
    },
    {
      id: 'arin',
      name: 'ARIN HANSON',
      role: 'hero',
      roleBadge: 'HERO',
      animPath: '../assets/art/portrait-arin-anim.png',
      fallbackPath: '../assets/art/portrait-arin.png',
      moodLabels: ['NEUTRAL', 'TALK', 'GRUMP RAGE']
    },
    {
      id: 'boss-conehead',
      name: 'LORD CONEHEAD',
      role: 'boss',
      roleBadge: 'W1 BOSS',
      animPath: '../assets/art/portrait-boss-conehead-anim.png',
      fallbackPath: '../assets/art/portrait-boss_cone.png',
      moodLabels: ['STOIC GLARE', 'SMUG TALK', 'CONE LIGHTNING ROAR']
    },
    {
      id: 'boss-sven',
      name: 'SVEN GATEKEEPER',
      role: 'boss',
      roleBadge: 'W2-1 BOSS',
      animPath: '../assets/art/portrait-boss-sven-anim.png',
      fallbackPath: '../assets/art/portrait-boss_sven.png',
      moodLabels: ['DEADPAN STARE', 'STERN TALK', 'CLUB STROBE ROAR']
    },
    {
      id: 'boss-baki',
      name: 'BAKI HANMA',
      role: 'boss',
      roleBadge: 'W2 BOSS',
      animPath: '../assets/art/portrait-boss-baki-anim.png',
      fallbackPath: '../assets/art/portrait-boss_baki.png',
      moodLabels: ['FIERCE STARE', 'MARTIAL SMIRK', 'DEMON-BRAIN ROAR']
    },
    {
      id: 'boss-yujiro',
      name: 'YUJIRO HANMA',
      role: 'boss',
      roleBadge: 'W2-3 BOSS',
      animPath: '../assets/art/portrait-boss-yujiro-anim.png',
      fallbackPath: '../assets/art/portrait-boss_yujiro.png',
      moodLabels: ['OGRE GRIN', 'MOCKING TALK', 'CRIMSON OGRE ROAR']
    },
    {
      id: 'boss-jk',
      name: 'J.K. SCOWLING',
      role: 'boss',
      roleBadge: 'FINAL BOSS',
      animPath: '../assets/art/portrait-boss-jk-anim.png',
      fallbackPath: '../assets/art/portrait-jk.png',
      moodLabels: ['HAUGHTY SCOWL', 'SNEER TALK', 'ARCANE VIOLET ROAR']
    },
    {
      id: 'corvid-elder',
      name: 'ELDER CORVID',
      role: 'npc',
      roleBadge: 'SANCTUARY',
      animPath: '../assets/art/portrait-corvid-elder-anim.png',
      fallbackPath: '../assets/art/portrait-corvid_elder.png',
      moodLabels: ['SERENE GAZE', 'SPEAKING BEAK', 'STARLIGHT PROPHECY']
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

  // Portrait Anti-Fidget Standard (#107): calm, deliberate 1.6s hold per mood (zero rapid strobing)
  const PORTRAIT_AUTO_HOLD_MS = 1600;
  const PORTRAIT_CYCLE: readonly PortraitMoodFrame[] = [0, 1, 0, 2];
  let globalPortraitMood: PortraitGlobalMood = 'auto';
  let portraitTick = 0;
  let portraitTimer: number | null = null;

  const resolveCardFrame = (card: PortraitPreviewCard): PortraitMoodFrame => {
    if (card.pinnedMood !== null) return card.pinnedMood;
    if (globalPortraitMood !== 'auto') return globalPortraitMood;
    return isReducedMotion() ? 0 : PORTRAIT_CYCLE[portraitTick];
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
        const cellW = animImg.naturalWidth / HERO_PORTRAIT_ANIM_SHEET.cols;
        const cellH = animImg.naturalHeight;
        ctx.drawImage(animImg, frameIdx * cellW, 0, cellW, cellH, 0, 0, canvas.width, canvas.height);
        labelEl.textContent = `${Math.round(cellW)}×${cellH} · F${frameIdx}: ${def.moodLabels[frameIdx]}`;
      } else if (fallbackImg.complete && fallbackImg.naturalWidth > 0) {
        ctx.drawImage(fallbackImg, 0, 0, canvas.width, canvas.height);
        labelEl.textContent = `${fallbackImg.naturalWidth}×${fallbackImg.naturalHeight} · Static (strip pending)`;
      }
    }
  };

  const syncPortraitTimer = () => {
    const portraitsVisible = activeArtFilter === 'all' || activeArtFilter === 'portraits';
    const anyFollowingAuto =
      globalPortraitMood === 'auto' && portraitPreviews.some((p) => p.pinnedMood === null);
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
          globalPortraitMood !== 'auto'
        ) {
          syncPortraitTimer();
          return;
        }
        portraitTick = (portraitTick + 1) % PORTRAIT_CYCLE.length;
        requestAnimationFrame(drawPortraitStripsOnce);
      }, PORTRAIT_AUTO_HOLD_MS);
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
        <span class="ctrl-label" id="portrait-mood-label">LIVE PORTRAIT SHOWCASE (9 STRIPS · CALM 1.6s AUTO-HOLD)</span>
        <div class="chip-row" id="portrait-global-moods" role="group" aria-labelledby="portrait-mood-label">
          <button type="button" class="chip is-active" data-mood="auto" aria-pressed="true">AUTO CYCLE (1.6s)</button>
          <button type="button" class="chip" data-mood="0" aria-pressed="false">NEUTRAL</button>
          <button type="button" class="chip" data-mood="1" aria-pressed="false">TALK</button>
          <button type="button" class="chip" data-mood="2" aria-pressed="false">ROAR</button>
        </div>
      `;
      const globalMoodWrap = moodToolbar.querySelector<HTMLElement>('#portrait-global-moods')!;
      globalMoodWrap.addEventListener('click', (e) => {
        const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
        if (!chip) return;
        const raw = chip.dataset.mood ?? 'auto';
        globalPortraitMood = raw === 'auto' ? 'auto' : (Number(raw) as PortraitMoodFrame);
        setChipGroupActive(globalMoodWrap, chip);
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
        canvas.setAttribute('aria-label', `${def.name} live animated portrait preview`);
        const ctx = canvas.getContext('2d')!;
        ctx.imageSmoothingEnabled = false;

        const animImg = new Image();
        animImg.addEventListener('load', drawPortraitStripsOnce);
        animImg.src = def.animPath;
        const fallbackImg = new Image();
        fallbackImg.addEventListener('load', drawPortraitStripsOnce);
        fallbackImg.src = def.fallbackPath;

        const roleTagClass = def.role === 'hero' ? 'tag--hero' : def.role === 'boss' ? 'tag--boss' : 'tag--npc';
        const info = document.createElement('div');
        info.className = 'portrait-anim-info';
        info.innerHTML = `
          <div class="portrait-anim-head">
            <h3>${def.name}</h3>
            <span class="tag ${roleTagClass}">${def.roleBadge}</span>
          </div>
          <p class="portrait-frame-label">96×96 · 3-Frame Animated Portrait</p>
          <div class="portrait-card-moods" role="group" aria-label="${def.name} mood preview">
            <button type="button" class="portrait-mood-btn" data-mood="0" aria-pressed="true" aria-label="NEUTRAL — ${def.name}">NEUTRAL</button>
            <button type="button" class="portrait-mood-btn" data-mood="1" aria-pressed="false" aria-label="TALK — ${def.name}">TALK</button>
            <button type="button" class="portrait-mood-btn" data-mood="2" aria-pressed="false" aria-label="ROAR — ${def.name}">ROAR</button>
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

      // Compact Calm Portrait Talking Cadence (190ms) & BanterOverlay (192x50) Inspector
      interface BanterInspectorSample {
        label: string;
        trigger: string;
        speaker: string;
        portraitId: string;
        accentHex: string;
        text: string;
        mood: 0 | 1 | 2;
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
        { label: 'Danny Sexbang', trigger: 'portrait', speaker: 'DANNY', portraitId: 'danny', accentHex: '#3fa9f5', text: 'STRAIGHT UP THE SPIRE! BLAST THOSE GARGOYLES!', mood: 2 },
        { label: 'Ninja Brian (Silent)', trigger: 'portrait', speaker: 'BRIAN', portraitId: 'brian', accentHex: '#e63946', text: '... (DODGES EVERY LASER WITHOUT BLINKING.)', mood: 0 },
        { label: 'Arin Hanson', trigger: 'portrait', speaker: 'ARIN', portraitId: 'arin', accentHex: '#f59e0b', text: 'WHO IS THE VIDEO GAME BOY?! I AM!', mood: 2 },
        { label: 'Lord Conehead', trigger: 'portrait', speaker: 'LORD CONEHEAD', portraitId: 'boss-conehead', accentHex: '#f97316', text: 'NAE ROCKSTAR PASSES THIS PIER! DUKE STREET!', mood: 2 },
        { label: 'Sven Gatekeeper', trigger: 'portrait', speaker: 'SVEN', portraitId: 'boss-sven', accentHex: '#38bdf8', text: 'HEUTE LEIDER NICHT. NO CAPES ON THE FLOOR.', mood: 0 },
        { label: 'Baki Hanma', trigger: 'portrait', speaker: 'BAKI HANMA', portraitId: 'boss-baki', accentHex: '#ef4444', text: 'SHOW ME IF YOU CAN EVEN TOUCH MY SHADOW!', mood: 2 },
        { label: 'Yujiro Hanma', trigger: 'portrait', speaker: 'YUJIRO HANMA', portraitId: 'boss-yujiro', accentHex: '#dc2626', text: 'KUKUKU... MY DEMON BACK WAS STILL ASLEEP!', mood: 2 },
        { label: 'J.K. Scowling', trigger: 'portrait', speaker: 'J.K. SCOWLING', portraitId: 'boss-jk', accentHex: '#c084fc', text: 'NOW MEET MY FINAL DRAFT! RETCON METEORS!', mood: 2 },
        { label: 'Elder Corvid', trigger: 'portrait', speaker: 'ELDER CORVID', portraitId: 'corvid-elder', accentHex: '#a855f7', text: 'WE NEVER FORGET A LOYAL FRIEND OR GIFT!', mood: 1 }
      ];

      const banterToSample = (b: BanterEntry): BanterInspectorSample => ({
        label: `${b.trigger} · ${b.id}`,
        trigger: b.trigger,
        speaker: b.speaker,
        portraitId: PORTRAIT_KEY_TO_SHOWCASE_ID[b.portraitKey] ?? 'danny',
        accentHex: `#${b.accentColor.toString(16).padStart(6, '0')}`,
        text: b.text,
        mood: b.mood ?? 1,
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
              BANTER OVERLAY (192×50) &amp; CALM 190ms PORTRAIT CADENCE INSPECTOR
            </h3>
            <p class="studio-subtitle">
              Inspect all 52 IN_STAGE_BANTER triggers or all 9 stabilized portraits with exact 190ms syllable dwell (0 strobe)
            </p>
          </div>
          <div class="controls-row">
            <label class="ctrl-label" for="banter-filter-select">
              POOL
              <select id="banter-filter-select"></select>
            </label>
            <button type="button" class="studio-btn" id="banter-prev-btn">PREV</button>
            <button type="button" class="studio-btn" id="banter-next-btn">NEXT</button>
            <button type="button" class="studio-btn studio-btn--primary" id="banter-replay-btn">REPLAY 190ms</button>
          </div>
        </div>
        <div class="banter-inspector-body">
          <div class="banter-canvas-wrap">
            <canvas id="banter-overlay-canvas" width="192" height="50" aria-label="192 by 50 BanterOverlay live preview"></canvas>
          </div>
          <div class="banter-meta-col">
            <div class="controls-row">
              <span class="tag tag--new" id="banter-roi-badge">outROI_MAD=0.00</span>
              <span class="tag tag--steps" id="banter-cadence-badge">CADENCE: 190ms · F0</span>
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
        else if (trig === 'portraits9') opt.textContent = 'All 9 Stabilized Portraits';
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
      const bCadenceBadge = inspector.querySelector<HTMLElement>('#banter-cadence-badge')!;
      const bLenBadge = inspector.querySelector<HTMLElement>('#banter-len-badge')!;
      const bAsciiBadge = inspector.querySelector<HTMLElement>('#banter-ascii-badge')!;
      const bIdxBadge = inspector.querySelector<HTMLElement>('#banter-idx-badge')!;
      const bLineReadout = inspector.querySelector<HTMLElement>('#banter-line-readout')!;

      const previewById = new Map<string, PortraitPreviewCard>();
      for (const p of portraitPreviews) previewById.set(p.def.id, p);

      let bPool: BanterInspectorSample[] = IN_STAGE_BANTER.map(banterToSample);
      let bIdx = 0;
      let bFrame: PortraitMoodFrame = 0;
      let bBurstTimer: number | null = null;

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

        if (pCard && pCard.animImg.complete && pCard.animImg.naturalWidth > 0) {
          const cellW = pCard.animImg.naturalWidth / HERO_PORTRAIT_ANIM_SHEET.cols;
          const cellH = pCard.animImg.naturalHeight;
          bCtx.drawImage(pCard.animImg, bFrame * cellW, 0, cellW, cellH, 4, 9, 32, 32);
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
        bCadenceBadge.textContent = isSilent
          ? `SILENT (...) · F${bFrame} LOCK`
          : `CADENCE: 190ms · F${bFrame}`;
        bLenBadge.textContent = `${len}/46 CHARS`;
        bLenBadge.className = `tag ${len <= 46 ? 'tag--new' : 'tag--boss'}`;
        bAsciiBadge.textContent = asciiOk ? 'ASCII 32..126 OK' : 'NON-ASCII FAIL';
        bAsciiBadge.className = `tag ${asciiOk ? 'tag--v21' : 'tag--boss'}`;
        bIdxBadge.textContent = `${bIdx + 1} / ${bPool.length}`;
        const prioNote = sample.priority ? ' · PRIORITY' : '';
        bLineReadout.textContent = `[${sample.label}${prioNote}] ${sample.speaker}: "${sample.text}"`;
      };

      const stopBanterBurst = () => {
        if (bBurstTimer !== null) {
          window.clearInterval(bBurstTimer);
          bBurstTimer = null;
        }
      };

      const startBanterBurst = () => {
        stopBanterBurst();
        const sample = bPool[bIdx];
        if (!sample) return;
        const isSilent = sample.text.trimStart().startsWith('...');
        const restFrame: PortraitMoodFrame = sample.mood === 2 && !isSilent ? 2 : 0;
        if (isSilent || isReducedMotion()) {
          bFrame = restFrame;
          drawBanterOverlay();
          return;
        }
        // Mirrors BanterOverlay.ts: start on f1, step [0, 1, restFrame] every 190ms
        bFrame = 1;
        drawBanterOverlay();
        const seq: PortraitMoodFrame[] = [0, 1, restFrame];
        let step = 0;
        bBurstTimer = window.setInterval(() => {
          if (activeTabId !== 'tab-screens' || !isDocumentVisible()) {
            stopBanterBurst();
            return;
          }
          bFrame = seq[Math.min(step++, seq.length - 1)];
          drawBanterOverlay();
          if (step >= seq.length) {
            stopBanterBurst();
          }
        }, 190);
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
// Tab 3: Music & SFX Jukebox (Metal Slug Band Engine v2.1 · 21 Tracks · 60 SFX)
// ---------------------------------------------------------------------------

const V21_TRACKS = new Set<string>(['spire_ascent', 'colossus_arena']);
const V2_TRACKS = new Set<string>(['rift_highway', 'banter_groove']);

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

function initAudioTab(): void {
  const deck = document.getElementById('jukebox-deck')!;
  const kickerEl = document.getElementById('audio-engine-kicker')!;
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

  const maxBars = MUSIC_TRACK_CATALOG.reduce((m, t) => Math.max(m, t.bars ?? 4), 4);
  const maxSteps = maxBars * 16;

  trackHeading.textContent = `SOUNDTRACK (${MUSIC_TRACK_CATALOG.length} TRACKS)`;
  sfxHeading.textContent = `SFX SOUNDBOARD (${SFX_CATALOG.length})`;
  nowSub.textContent = `${MUSIC_TRACK_CATALOG.length} multi-section compositions (up to ${maxBars} bars / ${maxSteps} steps) · ${SFX_CATALOG.length} dual-mode SFX · zero external audio files`;

  let currentMixModern = featureFlags.isEnabled('modernAudioMix');
  let pauseMuffled = false;
  let combatIntensity: CombatIntensityLevel = fmSynth.getCombatIntensity();
  let audioRafId: number | null = null;
  let sfxTailUntilMs = 0;
  let lastReducedDrawMs = 0;

  const syncMixUi = (modern: boolean) => {
    currentMixModern = modern;
    deck.dataset.mix = modern ? 'modern' : 'classic';
    kickerEl.textContent = modern ? 'METAL SLUG BAND ENGINE v2.1' : 'CLASSIC 16-BIT YM2612 FM';
    mixPillEl.textContent = pauseMuffled
      ? '650Hz PAUSE MUFFLE · LIVE A/B'
      : modern
        ? 'STEREO LIVE BAND · LIVE A/B'
        : 'DRY MONO DAC · LIVE A/B';
    btnMixModern.setAttribute('aria-pressed', String(modern));
    btnMixClassic.setAttribute('aria-pressed', String(!modern));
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
    featureFlags.set('modernAudioMix', modern);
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

  featureFlags.subscribeKey('modernAudioMix', (enabled) => {
    fmSynth.setModernMix(enabled);
    syncMixUi(enabled);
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
        <span class="tag ${barsClass}">${bars} BARS</span>
        <span class="tag tag--steps">${steps} STEPS</span>
        <span class="tag tag--enemy">${t.bpm} BPM</span>
      </span>
    `;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.setModernMix(featureFlags.isEnabled('modernAudioMix'));
      fmSynth.setMusicVolume(Number(volSlider.value));
      fmSynth.setPausedMuffle(pauseMuffled);
      fmSynth.playTrack(t.id);
      syncCombatIntensityUi(fmSynth.getCombatIntensity());
      nowTitle.textContent = `PLAYING: ${t.title}`;
      nowSub.textContent = `${t.world} · ${t.bpm} BPM · ${bars} BARS / ${steps} STEPS · ${t.mood} (${t.id})`;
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

  // SFX category filter chips + all 60 SFX buttons automatically derived from SFX_CATALOG (incl. Racing)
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
    const isV21 = WAVE5_V21_SFX.has(sfx.id);
    const isV2 = WAVE4_V2_SFX.has(sfx.id);
    const isWave3 = WAVE3_SFX.has(sfx.id);
    const isWave2B = WAVE2B_SFX.has(sfx.id);
    const isNew = NEW_V12_SFX.has(sfx.id);
    const badgeHtml = isV21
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
    btn.className = `sfx-btn${isV21 || isV2 ? ' sfx-btn--v2' : isNew ? ' sfx-btn--new' : ''}`;
    btn.innerHTML = `
      <strong>${escapeHtml(sfx.label)}${badgeHtml}</strong>
      <small>${escapeHtml(sfx.category)} · ${escapeHtml(sfx.id)}</small>
    `;
    btn.addEventListener('click', () => {
      fmSynth.unlock();
      fmSynth.setMuted(false);
      fmSynth.setModernMix(featureFlags.isEnabled('modernAudioMix'));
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
    nowSub.textContent = `Select any of ${MUSIC_TRACK_CATALOG.length} tracks or ${SFX_CATALOG.length} SFX buttons to audition`;
    if (nowInspiration) {
      nowInspiration.textContent = '';
      nowInspiration.hidden = true;
    }
    syncActiveRow();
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
// Tab 5: Feature Flags Control Panel (18 Flags · Pi Zero 2 W Preset · ?ff= Share)
// ---------------------------------------------------------------------------

const WAVE5_V21_FLAGS = new Set<FeatureFlagKey>(['bonusVerticalStage']);

const WAVE4_V2_FLAGS = new Set<FeatureFlagKey>([
  'bonusRaceStage',
  'inStageBanter',
  'teamAssist',
  'superMeterMode'
]);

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
    const isV21Flag = WAVE5_V21_FLAGS.has(meta.key);
    const isV2Flag = WAVE4_V2_FLAGS.has(meta.key);
    const verBadgeHtml = isV21Flag
      ? '<span class="tag tag--v21">V2.1</span>'
      : isV2Flag
        ? '<span class="tag tag--v2">V2.0</span>'
        : '';

    card.innerHTML = `
      <div class="flag-card-top">
        <div>
          <h3>${escapeHtml(meta.label)}</h3>
          <code class="flag-key">${escapeHtml(meta.key)}</code>
        </div>
        <label class="flag-switch-label" for="${switchId}">
          <span class="flag-state-text${enabled ? ' is-on' : ''}">${enabled ? 'ON' : 'OFF'}</span>
          <input
            type="checkbox"
            id="${switchId}"
            switch
            ${enabled ? 'checked' : ''}
            aria-label="Toggle ${escapeHtml(meta.label)}"
          />
        </label>
      </div>
      <p class="flag-desc">${escapeHtml(meta.description)}</p>
      <div class="flag-badges">
        <span class="tag tag--${meta.category}">${meta.category}</span>
        ${verBadgeHtml}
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

    const piPresetActive =
      featureFlags.isEnabled('piPerformanceMode') &&
      !featureFlags.isEnabled('dynamicHitZoom') &&
      !featureFlags.isEnabled('foregroundParallax');
    piPresetBtn.setAttribute('aria-pressed', String(piPresetActive));

    tabBadge.hidden = modifiedCount === 0;
    tabBadge.textContent = String(modifiedCount);

    const launchHref = buildGameHref('', true);
    launchLink.href = launchHref;
    const diffQs = featureFlags.toQueryString(false);
    queryPreview.textContent = diffQs
      ? `${diffQs} (${modifiedCount} modified from default)`
      : `${featureFlags.toQueryString(true)} (all defaults)`;

    syncVisualStylePreview();
    syncAllGameLinks();
  };

  syncFlagsUi();
  featureFlags.subscribe(() => syncFlagsUi());

  filterWrap.addEventListener('click', (e) => {
    const chip = (e.target as HTMLElement).closest<HTMLButtonElement>('.chip');
    if (!chip) return;
    const f = chip.dataset.filter ?? 'all';
    setChipGroupActive(filterWrap, chip);
    for (const { meta, card } of rows.values()) {
      card.style.display = f === 'all' || meta.category === f ? '' : 'none';
    }
  });

  piPresetBtn.addEventListener('click', () => {
    featureFlags.set('piPerformanceMode', true);
    featureFlags.set('dynamicHitZoom', false);
    featureFlags.set('foregroundParallax', false);
    statusEl.textContent =
      'Applied Pi Zero 2 W Preset (piPerformanceMode: ON, dynamicHitZoom: OFF, foregroundParallax: OFF).';
  });

  resetBtn.addEventListener('click', () => {
    featureFlags.resetAll();
    statusEl.textContent = `All ${FEATURE_FLAG_CATALOG.length} feature flags reset to defaults.`;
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
    audioPill.textContent = `${MUSIC_TRACK_CATALOG.length} TRACKS · ${SFX_CATALOG.length} SFX`;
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
      const isHd = dims.height >= HERO_HD_SHEET.frameHeight * HERO_HD_SHEET.rows;
      pill.textContent = isHd
        ? `${heroNames[hid]} 56F HD (${dims.width}×${dims.height})`
        : `${heroNames[hid]} 32F (${dims.width}×${dims.height})`;
      pill.className = `tag ${isHd ? 'tag--hd' : 'tag--boss'}`;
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
initFlagsTab();
initVramTelemetryStrip();
initArcadeRecordsCard();
syncAllGameLinks();
