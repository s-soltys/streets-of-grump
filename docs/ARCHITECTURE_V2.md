# Streets of Grump (v2.1) — Multi-Mode & Modular Architecture

This document records the **v2.1 Multi-Mode Systems Architecture** spanning Waves 4–5 for *Streets of Grump* (`480×360` modern-retro canvas, Phaser 4.3.0, TypeScript 5.7, Vite 6, targeting both desktop 60 fps and Raspberry Pi Zero 2 W).

---

## 1. Multi-Mode Stage & Campaign Routing (`src/systems/StageRouter.ts`)

Prior to v2.0, eight scenes hardcoded transitions directly to `'StageScene'`, preventing alternative stage modes from integrating cleanly with campaign flow, Pause, HUD, or deep links.

v2.1 runs on a declarative **`StageMode`** on `StageDef` (`src/types/game.ts`):
- `'brawler'` -> **`StageScene`** (default when `mode` is omitted; 9 flagship beat 'em up stages across Worlds 1–3)
- `'horizontal_race'` -> **`HorizontalRaceScene`** (playable in **`W2-R: RIFT HIGHWAY`**, gated in linear campaign by `bonusRaceStage`)
- `'vertical_race'` -> **`VerticalRaceScene`** (playable in **`W3-R: RETCON SPIRE ASCENT`**, gated in linear campaign by `bonusVerticalStage`)
- `'roaming_boss'` -> **`RoamingBossScene`** (contract, `CameraDirector2D`, `StageBoundsProvider`, `colossus_arena` track, and grading ready via `RoamingBossArenaConfig`)

### Central Entry Points (`src/systems/StageRouter.ts`)
1. `resolveStageSceneKey(stageOrId, scenePlugin?)`: Maps `StageMode -> StageSceneKey` with a safe fallback to `'StageScene'` if a future mode scene is not yet registered.
2. `launchStage(fromScene, stageOrId, initData?, { transitionMs, respectCampaignFlag })`: Single entry point used by `BootScene` deep links (`?stage=w2-r`, `?stage=w3-r&boss=1&corvid=1`), `CharacterSelectScene`, `CutsceneScene`, `CorvidRitualScene`, `StageClearScene`, and `PauseScene` restarts. Honors optional `stage.campaignFeatureFlag` gating (`bonusRaceStage`, `bonusVerticalStage`) during linear campaign progression while keeping Stage Select & `/studio/` always accessible.
3. `advanceAfterCutscene(fromScene, cutsceneDef, transitionMs)`: Evaluates `CutsceneDef.conditionalNext` (used by `berlin_hanma_exit` -> `rift_highway_intro -> W2-R` when `bonusRaceStage` is ON) and routes cleanly across `'StageRouter' | 'StageScene' | 'HorizontalRaceScene' | 'VerticalRaceScene' | 'RoamingBossScene'`.
4. `advanceAfterStageClear(fromScene, clearedStageId)`: Central post-clear campaign router wiring `W3-2 -> bonusVerticalStage ? spire_ascent_intro -> W3-R -> W3-3 : W3-3`, scaling dynamically against `WORLDS.length`.

### Decoupled Parallel Overlay Scenes (`HudScene` & `PauseScene`)
- **`HudScene`** accepts `HudInitData = { sourceSceneKey?: StageSceneKey; mode?: StageMode }`, subscribes dynamically to `this.scene.get(sourceSceneKey)?.events` for `'hud:update'` and `'hud:banter'`, dirty-checks all fill/stroke/tint updates for Pi Zero 2 W zero-churn rendering, and cleans up all listeners + `BanterOverlay` on `SHUTDOWN`.
- **`PauseScene`** accepts `PauseSceneData = { stageId, stageTitle?, parentSceneKey?, hasHudScene? }`, **pauses and resumes `HudScene` alongside `parentSceneKey`** (freezing `BanterOverlay` timers & preventing duplicate gamepad toasts), and restarts cleanly through `StageRouter.launchStage`.

---

## 2. Modular Brawler, Camera2D & Shared Race Decomposition

v2.1 keeps scene files lean and zero-duplication across brawler, horizontal race, vertical shmup, and future roaming-boss modes:

| Module | Ownership |
|---|---|
| `src/types/game.ts` | Shared contracts: `StageMode`, `StageBoundsProvider`, `HorizontalRaceConfig`, `VerticalRaceConfig`, `RoamingBossArenaConfig`, `MusicTrack` (21), `SfxName` (60), `PlayerInputState` (`justDodgeButton`, `justPause`) |
| `src/systems/StageRouter.ts` | Multi-mode scene resolution & campaign graph progression (`bonusRaceStage`, `bonusVerticalStage`) |
| `src/systems/CameraDirector.ts` | 1D scrolling brawler camera implementing `StageBoundsProvider` |
| `src/systems/CameraDirector2D.ts` | Zero-alloc 2D arena camera implementing `StageBoundsProvider` (`bossWeight=0.32 -> 0.18` on wide 2P split `>340px`, `+28px` HUD top bias, `±208px X / ±130px Y` 2P soft tether, exponential damping `5.5`, `piPerf` `1.0×` zoom lock, `isPointOffscreen()`) |
| `src/systems/FighterController.ts` | Decoupled player input-to-state transitions consuming `getBounds: () => StageBoundsProvider` (zero code duplication between `StageScene` and future `RoamingBossScene`), Just-Evade counter cancel, Sprint, Dodge/Roll, Unarmed Back-Attack, Grapple/Throw, Specials, Swap, Pickup |
| `src/systems/BossEventDirector.ts` | Boss banners/taglines, mid-wave reinforcements, Hanma Duo alternation & Yujiro sky-drop, W2-2 scripted defeat, J.K. Phase 2 meteors (self-pruning `Set` timers/rings), combat music intensity (`0\|1\|2`) |
| `src/systems/SuperMeterSystem.ts` | Pure-TS Star Super Meter (`0..100` per player, gated by `superMeterMode`; zero gain on specials, 75% Corvid gold notch, 100% refill on respawn/continue) |
| `src/systems/TeamAssistSystem.ts` | Benched-hero drive-by Tag Assist strikes (`8s` cooldown, gated by `teamAssist`, `armor_absorb` SFX, wall-juggle launch windows) |
| `src/systems/BanterOverlay.ts` | Non-blocking bottom-right (`x=282..474, y=306..356`, `192×50`) comic banter popup hosted in `HudScene` (shared across `StageScene`, `HorizontalRaceScene` & `VerticalRaceScene`; `52` ASCII lines `<=46` chars; priority interrupt support; `190ms` calm syllable cadence) |
| `src/systems/RaceWeaponPatterns.ts` | Hero-specific shooting patterns (`buildRaceShotSpecs` supporting `'right'` & `'up'` axes) & Turbo Ram Shield config |
| `src/systems/RaceModeHelpers.ts` | Shared zero-alloc racing/shmup helpers consumed by BOTH `HorizontalRaceScene` & `VerticalRaceScene`: 1P/2P live driver swap (`600ms` CD), `5 HP/s` bench gray-health regen, auto-tag-in, independent 2P Co-op continue rejoin, fair alternating living-player targeting, Continue/GameOver controller, reusable `RaceHudSnapshotBuilder` & hoisted `compactInPlace` predicates |
| `src/systems/CombatSystem.ts` | Hitbox evaluation, weapon arcs, armor break, wall-bounce juggle rewards, scoring & FX |
| `src/systems/StageParallaxRenderer.ts` | 5-layer depth-separated parallax + weather/lighting renderer |

---

## 3. Multi-Mode Race & Vertical Shmup Architecture

### A. Horizontal Race (`HorizontalRaceScene.ts` — `W2-R: RIFT HIGHWAY`)
- **Canvas & Lanes:** `480×360` with 5 smooth horizontal lanes (`laneYs = [212, 242, 272, 302, 332]`, steering `x in [44..290]`, `y in [204..336]`).
- **Controls & Co-op:** 1P/2P twin hover-bikes via `RaceModeHelpers.ts`, `Attack` auto-fire, `Jump` hover-hop over Violet Rift Barriers & Boost Ramps, `Special`/`Dodge` Turbo Ram Shield, `Swap` 600ms live Driver Swap, independent 2P rejoin, `RETCON TURRET` chase boss.
- **Deep Links:** `?stage=w2-r`, `?stage=w2-r&corvid=1`, `?stage=w2-r&boss=1`.

### B. Vertical Sky-Ascent Shmup (`VerticalRaceScene.ts` — `W3-R: RETCON SPIRE ASCENT`)
- **Campaign Placement:** Bridges `W3-2: CRYSTAL AIRSHIP` -> `spire_ascent_intro` -> `W3-R` -> `W3-3: RETCON SPIRE THRONE` (controlled by `bonusVerticalStage` feature flag, default ON; always accessible from Stage Select & `/studio/`).
- **Canvas, Corridor & Lanes:** `480×360` vertical scrolling corridor (`roadMinX=80..roadMaxX=400`, `320px`-wide orthographic `road-spire-ascent.png` flanked by mirrored `wall-spire-ascent.png` buttresses at `0.55×` scroll over reused `sky-fantasy-storm.png`), 5 vertical spire lanes (`laneXs = [96, 168, 240, 312, 384]`), 8-way steering (`x in [76..404]`, `y in [112..330]`) with `±10°` roll bank (`vertical-bikes.png`, nose-locked `minY=6px` across Danny/Brian/Arin!).
- **Mechanics:** Upward auto-fire via `RaceWeaponPatterns.ts` (`'up'`), `7.5s` Spread-Shot Orb (`+2` angled wing shots & `+25%` cadence), `Jump` `280ms` Arcane Barrel-Roll Vault (`z=52px`) vaulting Arcane Lightning Walls, `Special`/`justDodgeButton` Solar Updraft Turbo Ram (`SKY RAM! +400`), Wind Boost Pads (`3–5` Golden Star Gate chains), Arcane Aegis Shield Orb (`70px` bullet-clear), Irn-Bru Heal Orb, and climactic **`SPIRE GATEKEEPER GOLEM`** mini-boss (`440/540 HP`, Twin Eye-Beam, Pillar Barrage, Phase-2 radial 8-way orb ring).
- **HUD & Grading:** Reuses `HudScene({ sourceSceneKey: 'VerticalRaceScene', mode: 'vertical_race' })`, `BanterOverlay` (`10` W3-R banter lines), `PauseScene`, and `StageClearScene` vertical-race S/A/B/C grading.
- **Deep Links:** `?stage=w3-r&corvid=1`, `?stage=w3-r&boss=1&corvid=1`, `?scene=VerticalRaceScene`.

---

## 4. All 3 56-Frame HD Heroes & Portrait Anti-Fidget Standards

- **100% 56-Frame HD Playable Roster (`hero-danny.png`, `hero-brian.png`, `hero-arin.png`):**
  - All 3 heroes now ship `960×840` (`8×7` of `120×120`, auto-detected in `BootScene.ts` via `tex.frameTotal - 1 >= 56` and strictly enforced by `qa:assets --require-v2-heroes`).
  - Unified `HERO_V2_FRAMES` breakdowns: 10-frame 3/4 walk (`[0..7, 29, 30]`), 6-frame sprint (`34..39`), 4-frame full-volume dodge roll (`40..43`, `D1 >= 40px`), 4-frame breathing/cloth idle (`[8, 9, 10, 31]`, `I0 != I3 >= 100px`), 4-frame jump arc (`32, 11, 33, 12`), top-layer CPS-2 punch smears (`48, 50 >= 35px`), height-locked `special_def` (`24 <-> 47`, `|dH| <= 12px`), and bespoke `back_attack` (`51`).
  - `WEAPON_SOCKETS` (`src/data/weaponSockets.ts`) ships complete `walkFrames[10]`, `sprintFrames[6]`, and `weaponMid` sockets for Danny, Brian, and Arin.
- **Calm Portrait Cadence:** All 9 stabilized `288×96` portrait strips lock `outROI_MAD = 0.00`, enforce `f0` closed / `f1` speaking polarity (fixed on Yujiro; tight eye-slit mask on Brian), and run calm `170–195ms` syllable dwell with zero vertical bounce.

---

## 5. Audio Engine v2.1 (21 Tracks / 60 Dual-Mode SFX)

- **7 Persistent Shared DSP Buses (`src/audio/fmSynth.ts`):** `guitarLeadAmpBus`, `guitarRhythmAmpBus`, `hornBus`, `rotaryBus`, `'80s Stereo Chorus Bus` (`chorusIn/Out`), `talkboxBus` (4-vowel parallel-bandpass formants), and `acidDriveBus` (asymmetric diode clipper) — **0 per-note WaveShaper or slow-LFO allocations**.
- **21 Multi-Section Tracks (`src/audio/tracks.ts`):** Adds `spire_ascent` (`W3-R`, 156 BPM, *The Prodigy / Roxette / Metal Slug*) and `colossus_arena` (`RoamingBossScene`, 136 BPM, *Poets of the Fall (Old Gods of Asgard) / Metal Slug / NSP*), plus full Wave 5 homage rewrites across `title`, `glasgow_street`, `glasgow_subway` (with *The Jesus and Mary Chain* fuzz-wall + *Just Like Honey* beat), `corvid_sanctuary`, `berlin_street`, `berlin_club`, and `boss`. All 21 tracks stay within **`±1.5 dB`** Modern ↔ Classic parity (`max 1.22 dB`).
- **60 Dual-Mode SFX (`src/audio/sfx.ts`):** Adds `wind_boost`, `golem_roar`, `shield_pickup`, and `colossus_stomp` across Modern Band & Classic 16-Bit modes with cooldown guards and `attachCleanup` GC hygiene.

---

## 6. Pi Zero 2 W VRAM & Single-File Standalone Budget Guardrails

| Metric | v1.2 Baseline (`5cea056`) | v2.0 Wave 4 | v2.1 Wave 5 Actual | Hard Guardrail |
|---|---|---|---|---|
| Active Runtime PNGs | `105` | `109` | **`113`** *(100% BootScene parity)* | Zero missing / orphaned PNGs |
| Uncompressed RGBA8 VRAM | `45.79 MB` | `50.30 MB` | **`52.57 MB`** *(`11.43 MB` under WARN)* | **WARN `64 MB` / FAIL `72 MB`** |
| Max Single Texture Edge | `1224×96` (`props.png`) | `1224×96` | **`1224×96`** *(HD heroes `960×840`)* | **`<= 1280px`** (Pi VideoCore IV safe) |
| Standalone Offline HTML | `11.76 MB` | `12.69 MB` | **`~13.1 MB`** | **WARN `15.0 MB` / FAIL `16.0 MB`** |
| Web Audio Music Voices | `<= 34` / `<= 22` lowCpu | `<= 36` / `<= 22` lowCpu | **`<= 36` / `<= 22` lowCpu** | Zero voice theft; 7 persistent DSP buses |

