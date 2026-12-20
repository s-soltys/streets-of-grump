# Streets of Grump (v1.2) — Scalable Content Templates

This guide documents the **data-driven templates** built into Streets of Grump (`480×360` modern-retro canvas) so new **Playable Heroes (#4–#6)**, **Variable-Size Enemies & Giant `colossus` Bosses**, **Weapons**, **5-Layer Parallax Stages (Worlds 4+)**, and **Feature Flags** drop in cleanly with minimal or zero engine code edits.

---

## 1. Adding a New Playable Hero (Slots `#4–#6`)

`BootScene`, `CharacterSelectScene`, `CorvidRitualScene`, `SessionStore`, and `/studio/` all iterate unlocked heroes dynamically from `ROSTER_SLOTS`.

### Step 1 — Art Asset Contract (`120×120` 32-Frame Sheet + Portraits)
All heroes share the **`HERO_SHEET`** (`960×480` PNG = `8×4` grid of `120×120` cells, `footAnchorY: 114`, target body height `86–92px` for `standard` or `98–106px` for `heavy`):

| Row | Frames | Contents |
|---|---|---|
| **Row 0** | `0..7` | **8-frame true stride walk cycle** (`0` Contact-L, `1` Down-L, `2` Passing-L, `3` Up-L, `4` Contact-R opposite leg, `5` Down-R, `6` Passing-R, `7` Up-R; draw heel-to-heel stride `~36–40px` matching `strideCyclePx: 70–84`) |
| **Row 1** | `8..15` | `8` idle_0, `9` idle_inhale, `10` idle_exhale, `11` jump_rise, `12` jump_fall, `13` jump_kick, `14` pickup kneel, `15` hurt |
| **Row 2** | `16..23` | `16` attack_windup, `17` jab1, `18` jab2, `19` heavy_windup, `20` finisher, `21` blitz, `22` weapon_windup, `23` weapon_cleave |
| **Row 3** | `24..31` | `24` special_def, `25` special_off, `26` throw/grapple, `27` knockdown, `28` victory, `29..31` reserved |

Required files:
- `public/assets/sprites/hero-<id>.png` — `960×480` RGBA (`8×4` of `120×120`)
- `public/assets/art/portrait-<id>.png` — `96×96` RGB/RGBA (static portrait)
- `public/assets/art/portrait-<id>-anim.png` — `288×96` RGBA (`3×1` of `96×96`: `0` neutral, `1` blink/talk, `2` battle shout)
- `public/assets/art/hud-<id>.png` — `36×36` RGB/RGBA (classic HUD icon)

Generate source sheets on solid `#FF00FF` magenta (`sprite_<id>_a`, `sprite_<id>_b`, `sprite_<id>_walk_a`, `sprite_<id>_walk_b`, `sprite_<id>_actions`) plus `portrait_<id>` and `portrait_<id>_anim`, register `<id>` in `tools/extract_ai_sprites.py`, and run:
```bash
python3 tools/extract_ai_sprites.py
```
`extract_ai_sprites.py` automatically handles CC segmentation (zero bleed), 3-ring magenta despill, upper-torso centroid X-locking (zero walk wobble), selective hue-tinted sel-out contours + dark-fighter rim lift, and auto-measures multi-frame fist sockets (`walkFrames[8]`, `idle`, `jab`, `cross`, `weaponWindup`, `weaponCleave`, `blitz`, `jump`) into `src/data/weaponSockets.ts`.

### Step 2 — Register Hero Data
1. Add the new ID to `FighterId` in `src/types/game.ts`:
   ```ts
   export type FighterId = 'danny' | 'brian' | 'arin' | 'new_hero';
   ```
2. Replace `slot4` (or `slot5`/`slot6`) in `src/data/characters.ts`, append to `PLAYABLE_IDS` and `FIGHTER_MAP`:
   ```ts
   {
     id: 'new_hero',
     unlocked: true,
     name: 'NEW HERO NAME',
     shortName: 'HERO',
     title: 'ARCHETYPE TITLE',
     accentColor: 0x38bdf8,
     textureKey: 'hero-new_hero',
     portraitKey: 'portrait-new_hero',
     portraitAnimKey: 'portrait-new_hero-anim',
     hudKey: 'hud-new_hero',
     sizeClass: 'standard', // or 'heavy' for a larger grappler/tank hero!
     strideCyclePx: 76,
     stats: { power: 4, speed: 4, technique: 3, jump: 3 },
     maxHp: 118,
     walkSpeedX: 138,
     walkSpeedY: 86,
     jumpVelocity: 360,
     damage: {
       jab1: 12, jab2: 15, finisher: 26, jumpKick: 18, blitz: 24,
       specialDef: 26, specialOff: 30, knee: 13, throwDmg: 28, tagBurst: 18
     },
     specialDefName: 'DEFENSIVE SPECIAL',
     specialOffName: 'OFFENSIVE BLAST',
     blitzName: 'BLITZ STRIKE',
     offProjectileKind: 'star_blast',
     tagQuips: ['LETS GO!', 'MY TURN!'],
     victoryLine: 'VICTORY!'
   }
   ```
3. Add a matching entry to `PORTRAIT_IDS` in `src/scenes/BootScene.ts` (for static `portrait-*` / `hud-*` preload — hero sheet & `portrait-*-anim` load automatically from `ROSTER_SLOTS`!) and add a `CharacterBrief` in `src/data/storyArc.ts` + `story/CHARACTER_BIBLES.md` for `/studio/` preview.

---

## 2. Adding a New Enemy, Heavy, Large Boss, or Giant `colossus` Boss

All spritesheet dimensions, ground shadows, hurtbox radii, Z-depth tolerances, knockback resistance, super armor, popup heights, and stride coupling resolve automatically from **`src/data/entitySizes.ts`** via `resolveEntitySize(def)`.

### Unified Size-Class Table (`480×360`)
| `sizeClass` | Sheet (`4×2` 8f / `4×4` 16f Boss) | Cell | `footAnchorY` | Target Height | Hurtbox (`RX × DY × HZ`) | Shadow (`W×H`) | `knockbackResist` | `superArmorHits` | Example Entities |
|---|---|---|---|---|---|---|---|---|---|
| `standard` | `480×240` (`4×2`) | `120×120` | `114` | `82–91 px` | `22 × 16 × 78` | `38×10` | `0.00` | `0` | Corner, Subcrawl, Spati, Raver, BlackMage |
| `heavy` | `576×288` (`4×2`) / `576×576` (`4×4` 16f) | `144×144` | `136` | `98–106 px` | `30 × 20 × 94` | `50×13` | `0.35` | `1` | Docker, Darknut, Auld Jock (8f), **Baki Hanma (16f)** |
| `large_boss` | `640×320` (`4×2`) / `640×640` (`4×4` 16f) | `160×160` | `152` | `120–136 px` | `38 × 26 × 118` | `64×16` | `0.65` | `2` | **Conehead, Sven, Yujiro Hanma, J.K. Scowling (all 16f)** |
| `colossus` | `832×416` (`4×2`) / `832×832` (`4×4` 16f) | `208×208` | `198` | `160–186 px` | `54 × 34 × 156` | `96×22` | `0.90` | `3` | **Future Giant Bosses (Mech / Kaiju / Dragon)** |

### Extended 16-Frame `4×4` Boss Sheet Contract (`BOSS_EXTENDED_FRAMES` — Wave 3)
Any boss spritesheet authored as a `4×4` 16-frame grid (`frameTotal - 1 >= 16`) is **auto-detected** by `BootScene` and `/studio/` (while 8-frame grunts and minibosses like `miniboss-jock` stay safely on `ENEMY_FRAMES`):
- **Rows 0–1 (`0..7`):** Standard 8-pose layout (`0` idle, `1..3` fallback walk, `4` attack1, `5` attack2, `6` hurt, `7` knockdown).
- **Row 2 (`8..13`):** **6-frame opposite-stride walk cycle** (`walk` @ `10 fps`; `EnemyEntity` dynamically reads the walk animation frame count to lock `timeScale` 1:1 to `strideCyclePx` with zero skating).
- **Row 3 (`14..15`):** `14` **bespoke Guard stance** (set `guardFrame: 14` in `ENEMY_DEFS`), `15` **dramatic Battle Roar / Phase Transform** (triggered via `enemy.playRoar()` on boss intro flourish, Poise Counter bursts, J.K. Phase 2, and Yujiro `OGRE UNLEASHED!`).
- **Animated Portrait (`288×96` = `3×1` of `96×96`):** All 9 speakers (`3 Heroes + 5 Bosses + Elder Corvid`) ship `portrait-*-anim.png` strips (`0` neutral, `1` talk/blink, `2` roar/fury), rendered live in `CutsceneScene`, `HudScene` (Boss Warning Strip + Boss HUD), `CorvidRitualScene`, and `/studio/`.

### Drop-In Recipe for a Giant `colossus` Boss (8-Frame or Extended 16-Frame)
1. Generate an 8-pose (`4×2`) AI master sheet on `#FF00FF` following `ENEMY_FRAMES`, or extend it to `4×4` (16 frames) with `tools/extract_boss_walks.py` (`8..13` 6f opposite walk, `14` Guard, `15` Roar), plus `portrait-boss_<id>.png` (`96×96`), optional `portrait-boss-<id>-anim.png` (`288×96`), and `hud-boss_<id>.png` (`36×36`).
2. Add it to `tools/extract_ai_sprites.py` with `size_class="colossus"` (extracts to `832×416` 8f or `832×832` 16f, `208×208` cells, `footAnchorY=198`, target height `~172px`).
3. Add the key to `EnemyType` in `src/types/game.ts`, then register in `src/data/enemies.ts`:
   ```ts
   giant_mech: {
     type: 'giant_mech',
     displayName: 'IRON COLOSSUS',
     variants: ['IRON COLOSSUS'],
     textureKey: 'boss-giant_mech',
     portraitKey: 'portrait-boss_giant_mech',
     hudKey: 'hud-boss_giant_mech',
     sizeClass: 'colossus',
     sizeOverride: {
       // Optional fine-tuning on top of ENTITY_SIZE_PROFILES.colossus
       hurtboxRadiusX: 58,
       shadowWidth: 104,
       knockbackResist: 0.92
     },
     frameWidth: 208,
     frameHeight: 208,
     footAnchorY: 198,
     maxHp: 680,
     bars: 4,
     scoreValue: 20000,
     walkSpeedX: 62,
     walkSpeedY: 42,
     attackRangeX: 96,
     attackDamage: 26,
     attackCooldownMs: 1180,
     isBoss: true,
     canBeGrappled: false,
     canBlock: true,
     guardFrame: 14, // 14 for 4x4 16-frame extended bosses (0 or 5 for 8-frame sheets)
     role: 'boss_yujiro' // reuse existing slam/charge boss AI or add a new role
   }
   ```
   `BootScene` automatically preloads `boss-giant_mech.png` at `208×208` and auto-registers 6f `walk`, `guard`, and `roar` if `4×4`; `EnemyEntity` spawns its `104×22` feathered `shadow-soft` contact shadow and 3-hit Super Armor; and `CombatSystem` scales hitboxes (`+58px` outer reach) and impact sparks (`1.85×`) with **zero engine edits**.

---

## 3. Adding a New Weapon (Weapon Combat 2.0)

Every weapon automatically inherits a full 3-hit combo (`weapon_swing_1..3`), `weapon_blitz`, `weapon_jump`, deliberate `weapon_throw` (with bounce-back durability recovery or final-hit shatter), HUD durability badge, and smooth interpolated fist-socket swing curves.

### Step 1 — Art Contract
- **Floor pickup icon:** append frame to `public/assets/sprites/items.png` (`36×36` cell) and add index to `ITEM_FRAMES` in `src/data/spriteFrames.ts`.
- **Held combat sprite:** append frame to `public/assets/sprites/held-weapons.png` (`60×60` cell, drawn at **45° bottom-left handle -> top-right tip** with the fist grip anchored strictly at pixel **`(12, 48)`**) and add index to `HELD_WEAPON_FRAMES`.
- Run `python3 tools/extract_world_assets.py` (which auto-locks the handle cluster onto `(12, 48)`).

### Step 2 — Register Weapon Profile
Add the weapon ID to `ItemType` and `WeaponType` in `src/types/game.ts`, then add its data-driven `WeaponCombatProfile` to `src/data/items.ts`:
```ts
electric_guitar: {
  type: 'electric_guitar',
  frame: ITEM_FRAMES.electric_guitar,
  heldFrame: HELD_WEAPON_FRAMES.electric_guitar,
  label: 'STAR GUITAR',
  kind: 'weapon',
  value: 26,          // base bonus damage
  durability: 9,      // max swings (max 1 deducted per swing; 0 on props)
  rangeBonus: 44,     // added to base reachX
  slashColor: 0x38bdf8,
  weaponClass: 'heavy', // 'light' | 'medium' | 'heavy' (sets swing/hitstop/throw timings)
  weaponProfile: {
    weaponClass: 'heavy',
    speedMult: 0.90,
    throwMult: 1.50,
    depthBonus: 8,         // extra Z-lane cleave width
    shatterOnLastHit: true, // optional: +50% crit + shatter burst on final hit/throw!
    // ammoThrow: true,     // optional: like kunai, throws 1 unit while keeping stack equipped
    // guardBreakBonus: 1.15,
    slashStyle: 'heavy_arc', // 'blade_flick'|'blunt_snap'|'blunt_arc'|'neon_streak'|'blade_cleave'|'heavy_arc'|'greatsword_cleave'
    sfxSwing: 'weapon_cleave',
    sfxHit: 'weapon_hit_metal'
  }
}
```
Drop `{ type: 'electric_guitar', x: ..., groundY: ... }` into any stage's `pickups` or `props[].drop` in `src/data/worlds.ts` — HUD icon, durability pips, slash arcs, and SFX work automatically!

---

## 4. Adding a New 5-Layer Parallax Stage (Worlds 4+)

Every stage uses a declarative `StageVisualTemplate` rendered by `StageParallaxRenderer` across 5 depth-ordered bands (`480×360`, zero hardcoded `if (weather === ...)` switches in `StageScene`).

### Step 1 — 5-Layer Art Contract (`tools/process_art.py`)
| Layer | Key Pattern | Dimensions | Format | Scroll | Requirements |
|---|---|---|---|---|---|
| **L0 Sky** | `sky-<theme>.png` | `768×156` | Seamless RGB | `0.12×` + drift | Cross-faded seamless wrap (NO mirror-flip) |
| **L1 Far Landmark** | `far-<theme>.png` | `768×164` | Seamless RGBA | `0.32×` | Transparent upper sky so L0 shines through |
| **L2 Midground** | `mid-<theme>.png` | `960×166` | Seamless RGBA | `0.62×` | **30–45% transparent** sky/arch/window cutouts so L0 & L1 parallax visibly! |
| **L3 Playable Road** | `road-<theme>.png` | `256×150` | Seamless RGB | `1.00×` | Top `0..12px` curb/border; bottom `138px` walkable plane |
| **L4 Foreground** | `fg-<theme>.png` | `960×360` | Seamless RGBA | `1.22×` | **>= 80% empty transparent**; sparse framing pillars/lamps spaced ~480px; auto-dims `0.46 -> 0.14` during combat locks |

Add the texture keys to `STAGE_PARALLAX_KEYS` in `src/scenes/BootScene.ts` (and `/studio/` gallery in `src/studio/studio.ts`).

### Step 2 — Declare Stage Visual Template & Spacious Geometry
1. Build the visual template using `createCustomStageTemplate(...)` (or `buildStageTemplate(presetId, overrides)`) in `src/data/stageTemplates.ts` or inline in `src/data/worlds.ts`:
   ```ts
   const visuals = createCustomStageTemplate({
     skyKey: 'sky-tokyo-neon',
     farLandmarkKey: 'far-tokyo-tower',
     midgroundKey: 'mid-tokyo-arcade',
     roadKey: 'road-tokyo',
     foregroundKey: 'fg-tokyo-poles',
     ambientPreset: 'berlin_kotti_night', // reuse an existing ambient FX preset or add a new AmbientPresetId
     skyDriftSpeedX: 9,
     curbShadowAlpha: 0.34
   });
   ```
2. Follow the **Spacious `480×360` Pacing Formula** in `src/data/worlds.ts`:
   - Walkable lane: `walkMinY: 222, walkMaxY: 338` (`116px` standard) or `218..342` (`124px` boss arena).
   - Opening runway: player starts at `x = 96`; first wave `lockMinX: 340, triggerX: 480` (`lockMinX + 140` for smooth `+32px` camera glide).
   - Wide combat locks (keeps all 5 parallax layers moving during brawls!):
     - Standard wave: **`600px` wide** (`lockMaxX = lockMinX + 600`, gives `120px` live combat pan)
     - Boss wave: **`640–680px` wide** (`160–200px` pan)
   - Breathing walk between waves: `nextLockMinX = prevLockMaxX + 320` (`460px` total walk to `nextTriggerX`, ~3.2s strolling & prop-smashing).
   - Total stage `length = lastWave.lockMaxX + 80` (e.g., `3820px` for a 4-wave stage, `2900px` for a 3-wave boss stage).
   - Place curb props at `groundY: 226..234`, mid-road `hazard_drum` at `276..292`, and enemy spawns across 5 lanes (`246 / 268 / 284 / 306 / 326`).

---

## 5. Adding a New Feature Flag

All exploratory visual, combat, stage, audio, and performance toggles live in **`src/systems/FeatureFlags.ts`** and automatically appear in:
- `TitleScene` -> `OPTIONS & FLAGS` -> `FEATURE FLAGS`
- In-game `PauseScene` -> `FEATURE FLAGS` (live toggleable mid-stage!)
- Dev Studio (`/studio/`) -> `FEATURE FLAGS` tab (with `COPY ?ff= URL` & `LAUNCH GAME WITH FLAGS`)

### 2-Step Recipe
1. Add the key to `FeatureFlagKey` and append its metadata entry to `FEATURE_FLAG_CATALOG` in `src/systems/FeatureFlags.ts`:
   ```ts
   {
     key: 'myNewFlag',
     label: 'MY NEW FLAG', // Pure printable ASCII, max 20 chars (BMFont-safe!)
     description: 'Clear 1-line summary shown in Pause, Title, and /studio/.',
     category: 'combat',   // 'visual' | 'stage' | 'combat' | 'audio' | 'engine'
     defaultValue: false,
     experimental: true    // optional: shows [EXP] badge in menus
   }
   ```
2. Read or subscribe anywhere in the engine:
   ```ts
   // Inside 60fps update() loops (O(1), zero allocations):
   if (featureFlags.isEnabled('myNewFlag')) { ... }

   // Reactive live toggle inside a Scene (always unsubscribe on SHUTDOWN!):
   const unsub = featureFlags.subscribeKey('myNewFlag', (enabled) => { ... });
   this.events.once(Phaser.Scenes.Events.SHUTDOWN, unsub);
   ```
3. Test instantly without touching saved preferences via URL query param:
   - `/?ff=myNewFlag:1` or `/?ff=+myNewFlag,-foregroundParallax`
   - `/?ff=reset` clears persisted `localStorage` overrides back to v1.2 defaults.

---

## 6. Wave 3 & v2.0 Arcade Systems, Studio Live Sandbox & Quality Harness

- **Studio 1-Click Live Combat & Race Sandbox (`?stage=&hero=&weapon=`):**
  - Any stage (including `W2-R: RIFT HIGHWAY`!) launches directly via `BootScene -> StageRouter`:
    - `/?stage=w2-3&hero=brian&weapon=buster_blade&boss=1&corvid=1`
    - `/?stage=w2-r&hero=danny&boss=1` (jumps directly to the Retcon Pursuit Turret chase climax!)
  - Valid heroes: `danny | brian | arin`. Valid starting weapons: `cone_bat | lead_pipe | kunai | club_mate | ubahn_baton | hero_sword | buster_blade`.
- **v2.0 56-Frame High-Fidelity Hero Sheet (`HERO_HD_SHEET`, `960×840`, `8×7` of `120×120`):**
  - Preserves legacy anchor slots `0..28` verbatim while expanding to a true opposite-leg **10-frame 3/4 walk** (`0..7, 29, 30`), **4-frame breathing idle** (`8, 9, 10, 31`), **4-frame physics jump arc** (`32, 11, 33, 12`), **6-frame dynamic sprint** (`34..39`), **4-frame tactical dodge roll** (`40..43`), **smeared 4-frame combos & weapon sweeps** (`44..50`), and **unarmed back-attack** (`51`).
  - Auto-detected in `BootScene.ts` via `tex.frameTotal - 1 >= 56` (32-frame heroes receive automatic safe fallback animations for `sprint`, `dodge`, and `back_attack`).
- **v2.0 Metal Slug Live-Band Audio Engine (`19` Tracks, `56` SFX):**
  - 16-bar (256-step) `A -> A2 -> B -> C (Solo/Bridge)` arrangements with 4 persistent shared DSP buses (`guitarLeadAmpBus`, `guitarRhythmAmpBus`, `hornBus`, `rotaryBus`), composable phrase articulations (`! ? ~ ^ v '`), and `modernAudioMix` live A/B toggle to classic dry 16-bit FM.
- **Persistent Arcade Cartridge Memory (`ProgressStore.ts`) & Plug-and-Play Controller Toast (`GamepadToast.ts`):**
  - Works uniformly across both `'brawler'` and `'horizontal_race'` modes (`S/A/B/C` per-stage grades + Top-5 cabinet leaderboard).
- **17 Runtime Feature Flags (`FeatureFlags.ts`):**
  - v2.0 adds `bonusRaceStage` (`stage`, default `true`), `inStageBanter` (`stage`, default `true`), `teamAssist` (`combat`, default `true`), and `superMeterMode` (`combat`, default `false`, `[EXP]`).

---

## 7. Adding Multi-Mode Stages (`horizontal_race`, `vertical_race`, `roaming_boss`)

All gameplay stages route centrally through **`src/systems/StageRouter.ts`** via `StageDef.mode` (defaults to `'brawler'` when omitted). Menus (`TitleScene`, `CharacterSelectScene`, `WorldMapScene`, `StageClearScene`), `CutsceneScene`, `PauseScene`, `HudScene`, and `/studio/` deep links adapt automatically!

### A. Horizontal High-Speed Racing / Shooter Stage (`mode: 'horizontal_race'`)
Set `mode: 'horizontal_race'`, `modeBadge: 'RACE'`, a valid `visuals: StageVisualTemplate` (for `/studio/` Tab 2 preview), and `horizontalRace: HorizontalRaceConfig` on your `StageDef` in `src/data/worlds.ts`:
```ts
const W4_R: StageDef = {
  id: 'w4-r',
  worldIndex: 3,
  stageNumber: 'W4-R',
  title: 'NEON EXPRESSWAY',
  subtitle: 'MIDNIGHT PURSUIT',
  mode: 'horizontal_race',
  modeBadge: 'RACE',
  campaignFeatureFlag: 'bonusRaceStage', // optional campaign toggle
  length: 28000,
  walkMinY: 204,
  walkMaxY: 336,
  skylineKey: 'sky-rift-highway',
  midBgKey: 'mid-berlin-street',
  roadKey: 'road-rift-highway',
  visuals: buildStageTemplate('rift_highway'),
  music: 'rift_highway',
  weather: 'rift_highway',
  timeLimit: 65,
  playable: true,
  props: [],
  pickups: [],
  waves: [],
  horizontalRace: {
    trackLength: 28000,
    durationSec: 62,
    baseScrollSpeed: 440,
    turboScrollSpeed: 620,
    laneYs: [212, 242, 272, 302, 332],
    walkMinY: 204,
    walkMaxY: 336,
    playerMinX: 44,
    playerMaxX: 290,
    bossChaseStartDist: 20000,
    bossChaseStartSec: 40,
    bossHp: 420,
    bossHpHard: 520,
    bossName: 'RETCON PURSUER',
    bossHudKey: 'hud-jk',
    skyKey: 'sky-rift-highway',
    farKey: 'far-berlin-skyline',
    farKeyPhase2: 'far-fantasy-spires',
    roadKey: 'road-rift-highway',
    music: 'rift_highway',
    events: [/* RaceSegmentEvent[] */]
  }
};
```

### B. Future Vertical Racing / Sky Ascent Template (`mode: 'vertical_race'`)
Drop a `VerticalRaceConfig` onto `StageDef.verticalRace` once `VerticalRaceScene` is registered in `src/main.ts` (reuses `RaceWeaponPatterns.ts`, `HudScene`, `PauseScene`, and `StageClearScene` verbatim!):
```ts
verticalRace: {
  scrollDirection: 'up', // 'up' (sky ascent / highway chase) or 'down' (chasm drop)
  trackLength: 24000,
  baseScrollSpeed: 420,
  boostScrollSpeed: 580,
  roadMinX: 68,
  roadMaxX: 412,
  playerMinY: 120,
  playerMaxY: 328,
  sideWallTextureKey: 'fg-glasgow-docks',
  roadTextureKey: 'road-rift-highway',
  farBackdropKey: 'sky-fantasy-clouds',
  music: 'rift_highway',
  bossAtDist: 18000,
  bossHp: 460,
  events: [
    { atDist: 1800, kind: 'boost_pad', xNorm: 0.5 },
    { atDist: 3600, kind: 'barricade', xNorm: 0.3, widthPx: 72 },
    { atDist: 5200, kind: 'enemy_interceptor', xNorm: 0.72 }
  ]
}
```

### C. Future Large-Arena Roaming Colossus Boss Template (`mode: 'roaming_boss'`)
Drop a `RoamingBossArenaConfig` onto `StageDef.roamingBoss` for 2D X+Y open-arena giant `colossus` (`208×208`) encounters with destructible cover, weakpoints, and multi-zone boss patrols:
```ts
roamingBoss: {
  arenaWidth: 1440,
  arenaHeight: 640,
  walkBounds: { minX: 64, maxX: 1376, minY: 180, maxY: 600 },
  cameraBossWeight: 0.32,
  cameraLerpSpeed: 5.5,
  floorTextureKey: 'road-throne',
  perimeterTextureKey: 'mid-fantasy-throne',
  bossType: 'jk', // or any future 'colossus' EnemyType
  bossSpawnX: 980,
  bossSpawnY: 390,
  weakpoints: [
    { id: 'core', offsetX: 0, offsetY: -64, radiusX: 36, radiusY: 32, dmgMult: 1.25 }
  ],
  zones: [
    { id: 'west_courtyard', label: 'WEST', minX: 80, maxX: 520, minY: 200, maxY: 580, anchorX: 300, anchorY: 380 },
    { id: 'east_altar', label: 'EAST', minX: 920, maxX: 1360, minY: 200, maxY: 580, anchorX: 1120, anchorY: 380, hazardKind: 'rift_geyser' }
  ],
  cover: [
    { id: 'pillar_1', propType: 'crystal_pedestal', x: 560, groundY: 340, blocksProjectiles: true, hp: 60, respawnOnPhase: 2, drop: 'haggis' }
  ],
  phases: [
    { phaseIndex: 1, hpThresholdRatio: 1.0, bannerTitle: 'COLOSSUS AWAKENS', bannerSub: 'PHASE I', activeZoneIds: ['east_altar'], bossSpeedMult: 1.0 },
    { phaseIndex: 2, hpThresholdRatio: 0.5, bannerTitle: 'ARENA SHATTERS!', bannerSub: 'PHASE II', activeZoneIds: ['west_courtyard', 'east_altar'], bossSpeedMult: 1.25 }
  ],
  music: 'final_boss'
}
```

