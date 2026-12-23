# Proposed Architectural Refactors (Status & Deferred Pending User Approval)

> **Kept for history.** These proposals were written for v1.2 to v2.1. Open decisions now live in Dev Studio under DECISIONS. The current rules are in [`AGENTS.md`](../../AGENTS.md), [`TEMPLATES.md`](../TEMPLATES.md) and [`QUALITY_GATES.md`](../QUALITY_GATES.md).

This document tracks larger, higher-risk, or scope-expanding architectural improvements across Technical Architecture, Art & Animation, Combat Design, Stage Design, and Audio Engineering. Items completed in **v1.2 Wave 3**, **v2.0 Wave 4**, and **v2.1 Wave 5** are marked `[DONE]` / `[PARTIAL]`; remaining open items are deferred pending explicit approval.

---

## 1. Engine & Phaser Architecture

### 1.1 `[PARTIAL — DONE IN V2.0 WAVE 4]` Decompose `StageScene.ts` into Focused Sub-Controllers
- **Completed in v2.0 Wave 4:** Extracted `StageRouter`, `FighterController`, `BossEventDirector`, `SuperMeterSystem`, `TeamAssistSystem`, and `BanterOverlay`, shrinking `StageScene.ts` by ~35% while cleanly enabling multi-mode routing (`StageScene` + `HorizontalRaceScene`) and later-era combat mechanics.
- **Remaining Optional Future Step:** Extract `HazardManager` (seagull, bikers, projectiles) + a declarative `MoveDef` frame-data table to reduce `StageScene.ts` further toward ~300 LOC.

### 1.2 World-Scoped JSON Texture Atlases (WebGL Batching Optimization)
- **Current State:** Sprites, props, items, held weapons, FX, birds, and enemies are loaded as individual PNGs (`spritesheet` textures), forcing frequent WebGL texture slot switches.
- **Proposal:** Add a Python atlas packer (`tools/pack_atlases.py`) generating Phaser 4 JSON-Hash multi-atlases (`common-atlas`, `world1-atlas`, `world2-atlas`, `world3-atlas`).
- **Benefit:** Cuts HTTP requests and WebGL texture binds by ~60-70%, boosting frame pacing on Raspberry Pi Zero 2 W.
- **Risk / Effort:** Touches `BootScene`, asset tools, and `/studio/` preview loader.

### 1.3 Fixed-Timestep Simulation Loop (`60 Hz` Accumulator) & Object Pooling
- **Current State:** Simulation steps off variable `delta` (clamped at 50 ms) with hot-loop GC mitigations and spark caps.
- **Proposal:** Introduce a deterministic `1/60s` fixed-timestep accumulator for combat/physics (with visual interpolation) plus pre-allocated object pools for FX sprites, hit sparks, popups, afterimages, and projectiles.
- **Benefit:** Identical jump arcs, hitstop windows, and combo cancel timing across 30/60/120/144 Hz monitors; eliminates micro-GC stutters on 512 MB Pi Zero 2 W.
- **Risk / Effort:** Touches every entity `update()` signature.

### 1.4 Lazy Per-World Asset Streaming (`WorldLoaderScene`) — Armed at `72 MB` VRAM Trigger
- **Current State:** `BootScene` preloads all active assets upfront (~50-52 MB uncompressed RGBA8 VRAM in v2.0 — comfortably inside Pi Zero 2 W's 512 MB unified RAM today). Automated `npm run qa:assets` now enforces **`WARN > 64 MB` / `HARD FAIL > 72 MB`**.
- **Proposal:** Activate a retro `WorldLoaderScene` transition unloading prior world textures once Worlds 4+ and Heroes #4-#6 push total RGBA8 VRAM past `64-72 MB`.
- **Risk / Effort:** Requires careful cache invalidation and standalone-HTML manifest coordination.

### 1.5 `[PARTIAL — ASSET HARNESS DONE IN V2.0]` Automated Verification Suite (Vitest + Headless Playwright)
- **Completed in v2.0 Wave 4:** Permanent `npm run qa:assets` (`tools/qa_asset_harness.py`) enforces pixel-level portrait anti-fidget, HD walk fidelity, chroma fringe, seamless stage wrap, BMFont ASCII, and Pi VRAM gates.
- **Remaining Optional Step:** Add Vitest unit tests (`FeatureFlags`, `StageRouter`, `CameraDirector`, `SuperMeterSystem`, `CombatSystem`) and CI Playwright visual-regression snapshots.

### 1.6 Retire Legacy Procedural Generator (`tools/generate_sprites.py`)
- **Current State:** `tools/generate_sprites.py` (141 KB) is a v0.5 relic superseded by `tools/extract_ai_sprites.py`, `tools/extract_world_assets.py`, `tools/extract_corvid_sanctuary.py`, `tools/extract_race_assets.py`, and `tools/process_art.py`.
- **Proposal:** Archive or delete `tools/generate_sprites.py` so there is a single unambiguous modern-retro art pipeline.

### 1.7 `[DONE — V1.2 WAVE 3]` Persistent Campaign Save, Unlocks & Arcade High-Score Table
- Implemented in `src/systems/ProgressStore.ts` (`streets-of-grump-progress-v1`), Title `HIGH SCORES`, WorldMap rank chips, and Studio Records tab.

---

## 2. Art, Animation & Shaders

### 2.1 `[DONE FOR BOSSES (W3) + ALL 3 HEROES HD 56F (W4–W5)]` Expanded Enemy/Boss/Hero Sheets
- All 5 major bosses upgraded to `4×4` 16-frame sheets (6-frame walks, guard, roar) in Wave 3; Danny & Brian (Wave 4) and Arin Hanson (Wave 5) upgraded to unified `8×7` 56-frame HD sheets.
- **Remaining Optional Step:** Optionally expand street grunts from 8f to 16f.

### 2.2 Runtime WebGL Indexed Palette-Swap Shaders for Enemy Variants
- **Current State:** Enemy palette variants (`tintVariants`) use `MULTIPLY` tinting, which shifts skin tones along with jackets/clothing.
- **Proposal:** Implement a lightweight Phaser 4 custom RenderNode/Filter shader mapping 3-4 key clothing palette indices to per-variant ramp colors while preserving natural skin and outline hues.
- **Trade-off:** WebGL-only (needs Canvas fallback); requires indexed or color-keyed source textures.

### 2.3 `[DONE — V1.2 WAVE 3 + ANTI-FIDGET STABILIZED IN V2.0 WAVE 4]` 3-Frame Animated Portraits
- All 9 speakers (`3 Heroes + 5 Bosses + Elder Corvid`) ship stabilized, head-locked `288×96` 3-frame animated strips with calm syllable-paced cadence.

### 2.4 Wider `512×150` Seamless Road Plates
- **Current State:** Seamless AI roads are `256×150`, keeping VRAM lean while showing occasional pattern cadence over long straightaways.
- **Proposal:** Regenerate wider `512×150` road plates if desired (costs +1.3 MB VRAM total).

---

## 3. Combat & Enemy AI

### 3.1 Declarative Data-Driven Boss AI State Machine
- **Current State:** `Enemy.ts` (~875 LOC) branches on hardcoded `role === 'boss_jk' | 'boss_baki' | 'boss_yujiro'` strings.
- **Proposal:** Express boss movesets, phase HP thresholds, super-armor rules, and attack weights as declarative `BossBehaviorDef` tables so future bosses and `roaming_boss` `colossus` encounters require zero `Enemy.ts` edits.

### 3.2 `[DONE — V1.2 WAVE 3 + WALL JUGGLE IN V2.0 WAVE 4]` Wall-Bounce & Bounce Juggle Physics
- Wall-edge knockback rebound (`Wave 3`) + mid-air `WALL JUGGLE! +300` OTG grace window (`Wave 4`) + Tactical Dodge/Roll, Sprint, Unarmed Back-Attack, Tag Assist (`teamAssist`), and Star Super Meter (`superMeterMode`) are now live!

### 3.3 Hero-Specific Weapon Mastery Signatures & Enemy Weapon Pickups
- **Proposal:** Give each hero signature perks with favorite weapons (e.g., Ninja Brian double-throws Kunai; Danny gets a sweeping spin finisher; Arin gets a whirlwind cleave with Buster Blade), and let select street enemies pick up dropped floor weapons.

---

## 4. Stages, Future Modes & Environment Interactivity

### 4.1 Multi-Zone Seamless Stage Transitions
- **Proposal:** Support mid-stage zone triggers that smoothly crossfade backdrops/lighting without a scene cut.

### 4.2 Real-Time 2D Normal-Mapped Dynamic Stage Lighting
- **Proposal:** Pair sprites with 2D normal maps and Phaser 4's `Light2D` pipeline for dynamic colored rim light (auto-disabled when `piPerformanceMode` is enabled).

### 4.3 Interactive Destructible Background Set-Pieces
- **Proposal:** Add stage-anchored destructible background features (shattering storefront neon signs, sliding U-Bahn car doors, breakable Fight Dome pillars).

### 4.4 `[PARTIAL — VERTICAL RACE DONE IN V2.1 WAVE 5]` `VerticalRaceScene` & `RoamingBossScene` Mode Scenes
- **Completed in v2.1 Wave 5 (`VerticalRaceScene`):** Playable **`W3-R: RETCON SPIRE ASCENT`** vertical sky-ascent shmup/racer (`src/scenes/VerticalRaceScene.ts`, shared `src/systems/RaceModeHelpers.ts`, `bonusVerticalStage` campaign hook, `spire_ascent` track, `Spire Gatekeeper Golem` mini-boss).
- **Ready-to-Snap Batch 3: `W3-B: THE RETCON COLOSSUS` (`RoamingBossScene`):**
  - **Already Landed & Verified in v2.1:** The entire roaming-boss architecture foundation is live and QA-verified — `CameraDirector2D.ts` (zero-alloc 2D X+Y arena camera + soft 2P tether + `piPerf` 1.0× zoom lock), unified `StageBoundsProvider` (`FighterController` & `CameraDirector` parity), `colossus_arena` 16-bar track (`136 BPM`), `colossus_stomp` & `golem_roar` dual-mode SFX, `StageRouter` / `StageClearScene` `roaming_boss` routing & S/A/B/C grading, `qa_asset_harness.py` 2D `floor-*.png` seamless wrap gate, and the Dev Studio Tab 2 minimap + 1:1 Colossus preview slot.
  - **Only Remaining for Batch 3:** `boss-colossus.png` + `floor-colossus-arena.png` + `RoamingBossScene.ts` (`~55.2 MB` projected total RGBA8 VRAM — comfortably under the `64 MB` Pi Zero 2 W WARN threshold).

---

## 5. Audio & Interactive Music

### 5.1 `[DONE — V2.0 WAVE 4 + V2.1 WAVE 5 DSP REBUILD]` 16-Bar (256-Step) Soundtrack & Dynamic Combat Intensity
- Upgraded to the v2.1 Metal Slug Live-Band Web Audio engine (`21` tracks including `spire_ascent` & `colossus_arena`, 16-bar `A-A2-B-C` journeys, `7` persistent shared DSP buses, `60` dual-mode SFX, clickless `combatIntensity` `0|1|2`, `±1.5 dB` Modern ↔ Classic parity).

### 5.2 Procedural World Weather Ambience Bed & Spatial Combat SFX Panning
- **Proposal:** Add a subtle filtered pink/brown-noise ambient bed per world (Glasgow rain patter, muffled Berlin club sub-thump, Airship wind whistle) plus stereo hit panning by screen X.

### 5.3 Custom AudioWorklet YM2612 / Analog Filter DSP
- **Proposal:** Optional dedicated `AudioWorkletProcessor` for bit-exact YM2612 operator feedback (deferred due to standalone single-file HTML Blob complexity and Pi Zero 2 W CPU budget).

