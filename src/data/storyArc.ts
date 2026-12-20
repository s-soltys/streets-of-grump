import type { EnemyType, EntitySizeClass, RosterSlotId } from '../types/game';

export type StoryPhaseId = 'bound_by_force' | 'corvid_awakening' | 'hanma_respect';

export interface StoryPhaseModifier {
  id: StoryPhaseId;
  name: string;
  shortBadge: string;
  accentHex: string;
  description: string;
  damageMultiplier: number;
  speedMultiplier: number;
  specialHpCostMultiplier: number;
  swapCooldownMs: number;
  corvidAura: boolean;
  corvidSurgeFinisher: boolean;
}

export interface ComputedTeamModifiers {
  damageMultiplier: number;
  speedMultiplier: number;
  specialHpCostMultiplier: number;
  swapCooldownMs: number;
  corvidAura: boolean;
  corvidSurgeFinisher: boolean;
}

export interface StoryNodeDef {
  id: string;
  worldIndex: number;
  stageId?: string;
  order: number;
  title: string;
  subtitle: string;
  antagonist: string;
  summary: string;
  unlocksPhase?: StoryPhaseId;
  gameplayImpact: string;
  accentColor: string;
  studioLaunchQuery?: string;
  status: 'implemented' | 'planned';
}

export interface CharacterBrief {
  id: string;
  name: string;
  category: 'hero' | 'boss' | 'enemy' | 'biker' | 'npc';
  roleLabel: string;
  worldTag: string;
  textureKey: string;
  portraitKey?: string;
  sizeClass?: EntitySizeClass;
  frameWidth: number;
  frameHeight: number;
  footAnchorY: number;
  cols: number;
  rows: number;
  targetHeightPx: number;
  paletteHex: string[];
  appearanceBrief: string;
  promptAnchor: string;
  artStyleNote?: string;
  rosterSlot?: RosterSlotId;
  enemyType?: EnemyType;
  animations: Record<string, readonly number[]>;
}

export const STORY_PHASES: Record<StoryPhaseId, StoryPhaseModifier> = {
  bound_by_force: {
    id: 'bound_by_force',
    name: 'Bound by Strange Force',
    shortBadge: 'BOND',
    accentHex: '#3fa9f5',
    description:
      'Danny, Ninja Brian, and Arin share one tag-swappable fighting bond; benched allies recover slowly.',
    damageMultiplier: 1.0,
    speedMultiplier: 1.0,
    specialHpCostMultiplier: 1.0,
    swapCooldownMs: 1500,
    corvidAura: false,
    corvidSurgeFinisher: false
  },
  corvid_awakening: {
    id: 'corvid_awakening',
    name: 'Corvid Sanctuary Awakening',
    shortBadge: 'CORVID',
    accentHex: '#a855f7',
    description:
      'Blessed by the Berlin Corvid Council: glowing violet-gold aura, +15% damage, +12% speed, -25% Special HP cost, faster tag swaps, and piercing raven surge on finishers & specials.',
    damageMultiplier: 1.15,
    speedMultiplier: 1.12,
    specialHpCostMultiplier: 0.75,
    swapCooldownMs: 1100,
    corvidAura: true,
    corvidSurgeFinisher: true
  },
  hanma_respect: {
    id: 'hanma_respect',
    name: "Hanmas' \"Just Training\" Pass",
    shortBadge: 'HANMA',
    accentHex: '#ef4444',
    description:
      'Survived Baki and Yujiro Hanma inside Berlin\'s Underground Fight Dome (they claim they were totally just warming up).',
    damageMultiplier: 1.05,
    speedMultiplier: 1.0,
    specialHpCostMultiplier: 1.0,
    swapCooldownMs: 1100,
    corvidAura: false,
    corvidSurgeFinisher: false
  }
};

export function getTeamModifiers(activePhases: StoryPhaseId[]): ComputedTeamModifiers {
  let damageMultiplier = 1.0;
  let speedMultiplier = 1.0;
  let specialHpCostMultiplier = 1.0;
  let swapCooldownMs = 1500;
  let corvidAura = false;
  let corvidSurgeFinisher = false;

  for (const id of activePhases) {
    const mod = STORY_PHASES[id];
    if (!mod) continue;
    damageMultiplier *= mod.damageMultiplier;
    speedMultiplier *= mod.speedMultiplier;
    specialHpCostMultiplier *= mod.specialHpCostMultiplier;
    swapCooldownMs = Math.min(swapCooldownMs, mod.swapCooldownMs);
    if (mod.corvidAura) corvidAura = true;
    if (mod.corvidSurgeFinisher) corvidSurgeFinisher = true;
  }

  return {
    damageMultiplier,
    speedMultiplier,
    specialHpCostMultiplier,
    swapCooldownMs,
    corvidAura,
    corvidSurgeFinisher
  };
}

export const STORY_NODES: StoryNodeDef[] = [
  {
    id: 'glasgow_binding',
    worldIndex: 0,
    stageId: 'w1-1',
    order: 1,
    title: 'W1-1: Sauchiehall & Barras',
    subtitle: 'Bound Together in Glasgow',
    antagonist: 'Auld Jock',
    summary:
      'A strange binding force fuses Danny, Ninja Brian, and Arin into one tag-swappable crew. Their escape from grey Glasgow begins at Four Corners.',
    unlocksPhase: 'bound_by_force',
    gameplayImpact: 'Tag-swap unlocked across all 3 heroes with slow bench HP regen.',
    accentColor: '#3fa9f5',
    studioLaunchQuery: '?stage=w1-1',
    status: 'implemented'
  },
  {
    id: 'glasgow_subcrawl',
    worldIndex: 0,
    stageId: 'w1-2',
    order: 2,
    title: 'W1-2: Clockwork Subcrawl',
    subtitle: 'West End Express',
    antagonist: 'Subcrawl Crew & Seagull',
    summary:
      'Battle through the Clockwork Orange subway stops while fending off West End Goths and a food-stealing seagull.',
    gameplayImpact: 'Introduces explosive hazard drums and airborne seagull hazard.',
    accentColor: '#3fa9f5',
    studioLaunchQuery: '?stage=w1-2',
    status: 'implemented'
  },
  {
    id: 'glasgow_dockyard',
    worldIndex: 0,
    stageId: 'w1-3',
    order: 3,
    title: 'W1-3: Clyde Dockyard',
    subtitle: 'Lord Conehead Blocks the Exit',
    antagonist: 'Lord Conehead McGrump',
    summary:
      'Defeat the enchanted Duke-cone guardian at Finnieston Docks to shatter Scowling\'s lockdown and escape toward Berlin.',
    gameplayImpact: 'First multi-bar boss battle with shockwave slam and charge patterns.',
    accentColor: '#3fa9f5',
    studioLaunchQuery: '?stage=w1-3&boss=1',
    status: 'implemented'
  },
  {
    id: 'berlin_kotti_sven',
    worldIndex: 1,
    stageId: 'w2-1',
    order: 4,
    title: 'W2-1: Kotti & Spati Night',
    subtitle: 'Sven Guards the U8 Line',
    antagonist: 'Sven Gatekeeper',
    summary:
      'Arriving in Kreuzberg, the party fights Spati regulars and Vespa couriers before confronting mini-boss Sven Gatekeeper at the subway door.',
    gameplayImpact: 'Sven acts as Berlin\'s W2-1 mini-boss with heavy forearm guard.',
    accentColor: '#f59e0b',
    studioLaunchQuery: '?stage=w2-1&boss=1',
    status: 'implemented'
  },
  {
    id: 'berlin_u8_ambush',
    worldIndex: 1,
    stageId: 'w2-2',
    order: 5,
    title: 'W2-2: U8 Express Ambush',
    subtitle: 'Rigged Clash vs Baki Hanma',
    antagonist: 'Baki Hanma',
    summary:
      'Deep in the U8 Express Tunnel, Baki Hanma ambushes the crew in an intentionally unwinnable fight that forces a tactical retreat (no life lost!).',
    gameplayImpact: 'Scripted defeat wave: Baki caps HP at 42%; hero drops safely to 1 HP -> triggers Corvid Sanctuary.',
    accentColor: '#ef4444',
    studioLaunchQuery: '?stage=w2-2&boss=1',
    status: 'implemented'
  },
  {
    id: 'berlin_corvid_ritual',
    worldIndex: 1,
    order: 6,
    title: 'Corvid Sanctuary Ritual',
    subtitle: 'Ravens, Crows & Team Awakening',
    antagonist: 'Self-Doubt (Ally: Elder Corvid)',
    summary:
      'Uncontrolled/benched teammate(s) rescue the fallen hero and lead everyone to Berlin\'s secret Corvid Sanctuary. After a spiritual-yet-cheesy council talk with the Elder Raven, the team completes an animated ritual!',
    unlocksPhase: 'corvid_awakening',
    gameplayImpact: 'PERMANENT team buff: Corvid Aura, +15% DMG, +12% SPD, -25% SP Cost, faster swaps, Corvid Surge raven projectile!',
    accentColor: '#a855f7',
    studioLaunchQuery: '?scene=CorvidRitualScene',
    status: 'implemented'
  },
  {
    id: 'berlin_dome_hanmas',
    worldIndex: 1,
    stageId: 'w2-3',
    order: 7,
    title: 'W2-3: Underground Fight Dome',
    subtitle: 'Baki Rematch & Yujiro Jumps In!',
    antagonist: 'Baki Hanma & Yujiro Hanma',
    summary:
      'Empowered by the crows, the heroes rematch Baki inside the brutalist Fight Dome. At 40% HP, Yujiro Hanma ("The Ogre") crashes down for a dual boss battle. Afterward, both laugh it off as "just training / pretending"!',
    unlocksPhase: 'hanma_respect',
    gameplayImpact: 'Dual boss climax with Yujiro sky-drop, Demon Back slam, and cheesy Hanma exit cutscene.',
    accentColor: '#ef4444',
    studioLaunchQuery: '?stage=w2-3&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'berlin_hanma_exit_scene',
    worldIndex: 1,
    order: 8,
    title: 'Post-Fight: "We Were Just Training"',
    subtitle: 'Cheesy Baki-Style Exit Cutscene',
    antagonist: 'Baki & Yujiro Hanma',
    summary:
      'Classic Baki narrator commentary meets absurd denial as Baki and Yujiro brush themselves off, insist nobody stands a chance, and leap straight through the roof.',
    gameplayImpact: 'Unlocks the bridge to World 3: Fantasy Realm.',
    accentColor: '#ef4444',
    studioLaunchQuery: '?cutscene=berlin_hanma_exit',
    status: 'implemented'
  },
  {
    id: 'rift_highway',
    worldIndex: 1,
    stageId: 'w2-r',
    order: 9,
    title: 'W2-R: Rift Highway (Turbo Race)',
    subtitle: 'High-Speed Berlin -> Fantasy Chase',
    antagonist: 'Retcon Pursuit Turret & Spell-Bikers',
    summary:
      'Ninja Brian hotwires a glowing U-Bahn Turbo Hover-Chopper as the trio blasts through Scowling\'s collapsing dimensional rift, leaping laser barriers, hitting Boost Ramps for Golden Star Rings, and blasting the Retcon Pursuit Gunship!',
    gameplayImpact: 'First multi-mode Horizontal Racing/Shooter stage (gated by bonusRaceStage flag; always playable in Stage Select & Studio).',
    accentColor: '#38bdf8',
    studioLaunchQuery: '?stage=w2-r&corvid=1',
    status: 'implemented'
  },
  {
    id: 'fantasy_ruins',
    worldIndex: 2,
    stageId: 'w3-1',
    order: 10,
    title: 'W3-1: Emerald Ruins',
    subtitle: 'Hyrule-Inspired Act',
    antagonist: 'Rupee Darknuts & War-Boars',
    summary:
      'Empress J.K. Scowling pulls the Corvid-empowered squad into her retro Fantasy Realm. Smash clay pots and swing the Hero\'s Sword.',
    gameplayImpact: 'Full Corvid-awakened combat against shielding Darknuts and War-Boars.',
    accentColor: '#c084fc',
    studioLaunchQuery: '?stage=w3-1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'fantasy_airship',
    worldIndex: 2,
    stageId: 'w3-2',
    order: 11,
    title: 'W3-2: Crystal Airship',
    subtitle: 'Sky Dreadnought Deck',
    antagonist: 'Air Captain & Retcon Mages',
    summary:
      'Board a Final Fantasy-style skyship above the clouds, wielding the Buster Blade against Retcon Black Mages.',
    gameplayImpact: 'Dense projectile dodging and mid-boss Air Captain duel.',
    accentColor: '#c084fc',
    studioLaunchQuery: '?stage=w3-2&corvid=1',
    status: 'implemented'
  },
  {
    id: 'fantasy_spire',
    worldIndex: 2,
    stageId: 'w3-3',
    order: 12,
    title: 'W3-3: Retcon Spire Throne',
    subtitle: 'Final Boss: J.K. Scowling',
    antagonist: 'Empress J.K. Scowling',
    summary:
      '2-phase final showdown against J.K. Scowling\'s cursed quill, Retcon Meteors, and teleport strikes -- restoring reality for the Birthday Celebration!',
    gameplayImpact: '4-bar final boss leading to grand_ending & Birthday EndingScreen.',
    accentColor: '#c084fc',
    studioLaunchQuery: '?stage=w3-3&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'future_roster_expansion',
    worldIndex: 2,
    order: 13,
    title: 'Future Slots #4-#6',
    subtitle: 'Additional Birthday Characters & Arcs',
    antagonist: 'TBD',
    summary:
      'Placeholder for the next wave of characters and story beats. Use the Notebook below to record character looks, gag bosses, and gameplay-mutating phases.',
    gameplayImpact: 'All future heroes inherit tag-swap, Corvid Aura, and dynamic rescue logic.',
    accentColor: '#48c9d6',
    status: 'planned'
  }
];

const HERO_ANIM_MAP = {
  walk: [0, 1, 2, 3, 4, 5, 6, 7],
  idle: [8, 9, 8, 10],
  jab1: [16, 17],
  jab2: [16, 18],
  finisher: [19, 20, 20],
  blitz: [16, 21],
  weapon_swing_1: [22, 23],
  weapon_swing_2: [23, 18, 22],
  weapon_swing_3: [19, 22, 23, 23],
  jump: [11, 12],
  jump_kick: [13],
  pickup: [14],
  special_def: [24],
  special_off: [25],
  throw: [26],
  hurt: [15],
  knockdown: [27],
  victory: [28]
} as const;

const ENEMY_ANIM_MAP = {
  idle: [0],
  walk: [1, 2, 3, 2],
  attack1: [4],
  attack2: [5],
  hurt: [6],
  knockdown: [7]
} as const;

export const CHARACTER_BRIEFS: CharacterBrief[] = [
  // ---- HEROES ----
  {
    id: 'danny',
    name: 'DANNY SEXBANG',
    category: 'hero',
    roleLabel: 'Glam Rock Brawler',
    worldTag: 'Playable Hero #1',
    textureKey: 'hero-danny',
    portraitKey: 'portrait-danny',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 8,
    rows: 4,
    targetHeightPx: 88,
    paletteHex: ['#2563eb', '#3fa9f5', '#facc15', '#dc2626', '#4a2b18'],
    appearanceBrief:
      'Tall lanky glam-rock hero with big curly dark-brown hair, bright grin, royal-blue spandex jumpsuit with gold Star of David chest emblem, flowing crimson cape, red gloves & gold boots.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art sprite, tall glamorous rock hero with curly dark-brown hair, royal-blue spandex jumpsuit with gold six-pointed star chest emblem, flowing crimson cape, red gloves',
    rosterSlot: 'danny',
    animations: HERO_ANIM_MAP
  },
  {
    id: 'brian',
    name: 'NINJA BRIAN',
    category: 'hero',
    roleLabel: 'Silent Ph.D Assassin',
    worldTag: 'Playable Hero #2',
    textureKey: 'hero-brian',
    portraitKey: 'portrait-brian',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 8,
    rows: 4,
    targetHeightPx: 86,
    paletteHex: ['#1a1d29', '#343a4e', '#e63946', '#cbd5e1', '#f8fafc'],
    appearanceBrief:
      'Sleek matte-charcoal hooded ninja gi with subtle slate fold highlights, crimson neck scarf with fluttering tails, dark leg wraps, face fully masked except intense unblinking glaring eyes.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art sprite, sleek matte-charcoal hooded ninja assassin with crimson scarf tails, masked except intense glaring white eyes, hue-tinted dark slate outline',
    rosterSlot: 'brian',
    animations: HERO_ANIM_MAP
  },
  {
    id: 'arin',
    name: 'ARIN HANSON',
    category: 'hero',
    roleLabel: 'Video Game Boy',
    worldTag: 'Playable Hero #3',
    textureKey: 'hero-arin',
    portraitKey: 'portrait-arin',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 8,
    rows: 4,
    targetHeightPx: 91,
    paletteHex: ['#7c1d34', '#18181f', '#3b5b8c', '#fde047', '#dc2626'],
    appearanceBrief:
      'Stocky determined brawler with long messy brown hair and bright blonde front highlight streak, scruffy goatee, burgundy/maroon unzipped hoodie over black tee, blue jeans, red-and-white sneakers, chin-forward stance.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art sprite, stocky determined brawler with messy brown hair and bright blonde front streak, scruffy goatee, burgundy maroon unzipped hoodie over black t-shirt, blue jeans, red-and-white sneakers',
    rosterSlot: 'arin',
    animations: HERO_ANIM_MAP
  },

  // ---- BOSSES & MINI-BOSSES ----
  {
    id: 'baki',
    name: 'BAKI HANMA',
    category: 'boss',
    roleLabel: 'Underground Champion',
    worldTag: 'W2-2 Ambush / W2-3 Boss',
    textureKey: 'boss-baki',
    portraitKey: 'portrait-boss_baki',
    sizeClass: 'heavy',
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    cols: 4,
    rows: 2,
    targetHeightPx: 102,
    paletteHex: ['#d99164', '#9e5636', '#5b321c', '#dc2626', '#f1f5f9'],
    appearanceBrief:
      'Compact hyper-shredded martial arts prodigy drawn with raw Baki manga ink crosshatching, bulging vascular anatomy, spiky chestnut hair, crimson fighting shorts, white wrist/ankle tape, fearless smirk.',
    promptAnchor:
      'Modern-retro arcade pixel art strongly inspired by Baki the Grappler manga style, shredded vascular fighter, heavy ink crosshatching, spiky brown hair, crimson shorts, white tape',
    artStyleNote: 'Baki Manga Style (heavy ink crosshatch + extreme muscle striation)',
    enemyType: 'baki',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'yujiro',
    name: 'YUJIRO HANMA',
    category: 'boss',
    roleLabel: 'The Ogre (Jump-In)',
    worldTag: 'W2-3 Mid-Fight Partner',
    textureKey: 'boss-yujiro',
    portraitKey: 'portrait-boss_yujiro',
    sizeClass: 'large_boss',
    frameWidth: 160,
    frameHeight: 160,
    footAnchorY: 152,
    cols: 4,
    rows: 2,
    targetHeightPx: 136,
    paletteHex: ['#ce7b54', '#8a3d24', '#b91c1c', '#14141c', '#eab308'],
    appearanceBrief:
      'Towering monstrous pinnacle-of-strength silhouette (1.55x hero height), wild sweeping crimson-red hair, torn open black kung-fu shirt exposing Demon Back torso, loose black trousers, veins & sinister mocking sneer.',
    promptAnchor:
      'Modern-retro arcade pixel art strongly inspired by Baki the Grappler manga style, towering hyper-muscular Ogre with wild crimson-red hair, open torn black kung-fu shirt, sinister sneer',
    artStyleNote: 'Baki Manga Style (exaggerated V-taper + Demon Back veins)',
    enemyType: 'yujiro',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'sven',
    name: 'SVEN GATEKEEPER',
    category: 'boss',
    roleLabel: 'Mini-Boss Bouncer',
    worldTag: 'W2-1 Berlin',
    textureKey: 'boss-sven',
    portraitKey: 'portrait-boss_sven',
    sizeClass: 'large_boss',
    frameWidth: 160,
    frameHeight: 160,
    footAnchorY: 152,
    cols: 4,
    rows: 2,
    targetHeightPx: 120,
    paletteHex: ['#1f2937', '#38bdf8', '#d6b49e', '#64748b'],
    appearanceBrief:
      'Stoic heavily tattooed Berlin techno bouncer in black tactical jacket, silver facial piercings, stern arms-crossed refusal ("Heute leider nicht.").',
    promptAnchor: 'Modern-retro arcade boss sprite, huge tattooed Berlin nightclub bouncer in black jacket, stern expression',
    enemyType: 'sven',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'conehead',
    name: 'LORD CONEHEAD',
    category: 'boss',
    roleLabel: 'World 1 Boss',
    worldTag: 'W1-3 Glasgow',
    textureKey: 'boss-conehead',
    portraitKey: 'portrait-boss_cone',
    sizeClass: 'large_boss',
    frameWidth: 160,
    frameHeight: 160,
    footAnchorY: 152,
    cols: 4,
    rows: 2,
    targetHeightPx: 128,
    paletteHex: ['#f97316', '#f8fafc', '#334155', '#0ea5e9'],
    appearanceBrief:
      'Enchanted Duke of Wellington statue guardian wearing a massive glowing orange-and-white Glasgow traffic cone helm and heavy bronze-stone armor.',
    promptAnchor: 'Modern-retro arcade armored boss sprite crowned with a giant orange and white traffic cone',
    enemyType: 'conehead',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'jock',
    name: 'AULD JOCK',
    category: 'boss',
    roleLabel: 'Mini-Boss',
    worldTag: 'W1-1 / W3-2',
    textureKey: 'miniboss-jock',
    portraitKey: 'portrait-boss_cone',
    sizeClass: 'heavy',
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    cols: 4,
    rows: 2,
    targetHeightPx: 106,
    paletteHex: ['#475569', '#92400e', '#f59e0b'],
    appearanceBrief: 'Burly Barras market bruiser wearing a classic Scottish flat cap and heavy vintage overcoat.',
    promptAnchor: 'Modern-retro arcade bulky Scottish street bruiser wearing flat cap and coat',
    enemyType: 'jock',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'jk',
    name: 'J.K. SCOWLING',
    category: 'boss',
    roleLabel: 'Final Boss (2-Phase)',
    worldTag: 'W3-3 Fantasy Realm',
    textureKey: 'boss-jk',
    portraitKey: 'portrait-jk',
    sizeClass: 'large_boss',
    frameWidth: 160,
    frameHeight: 160,
    footAnchorY: 152,
    cols: 4,
    rows: 2,
    targetHeightPx: 122,
    paletteHex: ['#7e22ce', '#c084fc', '#1e1b4b', '#facc15'],
    appearanceBrief:
      'Satirical final villain draped in imperial violet-black robes, dramatic scowl, levitating cursed quill firing Retcon Bolts and summoning Retcon Meteors.',
    promptAnchor: 'Modern-retro arcade villainess sorceress in ornate purple-black robes wielding a glowing cursed quill',
    enemyType: 'jk',
    animations: ENEMY_ANIM_MAP
  },

  // ---- NPCs / SANCTUARY ----
  {
    id: 'corvid_elder',
    name: 'CORVID FLOCK',
    category: 'npc',
    roleLabel: 'Sanctuary Council & Aura',
    worldTag: 'Berlin Corvid Sanctuary',
    textureKey: 'corvid',
    portraitKey: 'portrait-corvid_elder',
    frameWidth: 48,
    frameHeight: 36,
    footAnchorY: 32,
    cols: 4,
    rows: 1,
    targetHeightPx: 30,
    paletteHex: ['#0e111d', '#312e81', '#a855f7', '#facc15', '#cbd5e1'],
    appearanceBrief:
      'Mystical European ravens & crows with glossy obsidian-black feathers, iridescent indigo-violet wing sheen, charcoal beak, wise glowing golden eyes, silver lunar charm.',
    promptAnchor: 'Modern-retro arcade pixel art majestic obsidian raven with violet wing sheen and golden eyes',
    animations: {
      perch: [0, 0, 0, 1],
      caw: [1],
      fly: [2, 3]
    }
  },

  // ---- STANDARD & HEAVY ENEMIES ----
  {
    id: 'corner',
    name: 'FOUR CORNERS',
    category: 'enemy',
    roleLabel: 'Street Brawler',
    worldTag: 'Glasgow',
    textureKey: 'enemy-corner',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 2,
    targetHeightPx: 86,
    paletteHex: ['#38bdf8', '#1e293b', '#f8fafc'],
    appearanceBrief: 'Four Corners night-out street brawler in track jacket and trainers.',
    promptAnchor: 'Modern-retro Glasgow street brawler in tracksuit',
    enemyType: 'corner',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'subcrawl',
    name: 'SUBCRAWL',
    category: 'enemy',
    roleLabel: 'Clockwork Rusher',
    worldTag: 'Glasgow',
    textureKey: 'enemy-subcrawl',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 2,
    targetHeightPx: 85,
    paletteHex: ['#f97316', '#1c1917', '#fbbf24'],
    appearanceBrief: 'Orange-clad Clockwork Orange Subcrawl pub-sprint rusher.',
    promptAnchor: 'Modern-retro energetic orange-jacket subway rusher',
    enemyType: 'subcrawl',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'artgoth',
    name: 'WEST END GOTH',
    category: 'enemy',
    roleLabel: 'Zine Caster',
    worldTag: 'Glasgow / Berlin',
    textureKey: 'enemy-artgoth',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 2,
    targetHeightPx: 87,
    paletteHex: ['#7e22ce', '#18181b', '#e879f9'],
    appearanceBrief: 'Art-school goth tossing cursed vinyl/zine bolts from mid-range.',
    promptAnchor: 'Modern-retro stylish goth caster in long black coat with purple aura',
    enemyType: 'artgoth',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'docker',
    name: 'GOVAN DOCKER',
    category: 'enemy',
    roleLabel: 'Heavy Guard',
    worldTag: 'Glasgow / Berlin',
    textureKey: 'enemy-docker',
    sizeClass: 'heavy',
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    cols: 4,
    rows: 2,
    targetHeightPx: 98,
    paletteHex: ['#f59e0b', '#334155', '#94a3b8'],
    appearanceBrief: 'Stocky hi-vis shipyard docker able to block frontal jabs.',
    promptAnchor: 'Modern-retro heavy shipyard worker in hi-vis vest',
    enemyType: 'docker',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'spati',
    name: 'SPATI REGULAR',
    category: 'enemy',
    roleLabel: 'Kreuzberg Brawler',
    worldTag: 'Berlin',
    textureKey: 'enemy-spati',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 2,
    targetHeightPx: 86,
    paletteHex: ['#06b6d4', '#1f2937', '#f59e0b'],
    appearanceBrief: 'Late-night Berlin Spati regular wearing puffer vest and beanie.',
    promptAnchor: 'Modern-retro Berlin streetwear brawler with beanie and puffer vest',
    enemyType: 'spati',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'raver',
    name: 'STROBE RAVER',
    category: 'enemy',
    roleLabel: '140BPM Rusher',
    worldTag: 'Berlin',
    textureKey: 'enemy-raver',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 2,
    targetHeightPx: 86,
    paletteHex: ['#ec4899', '#22d3ee', '#09090b'],
    appearanceBrief: 'All-black neon-trimmed Berlin club raver moving on a 140BPM dash rhythm.',
    promptAnchor: 'Modern-retro cyber-goth techno raver with neon shades and black harness',
    enemyType: 'raver',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'darknut',
    name: 'RUPEE DARKNUT',
    category: 'enemy',
    roleLabel: 'Shield Heavy',
    worldTag: 'Fantasy Realm',
    textureKey: 'enemy-darknut',
    sizeClass: 'heavy',
    frameWidth: 144,
    frameHeight: 144,
    footAnchorY: 136,
    cols: 4,
    rows: 2,
    targetHeightPx: 100,
    paletteHex: ['#10b981', '#475569', '#facc15'],
    appearanceBrief: 'Zelda-homage armored knight with heavy tower shield (guard-breakable!).',
    promptAnchor: 'Modern-retro emerald-and-steel armored knight with shield and sword',
    enemyType: 'darknut',
    animations: ENEMY_ANIM_MAP
  },
  {
    id: 'blackmage',
    name: 'RETCON MAGE',
    category: 'enemy',
    roleLabel: 'Spell Caster',
    worldTag: 'Fantasy Realm',
    textureKey: 'enemy-blackmage',
    sizeClass: 'standard',
    frameWidth: 120,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 2,
    targetHeightPx: 82,
    paletteHex: ['#2563eb', '#eab308', '#1e1b4b'],
    appearanceBrief: 'Final Fantasy-homage pointed-hat mage firing arcane Retcon Bolts.',
    promptAnchor: 'Modern-retro hooded black mage with tall pointed hat and glowing yellow eyes',
    enemyType: 'blackmage',
    animations: ENEMY_ANIM_MAP
  },

  // ---- MOUNTED BIKERS ----
  {
    id: 'biker-glasgow',
    name: 'GLASGOW E-BIKER',
    category: 'biker',
    roleLabel: 'Mounted Rusher',
    worldTag: 'Glasgow',
    textureKey: 'biker-glasgow',
    frameWidth: 144,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 1,
    targetHeightPx: 88,
    paletteHex: ['#06b6d4', '#f97316', '#1e293b'],
    appearanceBrief: 'Neon-striped Glasgow delivery courier speeding across lanes on an e-bike.',
    promptAnchor: 'Modern-retro delivery courier riding electric bike sideways',
    animations: { ride: [0, 1], brake: [2], skid: [3] }
  },
  {
    id: 'biker-berlin',
    name: 'U8 SCOOTER',
    category: 'biker',
    roleLabel: 'Mounted Rusher',
    worldTag: 'Berlin',
    textureKey: 'biker-berlin',
    frameWidth: 144,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 1,
    targetHeightPx: 88,
    paletteHex: ['#ef4444', '#f8fafc', '#18181b'],
    appearanceBrief: 'Kreuzberg Vespa scooter rider tearing horizontally across the stage.',
    promptAnchor: 'Modern-retro rider on red vintage scooter moving sideways',
    animations: { ride: [0, 1], brake: [2], skid: [3] }
  },
  {
    id: 'biker-fantasy',
    name: 'WAR-BOAR RIDER',
    category: 'biker',
    roleLabel: 'Mounted Rusher',
    worldTag: 'Fantasy Realm',
    textureKey: 'biker-fantasy',
    frameWidth: 144,
    frameHeight: 120,
    footAnchorY: 114,
    cols: 4,
    rows: 1,
    targetHeightPx: 92,
    paletteHex: ['#78350f', '#10b981', '#eab308'],
    appearanceBrief: 'Armored knight charging across emerald ruins aboard a tusked war-boar.',
    promptAnchor: 'Modern-retro armored knight riding charging war-boar sideways',
    animations: { ride: [0, 1], brake: [2], skid: [3] }
  }
];
