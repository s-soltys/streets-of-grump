# Streets of Grump (v3.0) — Multi-Mode, Weapon Rig & Hybrid Audio Architecture

This document records the **v3.0 Systems Architecture** spanning Waves 4–6 for *Streets of Grump* (`480×360` modern-retro canvas, Phaser 4.3.0, TypeScript 5.7, Vite 6, targeting both desktop 60 fps and Raspberry Pi Zero 2 W).

---

## 1. Multi-Mode Stage & Campaign Routing (`src/systems/StageRouter.ts`)

v3.0 runs on a declarative **`StageMode`** on `StageDef` (`src/types/game.ts`):
- `'brawler'` -> **`StageScene`** (default when `mode` is omitted; 9 flagship beat 'em up stages across Worlds 1–3)
- `'horizontal_race'` -> **`HorizontalRaceScene`** (playable in **`W2-R: RIFT HIGHWAY`**, gated in linear campaign by `bonusRaceStage`)
- `'vertical_race'` -> **`VerticalRaceScene`** (playable in **`W3-R: RETCON SPIRE ASCENT`**, gated in linear campaign by `bonusVerticalStage`)
- `'roaming_boss'` -> **`RoamingBossScene`** (contract, `CameraDirector2D`, `StageBoundsProvider`, `colossus_arena` track, and grading ready via `RoamingBossArenaConfig`)

### Central Entry Points (`src/systems/StageRouter.ts`)
1. `resolveStageSceneKey(stageOrId, scenePlugin?)`: Maps `StageMode -> StageSceneKey` with a safe fallback to `'StageScene'` if a future mode scene is not yet registered.
2. `launchStage(fromScene, stageOrId, initData?, { transitionMs, respectCampaignFlag })`: Single entry point used by `BootScene` deep links (`?stage=w2-r`, `?stage=w3-r&boss=1&corvid=1`, `?stage=w2-3&hero=brian&weapon=berlin_smg&boss=1`), `CharacterSelectScene`, `CutsceneScene`, `CorvidRitualScene`, `StageClearScene`, and `PauseScene` restarts. Honors optional `stage.campaignFeatureFlag` gating (`bonusRaceStage`, `bonusVerticalStage`) during linear campaign progression while keeping Stage Select & `/studio/` always accessible.
3. `advanceAfterCutscene(fromScene, cutsceneDef, transitionMs)`: Evaluates `CutsceneDef.conditionalNext` (used by `berlin_hanma_exit` -> `rift_highway_intro -> W2-R` when `bonusRaceStage` is ON) and routes cleanly across `'StageRouter' | 'StageScene' | 'HorizontalRaceScene' | 'VerticalRaceScene' | 'RoamingBossScene'`.
4. `advanceAfterStageClear(fromScene, clearedStageId)`: Central post-clear campaign router wiring `W3-2 -> bonusVerticalStage ? spire_ascent_intro -> W3-R -> W3-3 : W3-3`, scaling dynamically against `WORLDS.length`.

### Decoupled Parallel Overlay Scenes (`HudScene` & `PauseScene`)
- **`HudScene`** accepts `HudInitData = { sourceSceneKey?: StageSceneKey; mode?: StageMode }`, subscribes dynamically to `this.scene.get(sourceSceneKey)?.events` for `'hud:update'` and `'hud:banter'`, dirty-checks all fill/stroke/tint updates for Pi Zero 2 W zero-churn rendering, displays ammo/durability across all 12 melee/ranged/thrown weapons, and cleans up all listeners + `BanterOverlay` on `SHUTDOWN`.
- **`PauseScene`** accepts `PauseSceneData = { stageId, stageTitle?, parentSceneKey?, hasHudScene? }`, **pauses and resumes `HudScene` alongside `parentSceneKey`** (freezing `BanterOverlay` timers & preventing duplicate gamepad toasts), and restarts cleanly through `StageRouter.launchStage`.

---

## 2. Modular Brawler, Weapon Rig v3.0, Calm Portraits & Shared Race Decomposition

v3.0 keeps scene files lean and zero-duplication across brawler, horizontal race, vertical shmup, Dev Studio, and future roaming-boss modes:

| Module | Ownership |
|---|---|
| `src/types/game.ts` | Shared contracts: `StageMode`, `StageBoundsProvider`, `HorizontalRaceConfig`, `VerticalRaceConfig`, `RoamingBossArenaConfig`, `MusicTrack` (21), `SfxName` (65), `PlayerInputState` (`justDodgeButton`, `justPause`) |
| `src/data/weaponSockets.ts` | **Single Source of Truth Weapon Rig Solver (`resolveWeaponRigTransform()`):** 64/64 guide-anchored NEAR-hand `byFrame` sockets per hero (`alpha > 0`), 4 grip archetypes (`melee_light`, `melee_heavy`, `ranged_gun`, `thrown_pack`), 3-layer occlusion (`behindBody` -> hero -> foreground `hand-clasps.png`), and world-space `(muzzleX, muzzleY)` calculation shared 1:1 between `Fighter.ts` and `/studio/` Tab 1 |
| `src/data/items.ts` | **12-Weapon Arsenal (`ALL_WEAPON_IDS`):** 7 melee + 5 v3.0 shooting/multi-throw (`synth_blaster`, `berlin_smg`, `arcane_repeater`, `kunai_pack`, `irnbru_bombs`) with measured `(gripX, gripY)`, `(muzzleX, muzzleY)`, `rangedProfile`, and `thrownProfile` |
| `src/systems/PortraitTalkController.ts` | **Calm 4-Frame Portrait Engine (`384×96`):** Vowel/syllable-aware `0 -> 1 -> 2 -> 1 -> 0` mouth envelope, Brian-only serene eye-blink cadence, zero vertical bounce, and strict isolation of `f3` Battle Shout (shared by `CutsceneScene`, `BanterOverlay`, `CorvidRitualScene`, and `/studio/` Tab 2) |
| `src/systems/FeatureFlags.ts` | **19 Runtime Feature Flags** (`17` default ON incl. `bossIntroCards` & `superMeterMode`; `2` default OFF: `coopFriendlyFire`, `piPerformanceMode`) with live URL `?ff=` sync across Title, Pause, and `/studio/` Tab 5 |
| `src/systems/StageRouter.ts` | Multi-mode scene resolution & campaign graph progression (`bonusRaceStage`, `bonusVerticalStage`) |
| `src/systems/CameraDirector.ts` | 1D scrolling brawler camera implementing `StageBoundsProvider` |
| `src/systems/CameraDirector2D.ts` | Zero-alloc 2D arena camera implementing `StageBoundsProvider` (`bossWeight=0.32 -> 0.18` on wide 2P split `>340px`, `+28px` HUD top bias, `±208px X / ±130px Y` 2P soft tether, exponential damping `5.5`, `piPerf` `1.0×` zoom lock, `isPointOffscreen()`) |
| `src/systems/FighterController.ts` | Decoupled player input-to-state transitions consuming `getBounds: () => StageBoundsProvider`, Just-Evade counter cancel, Sprint, Dodge/Roll, Unarmed Back-Attack, Grapple/Throw, Ranged Fire / Multi-Throw, Specials, Swap, Pickup |
| `src/systems/BossEventDirector.ts` | Optional `bossIntroCards` banners, mid-wave reinforcements, Hanma Duo alternation & Yujiro sky-drop, W2-2 scripted defeat, J.K. Phase 2 meteors (self-pruning `Set` timers/rings), combat music intensity (`0\|1\|2`) |
| `src/systems/SuperMeterSystem.ts` | Pure-TS Star Super Meter (`0..100` per player, default ON via `superMeterMode`; zero gain on specials, 75% Corvid gold notch, 100% refill on respawn/continue) |
| `src/systems/TeamAssistSystem.ts` | Benched-hero drive-by Tag Assist strikes (`8s` cooldown, gated by `teamAssist`, `armor_absorb` SFX, wall-juggle launch windows) |
| `src/systems/BanterOverlay.ts` | Non-blocking bottom-right (`x=282..474, y=306..356`, `192×50`) comic banter popup hosted in `HudScene` (shared across `StageScene`, `HorizontalRaceScene` & `VerticalRaceScene`; `52` ASCII lines `<=46` chars; `PortraitTalkController` smooth speech) |
| `src/systems/RaceWeaponPatterns.ts` & `RaceModeHelpers.ts` | Shared zero-alloc racing/shmup helpers & hero weapon patterns (`'right'` & `'up'` axes) consumed by BOTH `HorizontalRaceScene` & `VerticalRaceScene` |
| `src/systems/CombatSystem.ts` | Hitbox evaluation, melee arcs, ranged/thrown projectile & fizz-grenade AOE resolution, armor break, wall-bounce juggle rewards, scoring & FX |
| `src/systems/StageParallaxRenderer.ts` | 5-layer depth-separated parallax + weather/lighting renderer |

---

## 3. Multi-Mode Race & Vertical Shmup Architecture

### A. Horizontal Race (`HorizontalRaceScene.ts` — `W2-R: RIFT HIGHWAY`)
- **Canvas & Lanes:** `480×360` with 5 smooth horizontal lanes (`laneYs = [212, 242, 272, 302, 332]`, steering `x in [44..290]`, `y in [204..336]`).
- **Controls & Co-op:** 1P/2P twin hover-bikes via `RaceModeHelpers.ts`, `Attack` auto-fire, `Jump` hover-hop over Violet Rift Barriers & Boost Ramps, `Special`/`Dodge` Turbo Ram Shield, `Swap` 600ms live Driver Swap, independent 2P rejoin, `RETCON TURRET` chase boss.
- **Deep Links:** `?stage=w2-r`, `?stage=w2-r&corvid=1`, `?stage=w2-r&boss=1`.

### B. Vertical Sky-Ascent Shmup (`VerticalRaceScene.ts` — `W3-R: RETCON SPIRE ASCENT`)
- **Campaign Placement:** Bridges `W3-2: CRYSTAL AIRSHIP` -> `spire_ascent_intro` -> `W3-R` -> `W3-3: RETCON SPIRE THRONE` (controlled by `bonusVerticalStage` feature flag, default ON; always accessible from Stage Select & `/studio/`).
- **Canvas, Corridor & Lanes:** `480×360` vertical scrolling corridor (`roadMinX=80..roadMaxX=400`, `320px`-wide orthographic `road-spire-ascent.png` flanked by mirrored `wall-spire-ascent.png` buttresses at `0.55×` scroll over reused `sky-fantasy-storm.png`), 5 vertical spire lanes (`laneXs = [96, 168, 240, 312, 384]`), 8-way steering (`x in [76..404]`, `y in [112..330]`) with `±10°` roll bank (`vertical-bikes.png`, nose-locked `minY=6px` across Danny/Brian/Arin).
- **Mechanics:** Upward auto-fire via `RaceWeaponPatterns.ts` (`'up'`), `7.5s` Spread-Shot Orb, `Jump` `280ms` Arcane Barrel-Roll Vault (`z=52px`), `Special`/`justDodgeButton` Solar Updraft Turbo Ram (`SKY RAM! +400`), Wind Boost Pads, Arcane Aegis Shield Orb (`70px` bullet-clear), Irn-Bru Heal Orb, and **`SPIRE GATEKEEPER GOLEM`** mini-boss (`440/540 HP`).
- **Deep Links:** `?stage=w3-r&corvid=1`, `?stage=w3-r&boss=1&corvid=1`, `?scene=VerticalRaceScene`.

---

## 4. 64-Frame V3 Heroes, 16-Frame Combatants, 6-Frame Bikers & 4-Frame Calm Portraits

- **100% 64-Frame V3 Playable Roster (`hero-danny.png`, `hero-brian.png`, `hero-arin.png`):**
  - All 3 heroes ship `960×960` (`8×8` of `120×120`, strictly `< 1024px`, enforced by `qa:assets --require-v3-heroes`), adding Row 7 dedicated weapon mastery (`f56..f63`) on top of V2's 10f walk, 6f head-locked sprint, 4f full-volume dodge roll, 4f feet-pinned idle, smeared combos, and `back_attack`.
  - Complete **64/64 `byFrame` NEAR-hand sockets** (`alpha > 0`) in `src/data/weaponSockets.ts` paired with foreground `hand-clasps.png` (`64×96`, `4×6` of `16×16`) and `fx-weapons.png` (`288×96`, `6×2` of `48×48`).
- **100% 16-Frame Bosses & Enemies + 6-Frame Bikers (`tools/extract_enemy_boss_v3.py`):**
  - All 5 flagship bosses (`boss-*.png`) run 8-frame 3/4 walks (`[8..13, 1, 2]`) + `idle_2` (`f3`) + `guard` (`f14`) + `roar` (`f15`).
  - All 8 regular enemies (`enemy-*.png`) + `miniboss-jock.png` run 16-frame `4×4` sheets with 8-frame 3/4 walks (`[8..15]`) + `idle_2` (`f1`) + `guard` (`f2`).
  - All 3 mounted bikers (`biker-*.png`) run 6-frame `864×120` sheets with smooth 4-frame rides (`[0..3]`), `attack` (`f4`), and `hurt` (`f5`).
- **Calm 4-Frame Portrait Pipeline (`tools/stabilize_portraits.py` + `PortraitTalkController.ts`):**
  - All 9 speakers ship `384×96` (`4×1`) strips with exact **`outROI_MAD == 0.00`** on BOTH `f1` (half-open) and `f2` (open talk), monotonic interior delta `0 < f1 < f2 <= 36.0`, and isolated `f3` battle shout/glare/prophecy.

---

## 5. Hybrid Studio MP3 + Rebuilt Warm Web Audio v3 Engine (21 Tracks / 65 SFX)

- **Option C Hybrid Streaming Architecture (`src/audio/fmSynth.ts`, `src/audio/trackManifest.ts`, `tools/render_soundtrack.py`):**
  - **Online / Desktop / GitHub Pages / Pi Zero 2 W (`modern`):** Lazy-fetches 21 studio-mastered 96kbps VBR MP3s (`public/assets/audio/*.mp3`, `6.03 MiB <= 6.5 MiB`), decodes via `decodeAudioData()`, loops sample-exactly via `loopStartSec`/`loopEndSec` inside a **2-track LRU cache (`< 9 MB` RAM)** with 180ms equal-power crossfades, and routes through the shared `musicMixFilter` (preserving 650Hz Pause muffle!), warm dynamic combat EQ, and live FFT `AnalyserNode`.
  - **Offline Single-File Standalone HTML (`tools/build_standalone.py`):** Explicitly excludes `assets/audio/*.mp3` so `dist-standalone/streets-of-grump.html` stays cleanly `< 15.0 MiB` and automatically plays the rebuilt **Warm Web Audio v3 Engine** (band-limited `PeriodicWave` analog wavetables + anti-fatigue velvet EQ: `-4.0 dB @ 3.2 kHz`, `-2.8 dB @ 9.5 kHz`, `14.5 kHz` LPF, 7 persistent shared DSP buses).
  - **Classic Mode (`modernAudioMix: false`):** Live click-free A/B switch to warm 16-bit YM2612 FM.
  - **65 Dual-Mode SFX (`src/audio/sfx.ts`):** Adds `gun_laser`, `gun_smg`, `gun_arcane`, `grenade_bounce`, and `gun_empty_click` across Modern and Classic modes.
  - **Hard Acoustic CI Gate (`tools/qa_audio_audit.py`):** All 21 MP3s verified for Centroid `850–1650 Hz`, `2.5–6.5 kHz <= 5.5%`, Harsh/Body `<= -10.5 dB`, `-14.0 ± 1.2 LUFS`, True Peak `<= -0.8 dBTP` (`0` clips), and Loop-Seam `< -42 dB`.

---

## 6. Pi Zero 2 W VRAM, Audio & Single-File Standalone Budget Guardrails

| Metric | v1.2 (`5cea056`) | v2.0 Wave 4 | v2.1 Wave 5 | v3.0 Wave 6 Actual | Hard Guardrail |
|---|---|---|---|---|---|
| Active Runtime PNGs | `105` | `109` | `113` | **`115`** *(100% BootScene parity)* | Zero missing / orphaned PNGs |
| Uncompressed RGBA8 VRAM | `45.79 MB` | `50.30 MB` | `52.57 MB` | **`59.35 MB`** *(`4.65 MB` under WARN)* | **WARN `64 MB` / FAIL `72 MB`** |
| Max Single Texture Edge | `1224×96` | `1224×96` | `1224×96` | **`1224×96`** *(V3 heroes `960×960`)* | **`<= 1280px`** (Pi VideoCore IV safe) |
| Studio MP3 Soundtrack (21) | — | — | — | **`6.03 MiB`** *(`< 9 MB` 2-track LRU RAM)* | **`<= 6.5 MiB`** disk / 2-track LRU |
| Offline Standalone HTML | `11.76 MiB` | `12.69 MiB` | `13.31 MiB` | **`14.01 MiB`** *(`0` embedded MP3s)* | **WARN `15.0 MiB` / FAIL `16.0 MiB`** |
| Web Audio Fallback Voices | `<= 34` / `<= 22` | `<= 36` / `<= 22` | `<= 36` / `<= 22` | **`<= 36` / `<= 22` lowCpu** | Zero voice theft; 7 persistent DSP buses |


