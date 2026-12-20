# Streets of Grump (v2.0) — Multi-Mode & Modular Architecture

This document records the **v2.0 Multi-Mode Systems Architecture** introduced in Wave 4 for Streets of Grump (`480×360` modern-retro canvas, Phaser 4.3.0, TypeScript 5.7, Vite 6, targeting both desktop 60 fps and Raspberry Pi Zero 2 W).

---

## 1. Multi-Mode Stage & Campaign Routing (`src/systems/StageRouter.ts`)

Prior to v2.0, eight scenes hardcoded transitions directly to `'StageScene'`, preventing alternative stage modes from integrating cleanly with campaign flow, Pause, HUD, or deep links.

v2.0 introduces a declarative **`StageMode`** on `StageDef` (`src/types/game.ts`):
- `'brawler'` -> **`StageScene`** (default when `mode` is omitted; 100% backwards-compatible)
- `'horizontal_race'` -> **`HorizontalRaceScene`** (active in v2.0 for **`W2-R: RIFT HIGHWAY`**)
- `'vertical_race'` -> **`VerticalRaceScene`** (template & config contract ready via `VerticalRaceConfig`)
- `'roaming_boss'` -> **`RoamingBossScene`** (template & config contract ready via `RoamingBossArenaConfig`)

### Central Entry Points (`src/systems/StageRouter.ts`)
1. `resolveStageSceneKey(stageOrId, scenePlugin?)`: Maps `StageMode -> StageSceneKey` with a safe fallback to `'StageScene'` if a future mode scene is not yet registered.
2. `launchStage(fromScene, stageOrId, initData?, { transitionMs, respectCampaignFlag })`: Single entry point used by `BootScene` deep links (`?stage=w2-r`), `CharacterSelectScene`, `CutsceneScene`, `CorvidRitualScene`, `StageClearScene`, and `PauseScene` restarts. Honors optional `stage.campaignFeatureFlag` gating during linear campaign progression while keeping Stage Select & `/studio/` always accessible.
3. `advanceAfterCutscene(fromScene, cutsceneDef, transitionMs)`: Evaluates optional `CutsceneDef.conditionalNext` (used by `berlin_hanma_exit` to branch into `rift_highway_intro -> W2-R` when `bonusRaceStage` is ON, or straight to `WorldMapScene -> fantasy_intro` when OFF) and delegates stage launches through `launchStage`.
4. `advanceAfterStageClear(fromScene, clearedStageId)`: Central post-clear campaign router replacing hardcoded per-stage branches in `StageClearScene`.

### Decoupled Parallel Overlay Scenes (`HudScene` & `PauseScene`)
- **`HudScene`** accepts `HudInitData = { sourceSceneKey?: StageSceneKey; mode?: StageMode }`, subscribes dynamically to `this.scene.get(sourceSceneKey)?.events` for `'hud:update'` and `'hud:banter'`, and cleans up all listeners + `BanterOverlay` on `SHUTDOWN`.
- **`PauseScene`** accepts `PauseSceneData = { stageId, stageTitle?, parentSceneKey?, hasHudScene? }`, resuming/stopping the exact active gameplay scene and restarting cleanly through `StageRouter.launchStage`.

---

## 2. Modular Brawler Decomposition

To prevent `StageScene.ts` (which grew to 2,376 LOC in v1.2) from becoming an unmaintainable monolith while adding later-era beat 'em up mechanics, v2.0 splits responsibilities into focused, cohesive modules:

| Module | Ownership |
|---|---|
| `src/systems/StageRouter.ts` | Multi-mode scene resolution & campaign graph progression |
| `src/systems/FighterController.ts` | Player input-to-state transitions (3-hit & weapon combos, Blitz, Sprint, Tactical Dodge/Roll, Unarmed Back-Attack, Grapple/Throw, Specials, Swap, Pickup) |
| `src/systems/BossEventDirector.ts` | Boss banners/taglines, mid-wave reinforcements, Hanma Duo alternation & Yujiro sky-drop, W2-2 scripted defeat, J.K. Phase 2 meteors, combat music intensity (`0\|1\|2`) |
| `src/systems/SuperMeterSystem.ts` | Pure-TS Star Super Meter (`0..100` per player, gated by `superMeterMode` feature flag; zero Phaser dependencies) |
| `src/systems/TeamAssistSystem.ts` | Benched-hero drive-by Tag Assist strikes (`8s` cooldown, gated by `teamAssist` feature flag) |
| `src/systems/BanterOverlay.ts` | Non-blocking bottom-right (`x=282..474, y=312..354`) comic banter popup hosted in `HudScene` (shared across `StageScene` & `HorizontalRaceScene`, gated by `inStageBanter`) |
| `src/systems/RaceWeaponPatterns.ts` | Hero-specific shooting patterns & Turbo Ram Shield config (shared by `HorizontalRaceScene` and future `VerticalRaceScene`) |
| `src/systems/CombatSystem.ts` | Hitbox evaluation, weapon arcs, armor break, wall-bounce juggle rewards, scoring & FX |
| `src/systems/StageParallaxRenderer.ts` | 5-layer depth-separated parallax + weather/lighting renderer |

---

## 3. Horizontal Race Architecture (`HorizontalRaceScene.ts` — `W2-R: RIFT HIGHWAY`)

- **Canvas & Lanes:** `480×360` with 5 smooth horizontal lanes (`laneYs = [212, 242, 272, 302, 332]`, steering `x in [44..290]`, `y in [204..336]`).
- **1P & 2P Co-op:** Twin independent hover-bikes sharing `SessionStore` team HP/lives/scores with zero friendly fire and standard `Continue` overlay.
- **Controls:** Reuses `InputManager` verbatim (`Attack` auto-fire, `Jump` hover-hop over Violet Rift Barriers & Boost Ramps, `Special`/`Dodge` 0-HP Turbo Ram Shield, `Swap` 600ms live Driver Swap, `Esc`/`Start` -> `PauseScene`).
- **HUD & Records:** Reuses `HudScene({ sourceSceneKey: 'HorizontalRaceScene', mode: 'horizontal_race' })` with the sleek `y=58..73` Race Telemetry Strip (`progressRatio`, `RINGS`, `KM/H`, `TRB` gauge) + `lastEnemy` Pursuit Turret bar + `BanterOverlay`. Records S/A/B/C rank & score into `ProgressStore` via `StageClearScene`.
- **Deep Links:** Supports `?stage=w2-r`, `?stage=w2-r&hero=brian`, and `?stage=w2-r&boss=1`.

---

## 4. Portrait Anti-Fidget & HD Hero Animation Standards

- **HD Hero Auto-Detection (`BootScene.ts`):** `tex.frameTotal - 1 >= 56` registers `HERO_V2_FRAMES` (`960×840`, `8×7` of `120×120`: 10-frame 3/4 walk, 6-frame sprint, 4-frame dodge roll, 4-frame breathing idle, 4-frame physics jump arc, smeared combos, unarmed back-attack). 32-frame heroes automatically receive safe fallback animations for `sprint`, `dodge`, and `back_attack`.
- **Calm Portrait Cadence (`CutsceneScene`, `HudScene`, `CharacterSelectScene`, `BanterOverlay`):** Animated `288×96` portrait strips pair pixel-locked `f0 -> f1` mouth/eyelid deltas with calm syllable dwell (`185ms` per beat, closed mouth on spaces/punctuation and Ninja Brian `...` lines, zero vertical bounce on animated strips, and `4.6–6.8s` natural idle blink intervals).

---

## 5. Pi Zero 2 W VRAM & Single-File Standalone Budget Guardrails

| Metric | v1.2 Baseline (`5cea056`) | v2.0 Target | Hard Guardrail |
|---|---|---|---|
| Uncompressed RGBA8 VRAM | `45.79 MB` (105 PNGs) | `~50–52 MB` | **WARN `64 MB` / FAIL `72 MB`** (triggers lazy `WorldLoaderScene` streaming `#1.4`) |
| Max Single Texture Edge | `1224×96` (`props.png`) | `<= 1224px` (HD heroes `960×840`) | **`<= 1280px`** (safe under Pi VideoCore IV `2048px` cap) |
| Standalone Offline HTML | `11.76 MB` | `~13.0–13.5 MB` | **`< 16.0 MB`** (`optimize=True` PNGs + `releaseInlineAssets()` post-boot) |
| Web Audio Music Voices | `<= 34` / `<= 22` lowCpu | `<= 36` / `<= 22` lowCpu | Zero voice stealing; 4 persistent shared DSP buses |
