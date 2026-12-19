# Proposed Architectural Refactors (Deferred Pending User Approval)

This document collects larger, higher-risk, or scope-expanding architectural improvements identified during the **v1.2 Modern-Retro Overhaul** audit across Technical Architecture, Art & Animation, Combat Design, Stage Design, and Audio Engineering.

None of these items have been implemented yet — each is scoped here with rationale, impact, and trade-offs so you can choose which ones (if any) to schedule in future milestones.

---

## 1. Engine & Phaser Architecture

### 1.1 Decompose `StageScene.ts` into Focused Sub-Controllers
- **Current State:** `src/scenes/StageScene.ts` exceeds 1,100 LOC, owning player state transitions, combat hooks, wave/boss scripted triggers (Yujiro jump-in, Baki rigged ambush), hazards (seagull, meteors, explosions), pause/continue flow, and HUD snapshotting.
- **Proposal:** Extract cohesive controllers:
  - `FighterController` (consumes `PlayerInputState` + declarative `MoveDef` frame-data table)
  - `BossEventDirector` (handles Yujiro sky-drop, Baki scripted defeat, J.K. Phase 2)
  - `HazardManager` (seagull, meteor telegraphs, explosive drums)
- **Benefit:** Shrinks `StageScene` to a ~250-line scene coordinator; enables unit-testing combat/controller logic without booting Phaser/WebGL.
- **Risk / Effort:** Medium refactor across core gameplay loop; best paired with automated tests (#1.5).

### 1.2 World-Scoped JSON Texture Atlases (WebGL Batching Optimization)
- **Current State:** Sprites, props, items, held weapons, FX, birds, and enemies are loaded as ~35 individual PNGs (`spritesheet` textures), forcing frequent WebGL texture slot switches.
- **Proposal:** Add a Python atlas packer (`tools/pack_atlases.py`) generating Phaser 4 JSON-Hash multi-atlases (`common-atlas`, `world1-atlas`, `world2-atlas`, `world3-atlas`).
- **Benefit:** Cuts HTTP requests and WebGL texture binds by ~60–70%, noticeably boosting frame pacing on Raspberry Pi Zero 2 W.
- **Risk / Effort:** Touches `BootScene`, asset tools, and `/studio/` preview loader.

### 1.3 Fixed-Timestep Simulation Loop (`60 Hz` Accumulator) & Object Pooling
- **Current State:** Simulation steps directly off variable `delta` (clamped at 50 ms), and transient FX/popups/afterimages/projectiles allocate and destroy Phaser GameObjects on demand.
- **Proposal:** Introduce a deterministic `1/60s` fixed-timestep accumulator for combat/physics (with visual interpolation) plus pre-allocated object pools for FX sprites, hit sparks, floating popups, afterimages, and projectiles.
- **Benefit:** Identical jump arcs, hitstop windows, and combo cancel timing across 30 Hz, 60 Hz, 120 Hz, and 144 Hz monitors; eliminates micro-GC stutters on 512 MB Pi Zero 2 W.
- **Risk / Effort:** Touches every entity `update()` signature.

### 1.4 Lazy Per-World Asset Streaming (`WorldLoaderScene`)
- **Current State:** `BootScene` preloads all 3 worlds' backdrops, parallax layers, roads, enemies, and bosses upfront. As Worlds 4+ and Heroes #4–#6 are added, upfront VRAM and load time will scale linearly.
- **Proposal:** Keep global UI/heroes/props in `BootScene`, and load world-specific stages/enemies/bosses in a brief retro `WorldLoaderScene` transition (unloading prior world textures).
- **Benefit:** Keeps peak VRAM flat and well within Raspberry Pi Zero 2 W's 512 MB budget even at 6+ worlds.
- **Risk / Effort:** Requires careful cache invalidation and standalone-HTML manifest coordination.

### 1.5 Automated Verification Suite (Vitest + Headless Playwright Visual Regression)
- **Current State:** Verification relies on `npm run typecheck`, `npm run build`, and manual visual checks.
- **Proposal:** Add Vitest unit tests (`FeatureFlags`, `CameraDirector`, `CombatSystem`, `SessionStore`, `resolveEntitySize`) plus headless Playwright smoke tests capturing `480×360` screenshots across Title, Char Select, Corvid Ritual, and all 9 stages.
- **Benefit:** Catches coordinate regressions, frame-index drift, or lock soft-locks automatically before publishing to GitHub Pages.

### 1.6 Retire Legacy Procedural Generator (`tools/generate_sprites.py`)
- **Current State:** `tools/generate_sprites.py` (141 KB) is a v0.5 relic now superseded by `tools/extract_ai_sprites.py`, `tools/extract_world_assets.py`, `tools/process_art.py`, and `tools/build_fonts.py`.
- **Proposal:** Archive or delete `tools/generate_sprites.py` so there is a single unambiguous modern-retro art pipeline.

### 1.7 Persistent Campaign Save, Unlocks & Arcade High-Score Table
- **Current State:** `SessionStore` resets on page reload; cleared stages and high scores are not persisted.
- **Proposal:** Persist campaign checkpoints, per-stage S/A/B/C ranks, and a classic 3-initial arcade leaderboard in `localStorage` (with a Clear Save option in Options).

---

## 2. Art, Animation & Shaders

### 2.1 Expanded 16-Frame Enemy & Boss Animation Sheets
- **Current State:** Heroes upgraded to 32 frames (8-frame walk, 4-frame idle, multi-frame attacks & weapon swings), while enemies and bosses remain on 8-frame sheets (`idle`, 3-pose `walk`, `attack1`, `attack2`, `hurt`, `knockdown`).
- **Proposal:** Expand bosses first (Lord Conehead, Sven, Baki, Yujiro, J.K. Scowling) to 16-frame sheets with dedicated windup, guard/parry, charge, slam, and Phase 2 transformation animations.
- **Trade-off:** High art-generation cost (14 enemy/boss sheets) and higher VRAM; best prioritized selectively for bosses.

### 2.2 Runtime WebGL Indexed Palette-Swap Shaders for Enemy Variants
- **Current State:** Enemy palette variants (`tintVariants`) use `MULTIPLY` tinting, which shifts skin tones along with jackets/clothing.
- **Proposal:** Implement a lightweight Phaser 4 custom RenderNode/Filter shader mapping 3–4 key clothing palette indices to per-variant ramp colors while preserving natural skin and outline hues (authentic *Streets of Rage 2* palette swaps!).
- **Trade-off:** WebGL-only (needs Canvas fallback); requires indexed or color-keyed source textures.

### 2.3 Dynamic Victory / KO Portrait Reactions
- **Current State:** Animated 3-frame hero portraits support neutral, blink/talk, and battle-shout frames on HUD, Character Select, and Cutscenes.
- **Proposal:** Add bruised/low-HP portrait states and celebratory victory close-ups on `StageClearScene` and `EndingScene`.

---

## 3. Combat & Enemy AI

### 3.1 Declarative Data-Driven Boss AI State Machine
- **Current State:** `Enemy.ts` (657 LOC) branches on hardcoded `role === 'boss_jk' | 'boss_baki' | 'boss_yujiro'` strings for attacks, phase changes, and telegraphs.
- **Proposal:** Express boss movesets, phase HP thresholds, super-armor rules, and attack weights as declarative `BossBehaviorDef` tables so future bosses and `colossus` encounters require zero `Enemy.ts` code edits.

### 3.2 Advanced SoR4-Style Air Juggle, OTG & Wall-Bounce Physics
- **Current State:** Knockdowns end combo chains cleanly (classic *Streets of Rage 2* pacing).
- **Proposal:** Optional modern brawler combo extensions (off-the-ground pickup strikes, corner wall-bounce launches, multi-box vertical hurtboxes for giant `colossus` limbs/weakpoints).
- **Trade-off:** Changes classic SoR2 arcade balance significantly — would require careful boss HP retuning or a dedicated "Modern Combo Mode" feature flag.

### 3.3 Hero-Specific Weapon Mastery Signatures & Enemy Weapon Pickups
- **Current State:** All 3 heroes share the same 3-hit combo, blitz, jump strike, and throw curve per weapon class.
- **Proposal:** Give each hero signature perks with favorite weapons (e.g., Ninja Brian double-throws Kunai; Danny gets a sweeping spin finisher with mic/guitar/baton; Arin gets a whirlwind cleave with Buster Blade), and let select street enemies pick up dropped floor weapons.

---

## 4. Stages & Environment Interactivity

### 4.1 Multi-Zone Seamless Stage Transitions
- **Current State:** Each stage uses one cohesive 5-layer `StageVisualTemplate` from start to finish.
- **Proposal:** Support mid-stage zone triggers that smoothly crossfade backdrops/lighting (e.g., walking from rainy Sauchiehall Street straight into a neon arcade alley, or from Kreuzberg street directly down U-Bahn stairs without a scene cut).

### 4.2 Real-Time 2D Normal-Mapped Dynamic Stage Lighting
- **Current State:** Streetlamps, neon signs, club lasers, and gothic braziers use additive/alpha overlay strips.
- **Proposal:** Pair sprites with generated 2D normal maps and Phaser 4's `Light2D` pipeline so heroes and bosses catch real colored rim light as they pass under Glasgow streetlamps or Berlin strobes.
- **Trade-off:** Heavy GPU/VRAM overhead on Raspberry Pi Zero 2 W; would require automatic fallback when `piPerformanceMode` is enabled.

### 4.3 Interactive Destructible Background Set-Pieces
- **Current State:** Interactive destruction is limited to `PropEntity` street objects (phone booths, crates, drums, pots, pedestals).
- **Proposal:** Add stage-anchored destructible background features (shattering storefront neon signs, sliding U-Bahn car doors spawning reinforcements, breakable Fight Dome pillars).

---

## 5. Audio & Interactive Music

### 5.1 Dynamic Combat-Intensity Music Stems
- **Current State:** Each track plays a full 128-step A/B modern-retro arrangement continuously throughout the stage.
- **Proposal:** Split stage mixes into reactive stems (Core Groove, Heavy Percussion, Lead/Countermelody) that smoothly crossfade in during locked brawls and thin out during breathing walks between waves.

### 5.2 Procedural World Weather & Ambience Foley Bed
- **Current State:** Stage atmosphere is purely visual (rain, subway rush, dome hum, meadow breeze).
- **Proposal:** Add a subtle filtered pink/brown-noise ambient bed per world (rain patter in Glasgow, distant muffled sub-bass thump outside Berlin clubs, wind whistle on the Crystal Airship) gated by a dedicated ambience volume slider.

### 5.3 Custom AudioWorklet YM2612 / Analog Filter DSP
- **Current State:** Classic 16-bit FM and Modern Hybrid synthesis run entirely on native Web Audio API nodes (`OscillatorNode`, `BiquadFilterNode`, `ConvolverNode`, `WaveShaperNode`), which is lightweight and universally compatible including offline single-file HTML.
- **Proposal:** Optionally introduce a dedicated `AudioWorkletProcessor` for bit-exact YM2612 operator feedback and ladder-filter overdrive.
- **Trade-off:** Requires Blob/data-URL worklet loading in single-file standalone builds and adds CPU cost on Raspberry Pi Zero 2 W; standard Web Audio nodes currently provide better perf-per-watt.
