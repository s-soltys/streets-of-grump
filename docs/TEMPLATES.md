# Streets of Grump (v3.0) — Scalable Content Templates

This guide documents the **data-driven v3.0 templates** built into *Streets of Grump* (`480×360` modern-retro canvas) so new **Playable Heroes (`#4–#6`)**, **16-Frame Variable-Size Enemies & Giant `colossus` Bosses**, **12+ 4-Archetype Melee/Ranged/Thrown Weapons**, **5-Layer Parallax & Multi-Mode Stages (`World 4+`)**, **Studio MP3 Tracks**, and **Feature Flags** drop in cleanly with minimal or zero engine code edits.

---

## 1. Adding a New Playable Hero (Slots `#4–#6`)

`BootScene`, `CharacterSelectScene`, `CorvidRitualScene`, `SessionStore`, and `/studio/` all iterate unlocked heroes dynamically from `ROSTER_SLOTS`.

### Step 1 — v3.0 Art Asset Contract (`120×120` 64-Frame Sheet, 4-Frame Calm Portrait & Hand-Clasp Row)
All unlocked heroes share the **`HERO_V3_SHEET`** (`960×960` PNG = `8×8` grid of `120×120` cells, `footAnchorY: 114`, target body height `86–92px` for `standard` or `98–106px` for `heavy`, strictly `< 1024px` per axis):

| Row | Frames | Contents |
|---|---|---|
| **Row 0** | `0..7` | Primary 8 frames of the **10-frame 3/4 opposite-leg walk cycle** (`walk = [0..7, 29, 30]`, `adjFullIoU` in `[0.58..0.84]`, `halfFullMax <= 0.79`, `torsoRet >= 0.85`, grounded `footY` spread `<= 1px`, `headX` wobble `<= 1.5px`) |
| **Row 1** | `8..15` | `8` idle_0, `9` idle_inhale, `10` idle_exhale, `11` jump_rise, `12` jump_fall, `13` jump_kick, `14` pickup kneel, `15` hurt_light |
| **Row 2** | `16..23` | `16` attack_windup, `17` jab1, `18` jab2, `19` heavy_windup, `20` finisher, `21` blitz, `22` weapon_windup, `23` weapon_cleave |
| **Row 3** | `24..31` | `24` special_def, `25` special_off, `26` grapple/throw, `27` knockdown, `28` victory, `29..30` walk frames 9–10, `31` idle_3 settle (`I0 != I3 >= 100px`, `Idle4 footSpan <= 3px`) |
| **Row 4** | `32..39` | `32` jump_takeoff, `33` jump_apex, `34..39` **6-frame dynamic sprint** (`headX <= 2.5px`) |
| **Row 5** | `40..47` | `40..43` **4-frame tactical dodge roll** (`D1 / f41 bbox_h >= 40px`), `44` finisher_mid, `45` finisher_follow, `46` weapon_mid, `47` special_def_alt (`|h24 - h47| <= 12px`) |
| **Row 6** | `48..55` | `48` jab1_smear & `50` jab2_smear (top-layer CPS-2 smears `>= 35px`), `49` attack_recover, `51` unarmed `back_attack`, `52` hurt_heavy, `53` special_off_alt, `54` throw_release, `55` victory_alt |
| **Row 7** | `56..63` | **v3.0 Dedicated Weapon Mastery:** `56` `weapon_idle_ready`, `57` `weapon_heavy_rest` (shoulder/hip rest; optional `behindBody`), `58` `weapon_aim`, `59` `weapon_fire_recoil`, `60` `weapon_throw_windup`, `61` `weapon_throw_release`, `62..63` `weapon_special_1..2` |

Required files:
- `public/assets/sprites/hero-<id>.png` — `960×960` RGBA (`8×8` of `120×120`, auto-detected by `BootScene.ts` via `frameTotal - 1 >= 64`; graceful fallbacks exist for 56f/32f during WIP)
- `public/assets/art/portrait-<id>.png` — `96×96` RGB/RGBA (static portrait)
- `public/assets/art/portrait-<id>-anim.png` — **`384×96` RGB** (`4×1` of `96×96`: `0` neutral closed, `1` half-open talk / half-lid blink, `2` natural open talk / calm blink, `3` dramatic battle shout / glare; `outROI_MAD == 0.00` on BOTH `f1` & `f2` via `tools/stabilize_portraits.py`)
- `public/assets/art/hud-<id>.png` — `36×36` RGB/RGBA (classic HUD icon)
- `public/assets/sprites/hand-clasps.png` — `64×96` RGBA (`4×6` of `16×16`: 4 grip styles `0:melee_closed, 1:heavy_twohand, 2:gun_trigger, 3:throw_pinch` × 6 hero rows; **rows 3–5 are already pre-reserved for future Heroes `#4–#6`!**)

Generate source sheets guided by `tools/generate_pose_guides.py`, register `<id>` in `tools/extract_ai_sprites.py` (gating `ignore_red_cloth = False` if the hero wears red/maroon primary garments!), and run:
```bash
python3 tools/extract_ai_sprites.py
python3 tools/stabilize_portraits.py
```
`extract_ai_sprites.py` automatically handles CC segmentation, 3-ring magenta despill, upper-torso centroid X-locking, `sel-out` contours + dark-fighter rim lift, and auto-emits all **64/64 `byFrame` NEAR-hand sockets** (verified `alpha > 0` by Gate 2) into `src/data/weaponSockets.ts`.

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
3. Add a matching entry to `PORTRAIT_IDS` in `src/scenes/BootScene.ts` (static `portrait-*` / `hud-*` preload — `hero-<id>.png` and `portrait-<id>-anim.png` preload automatically from `ROSTER_SLOTS`!), assign `handClaspRow: 3` (or `4`/`5`) in `src/data/weaponSockets.ts`, and add a `CharacterBrief` in `src/data/storyArc.ts` + `story/CHARACTER_BIBLES.md` for `/studio/` preview.

---

## 2. Adding a New 16-Frame Enemy, Boss, 6-Frame Biker, or Giant `colossus` Boss

All spritesheet dimensions, ground shadows, hurtbox radii, Z-depth tolerances, knockback resistance, super armor, popup heights, and stride coupling resolve automatically from **`src/data/entitySizes.ts`** via `resolveEntitySize(def)`.

### Unified Size-Class Table (`480×360` — v3.0 16-Frame `4×4` Standard)
| `sizeClass` | Sheet (`4×4` 16f v3.0) | Cell | `footAnchorY` | Target Height | Hurtbox (`RX × DY × HZ`) | Shadow (`W×H`) | `knockbackResist` | `superArmorHits` | Example Entities |
|---|---|---|---|---|---|---|---|---|---|
| `standard` | `480×480` (`4×4` 16f) | `120×120` | `114` | `82–91 px` | `22 × 16 × 78` | `38×10` | `0.00` | `0` | Corner, Subcrawl, Spati, Raver, ArtGoth, BlackMage (all 16f) |
| `heavy` | `576×576` (`4×4` 16f) | `144×144` | `136` | `98–106 px` | `30 × 20 × 94` | `50×13` | `0.35` | `1` | Docker, Darknut, Auld Jock, **Baki Hanma** (all 16f) |
| `large_boss` | `640×640` (`4×4` 16f) | `160×160` | `152` | `120–136 px` | `38 × 26 × 118` | `64×16` | `0.65` | `2` | **Conehead, Sven, Yujiro Hanma, J.K. Scowling** (all 16f) |
| `colossus` | `832×832` (`4×4` 16f) | `208×208` | `198` | `160–186 px` | `54 × 34 × 156` | `96×22` | `0.90` | `3` | **Future Giant Bosses (Mech / Kaiju / Dragon)** |
| `biker` | `864×120` (`6×1` 6f) | `144×120` | `114` | `88–92 px` | `34 × 18 × 72` | `68×14` | `0.50` | `1` | **Glasgow E-Biker, U8 Scooter, War-Boar Rider** (all 6f) |

### v3.0 16-Frame `4×4` Enemy & Boss Contracts (`ENEMY_EXTENDED_FRAMES` & `BOSS_EXTENDED_FRAMES`)
Both layouts are auto-detected by `BootScene.ts` and `/studio/` via `tools/extract_enemy_boss_v3.py`:
- **Regular Enemies & Minibosses (`ENEMY_EXTENDED_FRAMES`, `enemy-*.png` & `miniboss-jock.png`):**
  - `0` idle_0, `1` feet-locked breathing `idle_2` (`idle: [0, 1]`), `2` braced `guard` stance, `3` ready alt-idle, `4` attack1, `5` attack2, `6` hurt, `7` knockdown.
  - **Rows 2–3 (`8..15`):** Full **8-frame 3/4 opposite-leg walk cycle** (`halfLegIoU <= 0.68`, `torsoRet >= 0.84`, `footSpread <= 1px`, `headX <= 1.5px`; hover glide allowed on `enemy-blackmage`).
- **Flagship Bosses (`BOSS_EXTENDED_FRAMES`, `boss-*.png`):**
  - `0` idle_0, `3` breathing `idle_2` (`idle: [0, 3]`), `4` attack1, `5` attack2, `6` hurt, `7` knockdown, `14` bespoke `guard`, `15` dramatic Battle `roar` / Phase Transform.
  - **8-Frame 3/4 Walk (`[8, 9, 10, 11, 12, 13, 1, 2]`):** Opposite-leg bipedal walk (`halfLegIoU <= 0.68`, `torsoRet >= 0.84`, `footSpread <= 1px`; hover glide allowed on `boss-jk`).
- **6-Frame Mounted Bikers (`BIKER_SHEET`, `864×120` = `6×1` of `144×120`):**
  - `0..3` smooth **4-frame ride cycle** (`footSpread <= 1px`, `headX <= 1.5px`), `4` attack / brake wheelie, `5` hurt / dismount skid.
- **Calm 4-Frame Animated Portrait (`384×96` = `4×1` of `96×96`):** All 9 speakers (`3 Heroes + 5 Bosses + Elder Corvid`) ship `portrait-*-anim.png` strips (`0` neutral, `1` half-open, `2` open-talk, `3` dramatic shout/prophecy; `outROI_MAD == 0.00`), driven by `PortraitTalkController` across `CutsceneScene`, `HudScene`, `BanterOverlay`, `CorvidRitualScene`, and `/studio/`.

### Drop-In Recipe for a Giant `colossus` Boss (16-Frame `4×4`)
1. Generate a 16-frame (`4×4`, `832×832`, `208×208` cells, `footAnchorY=198`, target height `~172px`) sheet following `BOSS_EXTENDED_FRAMES` via `tools/extract_enemy_boss_v3.py`, plus `portrait-boss_<id>.png` (`96×96`), `portrait-boss-<id>-anim.png` (`384×96` via `tools/stabilize_portraits.py`), and `hud-boss_<id>.png` (`36×36`).
2. Add the key to `EnemyType` in `src/types/game.ts`, then register in `src/data/enemies.ts`:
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
     guardFrame: 14, // 14 for 4x4 16-frame extended bosses
     role: 'boss_yujiro'
   }
   ```
   `BootScene` automatically preloads `boss-giant_mech.png` at `208×208` and auto-registers 8f `walk`, 2f `idle`, `guard`, and `roar`; `EnemyEntity` spawns its `104×22` feathered `shadow-soft` contact shadow and 3-hit Super Armor; and `CombatSystem` scales hitboxes (`+58px` outer reach) and impact sparks (`1.85×`) with **zero engine edits**.

---

## 3. Adding a New Weapon (Weapon Combat 3.0 & 4-Archetype 3-Layer Rig)

v3.0 expands the arsenal to **12 weapons** (`ALL_WEAPON_IDS` in `src/data/items.ts`: 7 melee + 5 ranged/thrown) driven by one shared pure-TS solver **`resolveWeaponRigTransform()`** in `src/data/weaponSockets.ts` (used identically by `Fighter.ts` and `/studio/` Tab 1!) and 3-layer depth occlusion (`behindBody` -> Hero sprite -> foreground `hand-clasps.png`).

### The 4 Grip Archetypes (`WeaponGripArchetype`)
| Archetype | Clasp Style (`hand-clasps.png` col) | Examples | Rig Behavior |
|---|---|---|---|
| `melee_light` | `0` (`melee_closed`) | `cone_bat`, `lead_pipe`, `club_mate`, `ubahn_baton`, `hero_sword` | 45° diagonal hold, 3-hit swing arc, blitz & jump slash |
| `melee_heavy` | `1` (`heavy_twohand`) | `buster_blade` | Dedicated `f57` shoulder/hip rest (`behindBody` on Arin), heavy overhead cleave |
| `ranged_gun` | `2` (`gun_trigger`) | `synth_blaster`, `berlin_smg`, `arcane_repeater` | Horizontal 0° barrel hold, `f58` aim + `f59` fire recoil, muzzle flash & bolt spawn at exact `(muzzleX, muzzleY)`, ammo & burst fire |
| `thrown_pack` | `3` (`throw_pinch`) | `kunai`, `kunai_pack`, `irnbru_bombs` | Pinch hold, `f60->f61` throw windup/release, stacked ammo throws (or bouncing AOE fizz-grenade arc!) |

### Step 1 — Art Contract (`tools/extract_world_assets.py`)
- **Floor pickup icon:** append cell to `public/assets/sprites/items.png` (`648×36`, `18×1` of `36×36`) and add index to `ITEM_FRAMES`.
- **Held combat sprite:** append cell to `public/assets/sprites/held-weapons.png` (`720×60`, `12×1` of `60×60`) and record its exact measured `(gripX, gripY)` handle anchor and `(muzzleX, muzzleY)` tip/barrel pixel in `ITEM_DEFS`.
- **Ranged / Thrown FX:** reuse or append frames in `public/assets/sprites/fx-weapons.png` (`288×96`, `6×2` of `48×48`: muzzles, bolts, brass casing, fizz-bomb, splash, spinning kunai).
- Run `python3 tools/extract_world_assets.py` (enforces `0` empty cells, `0.00%` chroma, `0` stray islands `<= 8px`).

### Step 2 — Register Weapon Profile (`src/data/items.ts`)
Add the weapon ID to `ALL_WEAPON_IDS` / `ITEM_DEFS` with its `gripArchetype`, `(gripX, gripY)`, `(muzzleX, muzzleY)`, and either `weaponProfile` (melee), `rangedProfile` (guns), or `thrownProfile` (projectiles/grenades):
```ts
synth_blaster: {
  type: 'synth_blaster',
  frame: ITEM_FRAMES.synth_blaster,
  heldFrame: HELD_WEAPON_FRAMES.synth_blaster,
  label: 'SYNTH BLASTER',
  kind: 'weapon',
  value: 20,
  durability: 14, // ammo count
  rangeBonus: 0,
  slashColor: 0x38bdf8,
  weaponClass: 'light',
  gripArchetype: 'ranged_gun',
  gripX: 16,
  gripY: 40,
  muzzleX: 54,
  muzzleY: 22,
  rangedProfile: {
    ammo: 14,
    fireRateMs: 220,
    burstCount: 1,
    projectileSpeed: 460,
    damage: 20,
    spreadDeg: 2,
    pierce: false,
    recoilPx: 4,
    muzzleFrame: FX_WEAPON_FRAMES.muzzle_star,
    boltFrame: FX_WEAPON_FRAMES.bolt_laser,
    sfxFire: 'gun_laser',
    sfxEmpty: 'gun_empty_click'
  }
}
```
Drop `{ type: 'synth_blaster', x: ..., groundY: ... }` into any stage's `pickups` or `props[].drop` in `src/data/worlds.ts` — HUD icon, ammo counter, 3-layer hand-clasp rig, muzzle flash, brass/bolt FX, and Dev Studio Tab 1 inspector work automatically!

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
     ambientPreset: 'berlin_kotti_night',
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
   - `/?ff=reset` clears persisted `localStorage` overrides back to v3.0 defaults.

---

## 6. v3.0 Arcade Systems, Hybrid Studio Audio & Live Sandbox

- **Studio 1-Click Live Combat & Race Sandbox (`?stage=&hero=&weapon=`):**
  - Any stage (including `W2-R: RIFT HIGHWAY` and `W3-R: RETCON SPIRE ASCENT`!) launches directly via `BootScene -> StageRouter`:
    - `/?stage=w2-3&hero=brian&weapon=berlin_smg&boss=1&corvid=1`
    - `/?stage=w3-r&hero=danny&boss=1&corvid=1`
  - Valid heroes: `danny | brian | arin`. Valid starting weapons (`ALL_WEAPON_IDS`, 12 total): `cone_bat | lead_pipe | kunai | club_mate | ubahn_baton | hero_sword | buster_blade | synth_blaster | berlin_smg | arcane_repeater | kunai_pack | irnbru_bombs`.
- **v3.0 64-Frame Hero Sheets (`HERO_V3_SHEET`, `960×960`, `8×8`) + 16f Enemies/Bosses + 6f Bikers:**
  - All 3 heroes ship `960×960` 64-frame sheets with Row 7 dedicated weapon stances (`56..63`), 64/64 `weaponSockets.ts` NEAR-hand coordinates (`alpha > 0`), and foreground `hand-clasps.png` occlusion.
  - All 5 flagship bosses (`boss-*.png`), all 8 regular enemies (`enemy-*.png`) + `miniboss-jock.png` ship 16-frame `4×4` sheets with 8-frame 3/4 walks, and all 3 bikers (`biker-*.png`) ship 6-frame `864×120` sheets.
- **v3.0 Hybrid Studio-Rendered MP3 + Rebuilt Warm Web Audio Engine (`21` Tracks, `65` SFX):**
  - Web / GitHub Pages / Pi Zero 2 W lazy-stream 21 studio-mastered 96kbps VBR MP3s (`public/assets/audio/*.mp3`, `6.03 MiB`, sample-exact `loopStartSec`/`loopEndSec` in `src/audio/trackManifest.ts`, 2-track decoded LRU `< 9 MB` RAM, 180ms equal-power crossfades).
  - Offline single-file HTML (`npm run build:standalone`) deliberately excludes `assets/audio/*.mp3` (keeping `dist-standalone/streets-of-grump.html` cleanly `< 15.0 MiB`) and seamlessly runs the rebuilt Warm Web Audio v3 engine (band-limited `PeriodicWave` analog oscillators + anti-fatigue velvet master EQ), with click-free live A/B toggle to Classic 16-Bit YM2612 FM (`modernAudioMix`).
  - `65` dual-mode SFX including 5 new v3.0 weapon SFX (`gun_laser`, `gun_smg`, `gun_arcane`, `grenade_bounce`, `gun_empty_click`).
- **19 Runtime Feature Flags (`FeatureFlags.ts`):**
  - `17` default ON (including `bossIntroCards`, `superMeterMode`, `bonusRaceStage`, `bonusVerticalStage`, `inStageBanter`, `teamAssist`) and `2` default OFF (`coopFriendlyFire`, `piPerformanceMode`).
- **Persistent Arcade Cartridge Memory (`ProgressStore.ts`) & Plug-and-Play Controller Toast (`GamepadToast.ts`):**
  - Works uniformly across `'brawler'`, `'horizontal_race'`, and `'vertical_race'` modes (`S/A/B/C` per-stage grades + Top-5 cabinet leaderboard).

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

