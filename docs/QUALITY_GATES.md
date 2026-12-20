# Streets of Grump — Taste Constitution & Quality Gates (Waves 1–4)

> **Purpose:** This document is the permanent engineering and aesthetic constitution for *Streets of Grump*. Every lesson learned across Waves 1–4 is enshrined here as an explicit, non-negotiable standard — and enforced automatically by **`npm run qa:assets`** ([`tools/qa_asset_harness.py`](../tools/qa_asset_harness.py)) so regressions, fidgety portraits, puppet walks, seam tears, chroma halos, non-ASCII font bugs, or Pi Zero 2 W budget overruns never ship again.

---

## Mandatory Pre-Publish Checklist

Before any Wave, new hero (`#4–#6`), new boss, new stage (`World 4+`, `vertical_race`, `roaming_boss`), or GitHub Pages publish is considered complete, **all 5 gates must pass**:

```bash
npm run qa:assets           # Pure Python + Pillow CI harness (all 6 pixel/ASCII/VRAM gates) -> exit 0
npm run typecheck           # TypeScript strict check (tsc --noEmit) -> exit 0
npm run build:prod          # Production bundle (Studio stripped) -> exit 0
npm run build:standalone    # Offline self-contained HTML (< 16 MB target) -> exit 0
```

Plus **mandatory visual inspection**: every newly generated or modified sprite sheet, portrait strip, or stage layer MUST be inspected on a zoomed contact sheet / diff heatmap via `view_file` (never ship blind on numbers alone).

Targeted fast checks during active development:
- `python3 tools/qa_asset_harness.py --only portraits -v`
- `python3 tools/qa_asset_harness.py --only characters -v`
- `python3 tools/qa_asset_harness.py --only world,stages -v`
- `python3 tools/qa_asset_harness.py --only ascii,budget -v`
- `python3 tools/qa_asset_harness.py --warn-only` *(non-blocking diagnostic audit)*
- `python3 tools/qa_asset_harness.py --strict` *(escalates all warnings to hard failures)*

---

## 1. Character Animation & Anti-Puppet Rules

### Root Causes Eliminated (Wave 4A Forensic Audit)
Legacy unguided AI walk strips produced flat 90° cardboard side-profiles, duplicated left/right half-cycles (84–97% identical `W0..3` vs `W4..7` creating a 2× single-leg stutter), rubber-scaling head size boil, bolted-on frozen capes/scarves, and 12–16px anchor teleports on finishers and jumps.

### Enshrined Standards
1. **3/4 Oblique Volume Retention:**
   - Heroes and bosses MUST maintain classic *Streets of Rage 4* 3/4 oblique torso volume throughout locomotion — never snap to a paper-thin 90° side profile.
   - **Hard Gate (V2 56-frame HD Heroes):** `Walk_avg_torsoW / Idle_torsoW >= 0.85`.
2. **True Opposite-Leg Bipedal Strides via Color-Coded Pose Blueprints:**
   - Generate both half-cycles in a single sheet guided by programmatic 3/4 volumetric mannequins ([`tools/generate_pose_guides.py`](../tools/generate_pose_guides.py)): **Cyan** far/left limbs, **Orange** near/right limbs, **Crimson** cape/scarf S-wave phase-lagged `+2` frames, explicit `8°` walk / `20°` sprint forward spine lean, and ground baseline.
   - **Hard Gate (V2 56-frame HD Heroes):** Every opposite half-cycle pair `(W_k, W_{k+5})` MUST have silhouette `IoU <= 0.78`; every consecutive walk pair `(W_k, W_{(k+1)%10})` MUST have `IoU >= 0.65`.
3. **Uniform Sheet Scale Lock (Zero Rubber-Scaling Boil):**
   - Compute ONE locked scale factor `S_sheet` per source sheet from upright reference poses so head diameter stays within `±0.5px` across all frames. Real vertical hip-bob comes 100% from drawn knee flex — never scale sprite height frame-by-frame.
4. **Grounded Feet & Torso/Skull Core Anchoring:**
   - All grounded frames pin soles tightly to `footAnchorY` (`114` for `120×120` heroes, `136` for `144×144` heavy bosses, `152` for `160×160` large bosses, `198` for `208×208` colossus).
   - **Hard Gate:** Walk `footY` spread `<= 2px`; walk `headX` wobble `<= 1.5px` (using contiguous skull-row centroid for heroes, `cone_orange` for Conehead so his lantern never contaminates X, and `skull_top` `2%..20%` for other bosses).
   - Combat/jump frames anchor on pelvis/torso core (`<= 6.0px` consecutive pelvis shift) so heavy finishers and aerial transitions never snap backward.
5. **Living Secondary Motion & Full Action Breakdowns:**
   - Every V2 hero ships `960×840` (`8×7 = 56` frames of `120×120`, strictly `< 1024px` per axis): 10-frame walk (`[0..7, 29, 30]`), 4-frame breathing/cloth-breeze idle (`[8, 9, 10, 31]`), physics-driven 4-frame jump (`32` takeoff, `11` rise, `33` apex, `12` fall), 6-frame sprint (`34..39`), 4-frame dodge roll (`40..43`), multi-frame jabs/finishers/weapon cleaves with crisp palette-locked speed smears (`48, 50`), and bespoke `back_attack` (`51`).
   - Velocity-locked walk/sprint animation MUST index weapon sockets dynamically via `currentFrame.index - 1` (never hardcoded `frameNum % 8`!) and calibrate `strideCyclePx` to true heel-to-heel cycle length.
6. **Zero Stray Debris or Chroma Halos:**
   - **Hard Gate:** `0.0%` magenta/green chroma fringe and `0` floating stray islands `<= 8px` across every active frame.

---

## 2. Portrait Anti-Fidget Rules

### Root Causes Eliminated (Wave 4B User Feedback)
Generating animated portrait panels independently caused the background, hair outline, ears, shoulders, and jaw contour to shift 1–5px on every talk beat — compounded by per-character typewriter toggling (`~90ms`) and vertical portrait bobbing, making talking portraits strobe and boil nervously.

### Enshrined Asset Standards ([`tools/stabilize_portraits.py`](../tools/stabilize_portraits.py))
1. **Strict `288×96` RGB 3-Frame Strip + Locked 2px Arcade Bevel:**
   - Frame size `96×96` × 3 (`f0` neutral, `f1` calm talk / gentle blink, `f2` battle shout / glare / prophecy).
   - Every frame locks the exact 2px arcade bevel: outer `(12, 12, 24)`, top/left inner highlight `(104, 114, 152)`, bottom/right inner shadow `(26, 26, 48)`.
2. **Pixel-Locked `f0 -> f1` Delta (ZERO Whole-Face Boiling):**
   - `f1` MUST be constructed from a **100% pixel-exact copy of `f0`** so hair, headwear, background, lightning, stars, ears, clothes, and shoulders have **`0.00` MAD** motion.
   - Align source `f1` to `f0` via 2D integer cross-correlation (`±6px`), locally tone-match perimeter RGB into `f0` shading, and softly cosine-feather composite **ONLY the tight anatomical mouth/jaw ROI** (beak ROI with sky-star lock on `corvid-elder`, calm narrowed eyelid ROI on masked `brian`).
   - Every speaking unmasked character (including Arin!) MUST have a genuine conversational talking mouth on `f1` rather than rapid eye-shut blinking during speech.
3. **Head-Aligned `f2` Battle / Prophecy Expression:**
   - Align `f2` to `f0` via 2D cross-correlation over outer contour/shoulders (`±6px`) with edge-clean fill (no wrap-around artifacts) and re-locked 2px bevel so `f0 -> f2` reads as bold intensity without jarring head hops.
4. **Idempotent Source Loading:**
   - `tools/stabilize_portraits.py` reads original strips from `git show HEAD:public/assets/art/portrait-*-anim.png` by default so re-running is 100% bit-for-bit idempotent and never degrades quality.
5. **Hard CI Gate (`portraits`):**
   - Exact size `288×96` + intact 2px bevel on all 3 frames.
   - **Outside facial ROI:** `MAD(f0, f1) <= 1.5` *(target: `0.00`)*.
   - **Inside facial ROI:** `MAD(f0, f1) >= 2.0` *(proves visible speaking/blinking motion — never a dead duplicate)*.
   - **`f2` distinctness:** `MAD(f0, f2) >= 3.0`.

### Enshrined Runtime Cadence Standards (Code-Side)
- **Calm Syllable Dwell:** Talking portraits (`CutsceneScene`, `CorvidRitualScene`, `BanterOverlay`) toggle `f0 <-> f1` on a calm **`170–195ms`** syllable cadence — NEVER per-letter strobing!
- **Natural Speech Pauses:** Return cleanly to closed mouth `f0` on whitespace, punctuation, and silent ellipses (e.g., Ninja Brian `...` lines).
- **Zero Vertical Bounce:** NEVER apply `talkBobOffset` vertical hopping onto animated portrait strips.
- **Calm Idle Blinks:** HUD, Character Select, and post-line idle portraits blink gently every **`4.5–7.0s`** (Dev Studio preview uses deliberate `~1.6s` mood holds).

---

## 3. Tonal Cohesion, Non-Concrete Contours & Living Scenes

1. **100% Cohesive Modern-Retro Pixel Art (Zero MS-Paint Primitives):**
   - Every runtime gameplay sprite — props (`1224×96`), pickups (`468×36`), held weapons (`420×60` gripped strictly at `(12, 48)`), combat FX (`432×360`), seagulls (`144×36`), corvids (`192×36`, `256×192`, `384×160`), race hover-bikes (`384×288`), race hazards (`576×192`), and `GO >>>` arrows (`192×48`) — must be cohesive 32-bit pixel art extracted through pure-Python Pillow pipelines with `optimize=True`. Never ship untextured geometric rectangles/circles as permanent world objects.
2. **Zero Chroma-Key Fringe (`0.0%`):**
   - Extract on solid `#FF00FF` (or `#00FF00` for magenta/violet art) using 8-connected-component segmentation, HSV+Euclidean matte removal, **3-ring despill**, crisp post-scale alpha thresholding, and `min_island_px=10` stray cleanup.
   - **Hard Gate:** `0` leaked chroma-key pixels across all RGBA character and world sprite sheets.
3. **Selective Hue-Tinted Contours (`sel-out`) — No Concrete Black Crust:**
   - Replace flat `#000000` outer borders with hue-tinted dark contours derived from neighboring fill colors (`Capcom / SoR4` readability).
4. **Dark-Fighter Directional Rim-Light Lift:**
   - Dark-clad characters and creatures (Ninja Brian, Berlin ravens, Elder Corvid, dark rival bikers) MUST receive cool directional rim-light lift (cyan-steel or moonlit lavender-indigo) so silhouettes separate crisply from dark brick and midnight skies.
5. **Zero Baked Static Creatures in Living Narrative Scenes:**
   - Illustrated story backdrops such as `public/assets/art/bg-corvid-sanctuary.png` (`480×360`) MUST contain **0 static painted birds/creatures and 0 frozen mid-air particles/feathers**, and leave magical focal elements (e.g. carved cobblestone runes) **dormant** so Phaser animates their awakening dynamically.
   - All live creatures use talon-anchored origins, calibrated architectural perches (`±4px` verified visually), Bezier launch/landing arcs (zero teleporting onto orbits), and real `actorLayer.sort('depth')` 3D layering.

---

## 4. Seamless Multi-Layer Parallax & Road Rules

Every scrolling stage uses the declarative 5-layer `StageVisualTemplate` rendered by `StageParallaxRenderer`:

| Layer | Naming & Size | Mode | Scroll | Hard Quality Gate |
|---|---|---|---|---|
| **L0 Sky** | `sky-*.png` (`768×156`) | RGB | `0.12×` + drift | Non-mirrored overlap-fold seamless wrap (`wrapMAD <= 12.0`) |
| **L1 Far Landmark** | `far-*.png` (`768×164`, train `768×120`) | RGBA | `0.32×` | Transparent upper sky so L0 shines through; seamless horizontal wrap |
| **L2 Midground** | `mid-*.png` (`960×166`) | RGBA | `0.62×` | **Transparent cutouts `>= 28%`** (target `35–55%`); bay-to-bay non-mirrored wrap (`aSeam_raw <= 2.0` gold target, slope-tolerant `<= 2.0%`, cliff run `<= 8px`) |
| **L3 Playable Road** | `road-*.png` (`256×150` / `256×158` race) | RGB | `1.00×` | Orthographic straightening (zero V-chevron seams); 2× wrap continuity (`wrapMAD <= 18.0` and `ratio <= 2.25×` interior roughness) |
| **L3.5 `ROAD_FX`** | Depth **`-5`** (`STAGE_DEPTHS.ROAD_FX`) | Runtime | `1.00×` | Wet neon shimmers, curb contact shadows, headlight pools, and rift reflections ALWAYS sit at depth `-5` (above road `-10`, below shadows/fighters `0+`) |
| **L4 Foreground** | `fg-*.png` (`960×360`) | RGBA | `1.22×` | **`>= 80%` empty transparent**; sparse ~480px framing; auto-dims during combat locks |

**Never use `ImageOps.mirror` to fake horizontal tiling** — mirrored seams create glaring Rorschach peaks, symmetrical windows, and V-chevron road cracks. Always compose distinct bays/blocks with periodic premultiplied-alpha overlap-folding.

---

## 5. Musical Taste Constitution (*Metal Slug* Craft × Curated Artist DNA)

Audio in *Streets of Grump* is synthesized 100% live via pure Web Audio API (`src/audio/{fmSynth,tracks,sfx}.ts`) with a click-free live A/B toggle (`modernAudioMix`) between **Metal Slug Band Engine v2.0** and **Classic 16-Bit YM2612 FM**.

### Aesthetic North Star (Enshrined Personal Taste)
Reject flat, cheesy GM synthwave saw-arp loops. Combine **Nazca / SNK *Metal Slug* live-band instrumentation** (punchy brass sections, tube-amp crunch/lead guitars, Rhodes EP, Hammond B3 Leslie organ, slap/picked bass, timbales, congas, rimshots, flams) with the harmonic craft, hooks, and emotional DNA of these cornerstone artists:

- **Pet Shop Boys** — sleek nocturnal European synth-pop poise, bittersweet minor-to-major harmonic turns, midnight neon glamour (*Title*, *Berlin Street/Club*).
- **Roxette** — soaring melodic stadium-rock/pop hooks, bright driving rhythm guitars, unstoppable chorus lifts (*Glasgow Anthems*, *Airship*, *Victory*).
- **Ninja Sex Party (NSP) & TWRP** — infectious slap-bass & Clavinet funk pockets, joyful glam-rock heroism, wink-at-the-camera comedy groove (*Glasgow Street*, *Character Select*, *Banter Groove*).
- **Poets of the Fall** — cinematic alt-rock pathos, singing lyrical lead-guitar swells, haunting dramatic minor bridges (*Corvid Sanctuary*, *Cutscene*, *Final Boss*).
- **Dogstar** — grounded, warm 90s alt-rock bass-and-guitar drive with live-room pocket and zero pretension (*Glasgow Subway*, street brawler momentum).
- **The Prodigy** — relentless underground breakbeat punch, snarling 303 acid slides (`~`), high-voltage rave aggression (*Berlin Club*, *Rift Highway*, *Boss / Yujiro* peaks).
- **'80s Glasgow Cult Classics:**
  - **Simple Minds** — widescreen Scottish anthem swells and hypnotic motorik pulse.
  - **The Blue Nile** — rain-glistened midnight Glasgow Rhodes spaciousness, restraint, and glowing streetlamp emotion.
  - **Deacon Blue** — soulful blue-eyed brass warmth and heartfelt melodic storytelling.
  - **Orange Juice** — crisp, witty post-punk Glasgow funk-guitar snap.

### Technical Audio Guardrails
1. **Non-Repetitive 16-Bar (`256`-Step) Song Forms:** All flagship stage, boss, race, banter, and title tracks run 16 bars (`A -> A' -> B -> C`: Groove -> Lift -> Chorus -> Solo/Bridge & Turnaround, 24–38s) with zero 8-bar loop fatigue.
2. **Expressive Articulation & Harmony:** Compile-time suffixes (`!` accent, `?` ghost, `~` legato/303 slide, `^` blues bend/horn scoop, `v` brass fall/dive, `'` palm-mute/staccato), jazz-funk voicings (`m11`, `13`, `7#9`, `maj9`, `sus4`), and deterministic `±2–3ms` live groove humanization (keeping kicks on beats 1/3 and backbeat snares sample-locked).
3. **Zero Voice Theft & Zero Per-Note Bus Churn:** Allocate the 4 shared instrument buses ONCE (`guitarLeadAmpBus`, `guitarRhythmAmpBus`, `hornBus`, `rotaryBus`) inside `buildAudioGraph()`. Stay cleanly inside Pi Zero 2 W simultaneous voice ceilings (**`<= 36` normal / `<= 22` `lowCpuMode`**) so melodies and drums never drop notes.
4. **Dynamic Mix & Tactile Feedback:** Smooth Pause low-pass muffle, live `setCombatIntensity(0 | 1 | 2)` section energy scaling, dual-mode zero-click SFX with `attachCleanup` GC hygiene, and `COMBAT_PITCH_VARIED` rate-guarded organic variation (including `corvid_caw` and `crow_wing_flap`).

---

## 6. Combat Feel, Phaser 4 & Pi Zero 2 W Guardrails

### Combat Feel & Ergonomics
- **Responsive Always-On Core Moveset:** Tactical Dodge/Roll (`260ms`, `160ms` i-frames, `550ms` cooldown, Just-Evade `+150` reward), True Sprint (`1.42×` speed) + Running Blitz, Unarmed Back-Attack (`Attack+Jump` chord when unarmed), and Corner Wall-Bounce Juggle Window (`WALL JUGGLE! +300`).
- **Zero Input Drops or 2P Collisions:** Every transient button press (`justAttack`, `justJump`, `justSpecial`, `justDodge`, `justAssist`) latches inside `pollDuringHitstop()`. Keep `SHIFT` strictly preserved as P2 Swap in 2P Co-op.
- **Zero-Overlap `480×360` HUD:** Bottom-left Enemy/Boss HP (`x=8..276`) and bottom-right `BanterOverlay` (`x=282..474, y=312..354`) maintain a clean 6px gutter; top HUD (`y=0..56`) cleanly houses HP, optional `STAR` Super Bar (`y=39`), `TAG`/`AST` pips, bench portraits, and `raceHud` progress/KMH/turbo gauge.
- **Multi-Mode Cleanliness:** All campaign & scene transitions route through `StageRouter`; `PauseScene` (`parentSceneKey`, `hasHudScene`) and `HudScene` (`sourceSceneKey`, `mode`) never hardcode `'StageScene'`.

### Phaser 4 Hard Safety Rules
1. **Null-Safe Camera Access:** ALWAYS use optional chaining `this.cameras?.main?.` in `SHUTDOWN`, subscriptions, and delayed callbacks.
2. **Phaser 4 Tint API:** NEVER call Phaser 3's removed `setTintFill()`. Use `sprite.setTintMode(Phaser.TintModes.FILL); sprite.setTint(color);` and ALWAYS restore `sprite.clearTint(); sprite.setTintMode(Phaser.TintModes.MULTIPLY);` on state exit or `SHUTDOWN`.
3. **Never Call `this.tweens.killAll()`:** Killing all global scene tweens kills active `playStageWipeIn()` camera Wipe filters and freezes transitions. Track scene tweens and timers explicitly (`phaseTweens` / `phaseTimers`) and clean them up individually on skip and `SHUTDOWN`.
4. **Transition & Lifecycle Guards:** Early-return `if (isSceneTransitioning(this)) return;` at the top of `update()`. Every `SHUTDOWN` handler MUST unsubscribe store/flag/toast listeners, stop `HudScene` if owned, and reset `fmSynth.setCombatIntensity(0)`.
5. **Strict Printable ASCII (`32..126`) for `BitmapText`:** Phaser 4 BMFont only packs printable ASCII `32..126` — smart quotes, em-dashes (`—`), arrows (`→`), or non-ASCII accents render as blank gaps or crash glyphs. **Hard Gate (`ascii`):** `0` non-ASCII chars anywhere in `src/{scenes,entities,systems,data,config}/` (excluding comments & Studio-only `src/data/storyArc.ts`).

### Pi Zero 2 W Hardware & Standalone Bundle Ceilings
- **Active Uncompressed RGBA8 VRAM (`budget` Gate):**
  - Summed across all active runtime PNGs in `public/assets/{art,sprites,font}/` (excluding Studio-only `_qa*`, `cutscene-corvid.png`, and legacy unused `bg-*.png`).
  - **`<= 64 MB`:** Safe upfront preload in `BootScene`.
  - **`64–72 MB`:** `WARN` — begin preparing `WorldLoaderScene` lazy streaming.
  - **`> 72 MB`:** **HARD FAIL** — mandatory `WorldLoaderScene` lazy world streaming before merging more textures.
- **Single-Texture WebGL Ceiling:** Every active PNG MUST satisfy `max(width, height) <= 1280px` (V2 HD hero sheets strictly `<= 960×840`).
- **Offline Standalone Bundle:** Target `< 16 MB` (`optimize=True` on every PNG export, preserve `releaseInlineAssets()` post-boot).
- **`piPerformanceMode` Caps:** Cap simultaneous audio sources `<= 22`, disable WebGL camera filters & heavy ghost afterimages, cap sanctuary ravens (`8`) and racing speedlines/projectiles cleanly so Pi Zero 2 W holds locked framerate.

---

## 7. Automated Harness Reference (`tools/qa_asset_harness.py`)

| Gate | `--only` Key | Enforced Invariants | Exit Behavior |
|---|---|---|---|
| **1. Portrait Anti-Fidget** | `portraits` | `288×96`, intact 2px bevel, `outROI_MAD <= 1.5`, `inROI_MAD >= 2.0`, `f2_MAD >= 3.0` | Hard Fail |
| **2. Hero & Boss Walk Fidelity** | `characters` | Exact dims (`960×480`/`960×840`, `576×576`/`640×640`/`832×832`), `footY <= 2px`, `headX <= 1.5px`, `0.0%` chroma, `0` islands `<= 8px`; V2 56f HD adds `halfIoU <= 0.78`, `torsoRet >= 0.85`, `consecIoU avg >= 0.65 / min >= 0.48 / upper >= 0.70` | Hard Fail |
| **3A. World Objects & Sprites** | `world` | Exact dims for all 11 world sheets (`props`, `items`, `held-weapons`, `fx`, `seagull`, `corvid`, `corvid-sanctuary`, `corvid-elder`, `race-bikes`, `race-hazards`, `go-arrow`) + `0.0%` chroma across all sprite families | Hard Fail |
| **3B. Seamless Stage Layers** | `stages` | `mid-*` `960×166`, cutout `>= 28%`, seamless alpha wrap; `fg-*` `960×360`, transparent `>= 80%`; `road-*` 2× wrap continuity (`<= 18.0`, `<= 2.25×`); `sky-*` `768×156` (`<= 12.0`) | Hard Fail (`WARN` on minor `>2.0` diagonal step) |
| **4A. BMFont ASCII Safety** | `ascii` | `0` non-ASCII chars in comment-stripped `src/{scenes,entities,systems,data,config}/` (excl. `storyArc.ts`) | Hard Fail |
| **4B. Pi Zero 2 W Budget** | `budget` | Active RGBA8 VRAM `<= 72 MB` (`WARN` at `64 MB`), every active texture `max(w, h) <= 1280px` | Hard Fail |
