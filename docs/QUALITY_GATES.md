# Streets of Grump — Taste Constitution & Quality Gates (Waves 1–5)

> **Purpose:** This document is the permanent engineering and aesthetic constitution for *Streets of Grump*. Every lesson learned across Waves 1–5 is enshrined here as an explicit, non-negotiable standard — and enforced automatically by **`npm run qa:assets`** ([`tools/qa_asset_harness.py`](../tools/qa_asset_harness.py)) so regressions, fidgety portraits, puppet walks, red-cloth stripping, buried smears, collapsed rolls, seam tears, chroma halos, non-ASCII font bugs, audio catalog drift, or Pi Zero 2 W budget overruns never ship again.

---

## Mandatory Pre-Publish Checklist

Before any Wave, new hero (`#4–#6`), new boss, new stage (`World 4+`, `vertical_race`, `roaming_boss`), or GitHub Pages publish is considered complete, **all 5 gates must pass**:

```bash
npm run qa:assets -- --strict  # Pure Python + Pillow CI harness (all 9 pixel/ASCII/VRAM/integrity gates) -> exit 0
npm run typecheck              # TypeScript strict check (tsc --noEmit) -> exit 0
npm run build:prod             # Production bundle (Studio stripped) -> exit 0
npm run build:standalone       # Offline self-contained HTML (< 16 MB target, WARN > 15 MB) -> exit 0
```

Plus **mandatory visual inspection**: every newly generated or modified sprite sheet, portrait strip, or stage layer MUST be inspected on a zoomed contact sheet / diff heatmap via `view_file` (never ship blind on numbers alone).

Targeted fast checks during active development:
- `python3 tools/qa_asset_harness.py --only portraits -v`
- `python3 tools/qa_asset_harness.py --only characters -v` *(enforces `--require-v2-heroes` by default; pass `--no-require-v2-heroes` only for legacy WIP)*
- `python3 tools/qa_asset_harness.py --only world,stages -v`
- `python3 tools/qa_asset_harness.py --only sanctuary,race -v`
- `python3 tools/qa_asset_harness.py --only ascii,budget,integrity -v`
- `python3 tools/qa_asset_harness.py --json` *(machine-readable JSON telemetry report)*
- `python3 tools/qa_asset_harness.py --warn-only` *(non-blocking diagnostic audit)*
- `python3 tools/qa_asset_harness.py --strict` *(escalates all warnings to hard failures)*

---

## 1. Character Animation & Anti-Puppet Rules

### Root Causes Eliminated (Waves 4–5 Forensic Audits)
Legacy unguided AI walk strips produced flat 90° cardboard side-profiles, duplicated left/right half-cycles (84–97% identical `W0..3` vs `W4..7` creating a 2× single-leg stutter), rubber-scaling head size boil, bolted-on frozen capes/scarves, and 12–16px anchor teleports on finishers and jumps. Wave 5 additionally identified and permanently banned: unconditional red-cloth stripping on red/maroon-garbed characters (Arin's hoodie), under-layer punch smears buried beneath the shifted hero body, collapsed mid-dodge rolls (`26px` marble), near-duplicate `I3` idle frames (`6px` diff), and height-teleporting `special_def` alternates (`f24` vs `f47`).

### Enshrined Standards
1. **Strict V2 56-Frame HD Hero Floor (`--require-v2-heroes`, Default ON):**
   - All unlocked heroes (Danny, Brian, Arin — and any future hero `#4–#6`) MUST ship as `960×840` (`8×7 = 56` frames of `120×120`, strictly `< 1024px` per axis): 10-frame walk (`[0..7, 29, 30]`), 4-frame breathing/cloth-breeze idle (`[8, 9, 10, 31]`), physics-driven 4-frame jump (`32` takeoff, `11` rise, `33` apex, `12` fall), 6-frame sprint (`34..39`), 4-frame dodge roll (`40..43`), multi-frame jabs/finishers/weapon cleaves with visible top-layer CPS-2 smears (`48, 50`), and bespoke `back_attack` (`51`).
   - Legacy `960×480` 32f hero sheets fail CI by default so no hero can silently regress.
2. **3/4 Oblique Volume Retention & True Opposite-Leg Bipedal Strides:**
   - Heroes and bosses MUST maintain classic *Streets of Rage 4* 3/4 oblique torso volume throughout locomotion — never snap to a paper-thin 90° side profile.
   - Generate both half-cycles in a single sheet guided by programmatic 3/4 volumetric mannequins ([`tools/generate_pose_guides.py`](../tools/generate_pose_guides.py)): **Cyan** far/left limbs, **Orange** near/right limbs, **Crimson** cape/scarf S-wave phase-lagged `+2` frames (with character-specific anatomy such as Arin's stockier `1.08×` brawler torso, blonde front fringe, and open maroon hoodie), explicit `8°` walk / `20°` sprint forward spine lean, and ground baseline.
   - **Hard Gates:** `Walk_avg_torsoW / Idle_torsoW >= 0.85`; opposite half-cycle `IoU <= 0.78`; consecutive walk `consecAvg >= 0.65`, `consecMin >= 0.48`, `upperMin >= 0.70`.
3. **Uniform Sheet Scale Lock & Grounded Feet:**
   - Compute ONE locked scale factor `S_sheet` per source sheet from upright reference poses so head diameter stays within `±0.5px` across all frames. Real vertical hip-bob comes 100% from drawn knee flex.
   - Pin soles tightly to `footAnchorY` (`114` for `120×120` heroes, `136` for `144×144` heavy bosses, `152` for `160×160` large bosses, `198` for `208×208` colossus).
   - **Hard Gates:** Walk `footY` spread **`<= 1px`** on V2 56f heroes (`<= 2px` on bosses); walk `headX` wobble `<= 1.5px`.
4. **`ignore_red_cloth` Character Guard (NEVER Strip Red/Maroon Clothing!):**
   - Ignoring red cape/scarf pixels during skull/pelvis centroid measurement or secondary cloth-ripple synthesis is ONLY valid for trailing secondary accessories (Danny's red cape, Brian's red scarf).
   - **Permanent Rule:** Gate `ignore_red_cloth = (name != "arin")` (and for any future hero wearing red/maroon/crimson primary garments) across `tools/extract_ai_sprites.py` (`mk()`, post-quant head micro-lock, `verify_hero_hd_fidelity()`) AND `tools/qa_asset_harness.py` (`measure_head_x_frame()`). Never strip primary red/maroon clothing from pelvis/head anchoring or ripple a torso garment like a cape!
5. **Top-Layer CPS-2 / SoR4 Motion Smears (`f48` / `f50`):**
   - `synthesize_smear_frame` MUST paste the shifted hero body **FIRST**, then paint crisp, hard-edged opaque CPS-2/SoR4 curved leading impact domes and trailing speed streaks **ON TOP** of the trailing forearm gap (`-15..+5px` along the fist band) in hero signature palettes (Danny gold-white, Brian crimson-silver, Arin fiery Grump amber).
   - **Hard Gate:** Both `f48` (vs aligned `f17`) and `f50` (vs aligned `f18`) MUST expose **`>= 35px`** of visible opaque smear pixels outside the aligned base silhouette (preventing buried smears).
6. **Dodge Roll Volume (`D1 / f41`), Distinct Idle Exhale (`I0 != I3`) & Special-Def Height Lock (`f24` vs `f47`):**
   - **Dodge Roll (`f41`):** Mid-roll tuck `D1` MUST retain full tucked somersault body volume — **Hard Gate:** `bbox_h >= 40px` (never collapse into a tiny `26px` marble!).
   - **Non-Duplicate Idle (`f8` vs `f31`):** `I3 (f31)` MUST be a genuinely animated exhale/cloth-settle frame with zero lower-body/foot shift — **Hard Gate:** `changed_px(f8, f31) >= 100`.
   - **Special-Def Continuity (`f24` vs `f47`):** Because `HERO_V2_FRAMES.special_def = [24, 47, 24, 47]`, `f47` MUST be a true kinetic alternate of `f24`'s stance (matching crouch/upright posture and energy arcs) — **Hard Gate:** `|bbox_h(f24) - bbox_h(f47)| <= 12px` (zero vertical squat/stand teleport!).
   - Velocity-locked walk/sprint animation MUST index weapon sockets dynamically via `currentFrame.index - 1` (never hardcoded `frameNum % 8`!) and calibrate `strideCyclePx` to true heel-to-heel cycle length.
7. **Zero Stray Debris or Chroma Halos:**
   - **Hard Gate:** `0.0%` magenta/green chroma fringe and `0` floating stray islands `<= 8px` across every active frame.

---

## 2. Portrait Anti-Fidget & Polarity Rules

### Root Causes Eliminated (Waves 4B–5)
Generating animated portrait panels independently caused hair, ears, backgrounds, and jaw contours to shift 1–5px on every talk beat — compounded by per-letter strobing (`~90ms`) and vertical portrait bobbing. Wave 5 additionally caught subtle ROI feathering overshoot (temple cloth blur on masked Brian, lower-cheek smudge on Yujiro) and inverted neutral/speaking mouth polarity on Yujiro.

### Enshrined Asset Standards ([`tools/stabilize_portraits.py`](../tools/stabilize_portraits.py))
1. **Strict `288×96` RGB 3-Frame Strip + Locked 2px Arcade Bevel:**
   - Frame size `96×96` × 3 (`f0` neutral, `f1` calm talk / gentle blink, `f2` battle shout / glare / prophecy).
   - Every frame locks the exact 2px arcade bevel: outer `(12, 12, 24)`, top/left inner highlight `(104, 114, 152)`, bottom/right inner shadow `(26, 26, 48)`.
2. **Mouth-Open / Closed Polarity Lock (`f0` Closed Neutral -> `f1` Open Speaking):**
   - For every unmasked speaking character (heroes, bosses, and Elder Corvid beak), **`f0` MUST be neutral/closed** (or closed smirk) and **`f1` MUST be visibly open/speaking** (never inverted like legacy Yujiro's open-`f0` / closed-`f1`, and never an eye-shut-only blink during speech!).
   - Masked silent characters (`portrait-brian-anim.png`) animate ONLY within the tight eye-slit ROI (`rx=22.0, clamp_box=(24, 33, 72, 44)`) with zero mask/temple blur.
3. **Pixel-Locked `f0 -> f1` Delta (ZERO Whole-Face Boiling):**
   - `f1` MUST be built from a **100% pixel-exact copy of `f0`** (`outROI_MAD = 0.00`), aligning source `f1` via 2D integer cross-correlation (`±6px`), locally tone-matching perimeter RGB, and tightly feathering ONLY the anatomical mouth/beak/eye-slit ROI (e.g. Yujiro `ry=6.8, feather=1.6, clamp_box=(33, 50, 63, 66)` for zero cheek smudge).
4. **Head-Aligned `f2` Battle / Prophecy Expression & Idempotent Git Source Loading:**
   - Align `f2` to `f0` over outer contour/shoulders (`±6px`) with edge-clean fill and re-locked 2px bevel.
   - `tools/stabilize_portraits.py` loads canonical strips from `git show HEAD:...` by default so re-runs are bit-for-bit idempotent.
5. **Hard CI Gate (`portraits`):**
   - Exact size `288×96` + intact 2px bevel on all 3 frames; `outROI_MAD <= 1.5` *(target `0.00`)*; `inROI_MAD >= 2.0`; `f2_MAD >= 3.0`.

### Enshrined Runtime Cadence Standards (Code-Side)
- **Calm Syllable Dwell:** Talking portraits (`CutsceneScene`, `CorvidRitualScene`, `BanterOverlay`) toggle `f0 <-> f1` on a calm **`170–195ms`** (`190ms` in `BanterOverlay`) syllable cadence — NEVER per-letter strobing!
- **Natural Speech Pauses:** Return cleanly to closed mouth `f0` on whitespace, punctuation, and silent ellipses (e.g., Ninja Brian `...` lines).
- **Zero Vertical Bounce:** NEVER apply `talkBobOffset` vertical hopping onto animated portrait strips.
- **Calm Idle Blinks:** HUD, Character Select, and post-line idle portraits blink gently every **`4.5–7.0s`** (Dev Studio preview uses deliberate `~1.6s` mood holds + dedicated `190ms` `BanterOverlay` Inspector).

---

## 3. Tonal Cohesion, Non-Concrete Contours & Living Sanctuary Integrity

1. **100% Cohesive Modern-Retro Pixel Art (Zero MS-Paint Primitives):**
   - Every runtime gameplay sprite — props (`1224×96`), pickups (`468×36`), held weapons (`420×60` gripped strictly at `(12, 48)`), combat FX (`432×360`), seagulls (`144×36`), corvids (`192×36`, `256×192`, `384×160`), horizontal race hover-bikes (`384×288`) & hazards (`576×192`), vertical race sky-bikes (`256×192`) & hazards/Golem (`480×192`), and `GO >>>` arrows (`192×48`) — must be cohesive 32-bit pixel art extracted through pure-Python Pillow pipelines with `optimize=True`.
2. **Zero Chroma-Key Fringe (`0.0%`), `sel-out` Contours & Dark-Fighter Rim Lift:**
   - Extract on solid `#FF00FF` (or `#00FF00` for magenta/violet art) via 8-CC segmentation, HSV+Euclidean matte removal, **3-ring despill**, crisp post-scale alpha thresholding, and `min_island_px=10` cleanup.
   - Replace flat `#000000` outer borders with hue-tinted dark contours (`sel-out`) and apply cool cyan-steel / moonlit lavender-indigo directional rim-light lift to dark silhouettes (Ninja Brian, Berlin ravens, Elder Corvid, Spire Gargoyles).
3. **Living Sanctuary Integrity Gate (`sanctuary`, Gate 3C):**
   - `public/assets/art/bg-corvid-sanctuary.png` (`480×360` RGB) MUST contain **0 baked static sky-bird blobs** (`0` pitch-black silhouettes across `x=280..430, y=12..72` and `0` dark `lum < 22` components `>= 12px` across open sky `x=308..430, y=12..72`), 0 frozen particles/feathers, and dormant floor runes (animated dynamically in Phaser via pre-baked alpha-only pulses).
   - `corvid-sanctuary.png` (`256×192`, `4×4`) & `corvid-elder.png` (`384×160`, `4×2`): 0 empty frames, `0.0%` chroma, and perched talon `maxY` spread **`<= 1px`** (`[0..6]` sanctuary, `[0..5]` elder).
   - `PERCH_SLOTS` in `src/scenes/CorvidRitualScene.ts`: every primary and `act4Perch` coordinate `(x, y)` MUST stay within `[8..472, 48..348]`, and **zero Act 4 perched birds** may land inside the upper `CORVID AWAKENING` banner box `(x=67..413, y=10..74)`.

---

## 4. Seamless Multi-Layer Parallax, Horizontal/Vertical Roads & Future 2D Arenas

Every scrolling stage uses the declarative 5-layer `StageVisualTemplate` rendered by `StageParallaxRenderer` (or dedicated vertical/2D arena layers for multi-mode stages):

| Layer / Asset | Naming & Size | Mode | Scroll | Hard Quality Gate |
|---|---|---|---|---|
| **L0 Sky** | `sky-*.png` (`768×156`) | RGB | `0.12×` + drift | Non-mirrored asymmetric overlap-fold horizontal wrap (`wrapMAD <= 12.0`, zero Rorschach cloud symmetry at `x=0\|767`) |
| **L1 Far Landmark** | `far-*.png` (`768×164`, train `768×120`) | RGBA | `0.32×` | Transparent upper sky so L0 shines through; seamless horizontal wrap |
| **L2 Midground** | `mid-*.png` (`960×166`) | RGBA | `0.62×` | **Transparent cutouts `>= 28%`** (target `35–55%`); premultiplied-alpha seamless horizontal wrap (`rawA <= 2.0` strict gold — **0 WARN across all 9 midgrounds**, slope `<= 2.0%`, cliff `<= 8px`) |
| **L3 Horizontal Road** | `road-*.png` (`256×150`, `256×158` `W2-R`) | RGB | `1.00×` | Orthographic straightening; 2× horizontal wrap (`wrapMAD <= 18.0`, `ratio <= 2.25×`) |
| **L3 Vertical Road (`W3-R`)** | `road-spire-ascent.png` (`320×256`) | RGB | Vertical Y | Excluded from horizontal wrap; **vertical-axis wrap (`y=h-1 \| y=0`)**: **`wrapMAD_Y <= 14.0`**, **`ratio <= 2.25×`**, zero horizontal V-chevrons |
| **Vertical Side Wall (`W3-R`)** | `wall-spire-ascent.png` (`96×256`) | RGBA | `0.55×` Y | Mirrored right wall via `flipX`; **vertical-axis wrap**: **`wrapMAD_Y <= 16.0`**, **`rawA <= 2.0`**, `0.0%` chroma |
| **2D Arena Floor (`W3-B+`)** | `floor-*.png` (`256×256` tileable!) | RGB | 2D X & Y | **NEVER ship a raw `960×540` single bitmap!** Enforce 2D tileable **H+V seamless wrap** (`wrapMAD_X <= 16.0`, `wrapMAD_Y <= 16.0`, both ratios `<= 2.25×`) |
| **L3.5 `ROAD_FX`** | Depth **`-5`** (`STAGE_DEPTHS.ROAD_FX`) | Runtime | `1.00×` | Wet neon shimmers, curb shadows, headlight pools, and rift reflections ALWAYS sit at depth `-5` |
| **L4 Foreground** | `fg-*.png` (`960×360`) | RGBA | `1.22×` | **`>= 80%` empty transparent**; sparse ~480px framing; auto-dims during combat locks |

**Multi-Mode Vehicle Swap-Lock Rules (`race`, Gate 3D):**
- `race-bikes.png` (`384×288`, `4×3`): 12/12 non-empty, `0.0%` chroma, ride `noseX` spread `<= 2px`, wheel `bottomY` spread `<= 3px`.
- `vertical-bikes.png` (`256×192`, `4×3`): 12/12 non-empty, `0.0%` chroma, cross-row nose `minY` spread `<= 2px` so live mid-flight driver swaps never jump vertically.
- `race-hazards.png` (`576×192`, 12/12) & `vertical-hazards.png` (`480×192`, 10/10): 0 empty frames, `0.0%` chroma.

**Never use `ImageOps.mirror` to fake tiling** — mirrored seams create glaring Rorschach peaks, butterfly clouds, and V-chevron road cracks. Always compose distinct bays/slices with periodic premultiplied-alpha overlap-folding.

---

## 5. Musical Taste Constitution (*Metal Slug* Craft × Curated Artist DNA)

Audio in *Streets of Grump* is synthesized 100% live via pure Web Audio API (`src/audio/{fmSynth,tracks,sfx}.ts`) with **21 tracks** and **60 dual-mode SFX** plus a click-free live A/B toggle (`modernAudioMix`) between **Metal Slug Band Engine v2.1** and **Classic 16-Bit YM2612 FM**.

### Aesthetic North Star (Enshrined Personal Taste)
Reject flat, cheesy GM synthwave saw-arp loops and superficial timbre-only "homages." Combine **Nazca / SNK *Metal Slug* live-band instrumentation** with the genuine rhythmic grooves, harmonic craft, hooks, and emotional DNA of these cornerstone artists:

- **Pet Shop Boys** — sleek nocturnal European synth-pop poise, pulsing 16th minor-9th octave bass, `gated80s` snare, bittersweet minor-to-major turns, spaced `orch_hit` punctuation (*Title A2*, *Berlin Street*).
- **Roxette** — soaring melodic stadium-rock/pop hooks, bright driving rhythm guitars, unstoppable chorus lifts (*Glasgow Street B*, *Rift Highway*, *Airship*, *Spire Ascent A2/B*, *Victory*).
- **Ninja Sex Party (NSP) & TWRP** — infectious slap-bass & Clavinet funk pockets, 4-vowel talkbox leads, joyful glam-rock heroism (*Title B*, *Character Select*, *Banter Groove*, *Emerald Ruins*).
- **Poets of the Fall (incl. *Old Gods of Asgard*)** — cinematic alt-rock pathos, singing lyrical lead-guitar swells, cathartic crescendo bridges (*Corvid Sanctuary*, *Cutscene*, *Final Boss*) and crushing drop-D titan metal + half-time stomps (*Colossus Arena*, *Yujiro*).
- **Dogstar** — grounded, warm 90s alt-rock picked P-bass & guitar drive with live-room pocket (*Glasgow Subway A2*, *Airship*).
- **The Prodigy** — relentless UK big-beat `breakbeat` punch, snarling diode-clipped 303 acid rests & slides (`~`), chromatic punk guitar stabs (*Berlin Club*, *Boss*, *Baki Arena*, *Yujiro*, *Spire Ascent A/C*).
- **'80s Glasgow Cult Classics:**
  - **Simple Minds** — widescreen Scottish anthem chorus-arps and hypnotic motorik pulse (*Glasgow Street A*).
  - **The Blue Nile** — rain-glistened midnight Glasgow Rhodes spaciousness, restraint, and glass-bell hush with zero Latin percussion clutter (*Title A*, *Cutscene*).
  - **Deacon Blue** — soulful blue-eyed piano-stride warmth and heartfelt melodic storytelling (*Glasgow Street A2*, *Victory B*).
  - **Orange Juice** — crisp, witty Postcard-Records clean-Strat Glasgow funk-guitar snap (*Glasgow Subway A*, *Banter Groove*).
  - **The Jesus and Mary Chain** — hypnotic fuzz-wall twin guitars locked over the iconic *Just Like Honey* drum beat (`K..K..S...K.S...`) (*Glasgow Subway B*).

### Enshrined Audio DSP & Homage Guardrails (Wave 5 Permanent Rules)
1. **Zero Per-Note `WaveShaper` or Sub-3.5Hz LFO Churn (Pi Zero 2 W Safe):**
   - NEVER instantiate per-note `WaveShaperNode`s or slow modulation LFOs inside note triggers. Allocate all **7 persistent shared DSP buses** ONCE inside `buildAudioGraph()`: `guitarLeadAmpBus`, `guitarRhythmAmpBus`, `hornBus`, `rotaryBus`, `'80s Stereo Chorus Bus` (`chorusIn/Out`, 13ms L / 18ms R, single 0.58Hz LFO zeroed in `lowCpu`), `talkboxBus`, and `acidDriveBus` (asymmetric hard-diode clipper, `oversample='none'`).
2. **Parallel-Bandpass 4-Vowel `talkbox_lead` (Zero Resonance Spikes):**
   - Synthesize `talkbox_lead` through 2 parallel `bandpass` formants (`Q=5.2/6.0`) + chest lowpass + 4-vowel cycle (`oo / ow / aa / ee`) — NEVER stacked series peaking filters (which caused `+17.5 dB` spikes). Keep output normalized cleanly (`avgEff ~0.195`, matching `sax_solo` and sitting smoothly under `horn_section` / `lead_guitar`).
3. **`±1.5 dB` Modern ↔ Classic Loudness Parity:**
   - Every track MUST stay within **`±1.5 dB`** RMS loudness between Modern Band Engine v2.1 and Classic 16-Bit YM2612 FM so toggling `modernAudioMix` live never jumps volume.
4. **Authentic Artist Grooves Over Cosmetic Timbre Swaps:**
   - Match genuine genre drum characters (`snareStyle: 'live' | 'gated80s' | 'breakbeat'`) and rhythmic DNA (*Just Like Honey*, Prodigy breakbeats, half-time titan stomps, zero Latin percussion bleed in quiet nocturnal ballads, zero `orch_hit` pad spam, zero silent harmonic voids when strings hold chorus harmony).
5. **Non-Repetitive 16-Bar (`256`-Step) Forms & Voice Ceilings:**
   - All flagship stage, boss, race, banter, and title tracks run 16 bars (`A -> A2 -> B -> C`, 24–38s) with compile-time articulations (`!`, `?`, `~`, `^`, `v`, `'`) and stay inside Pi Zero 2 W voice ceilings (`<= 36` normal / `<= 22` `lowCpuMode`), smooth Pause 650Hz low-pass muffle, live `setCombatIntensity(0 | 1 | 2)`, and zero-click `attachCleanup` SFX hygiene.

---

## 6. Combat Feel, Phaser 4, Multi-Mode Integrity & Pi Zero 2 W Guardrails

### Combat Feel, Multi-Mode & Ergonomics
- **Responsive Always-On Core Moveset:** Tactical Dodge/Roll (`260ms`, `160ms` i-frames, `550ms` cooldown, Just-Evade `invulnMs >= 140` + instant Attack/Jump counter cancel + `combo_rank` chime), True Sprint (`1.42×`) + Running Blitz, Unarmed Back-Attack (`Attack+Jump` chord when unarmed, `295ms`), and Corner Wall-Bounce Juggle Window (`WALL JUGGLE! +300`, strictly guarded against mid-air infinite jab loops).
- **Zero Input Drops or 2P Collisions:** Transient presses (`justAttack`, `justJump`, `justSpecial`, `justDodge`, `justDodgeButton`, `justAssist`, `justPause`) latch inside `pollDuringHitstop()`. Dedicated `justDodgeButton` separates button presses from `2× Up/Down` lane taps; `SHIFT` stays P2 Swap and `justPause` never collides with P2 Swap.
- **Zero-Overlap `480×360` HUD & Pause Sync:** Bottom-left Enemy/Boss HP (`x=8..276`) and bottom-right `BanterOverlay` (`x=282..474, y=306..356`, `192×50`) keep a 6px gutter; `PauseScene` pauses and resumes `HudScene` alongside `parentSceneKey` so banter timers and toasts freeze cleanly while paused.
- **Multi-Mode Cleanliness:** All campaign & scene transitions route through `StageRouter` (`StageScene`, `HorizontalRaceScene`, `VerticalRaceScene`, `RoamingBossScene`). Deep-link URL fallbacks require explicit `urlStage === stageDef.id` so deep links never leak across later campaign stages.

### Phaser 4 Hard Safety Rules
1. **Null-Safe Camera Access:** ALWAYS use optional chaining `this.cameras?.main?.` in `SHUTDOWN`, subscriptions, and delayed callbacks.
2. **Phaser 4 Tint API:** NEVER call Phaser 3's removed `setTintFill()`. Use `sprite.setTintMode(Phaser.TintModes.FILL); sprite.setTint(color);` and ALWAYS restore `sprite.clearTint(); sprite.setTintMode(Phaser.TintModes.MULTIPLY);`.
3. **Never Call `this.tweens.killAll()`:** Track scene tweens, timers, and ephemeral FX in self-pruning `Set`s (`phaseTweens`, `phaseTimers`, `ephemeralFx`) so active camera Wipe filters never freeze and long boss fights never accumulate unbounded arrays.
4. **Zero-Allocation Hot Loops:** Pool per-frame HUD snapshots, scratch objects, and hoisted `compactInPlace` predicates in `StageScene`, `HorizontalRaceScene`, `VerticalRaceScene`, and `RaceModeHelpers`; dirty-check all `HudScene` fill/stroke/tint writes; pre-bake static Graphics layers once and animate alpha only.
5. **Strict Printable ASCII (`32..126`) & Text-Fit Ceilings:**
   - **Hard Gate (`ascii`):** `0` non-ASCII chars anywhere in comment-stripped `src/{scenes,entities,systems,data,config}/` (excl. Studio-only `storyArc.ts`).
   - **Hard Gate (`integrity`):** Every `IN_STAGE_BANTER` line MUST be strictly ASCII `32..126` and **`<= 46` chars** (preventing `BanterOverlay`'s `.slice(0, 48)` mid-word cutoff); every `CUTSCENES` line MUST be strictly ASCII `32..126` and fit cleanly inside **`<= 4` BMFont-12 wrapped rows** (`<= 104` chars hard cap; author all new cutscene lines **`<= 96` chars**).

### Pi Zero 2 W Hardware & Standalone Bundle Ceilings
- **Active Uncompressed RGBA8 VRAM (`budget` Gate):**
  - Summed across all active runtime PNGs in `public/assets/{art,sprites,font}/` (excluding Studio-only `_qa*`, `cutscene-corvid.png`, and unused `bg-*.png`).
  - **`<= 64 MB`:** Safe upfront preload in `BootScene` (Wave 5 baseline: **`52.57 MB`** across `113` active PNGs — `11.43 MB` below WARN!).
  - **`64–72 MB`:** `WARN` — begin preparing `WorldLoaderScene` lazy streaming.
  - **`> 72 MB`:** **HARD FAIL** — mandatory `WorldLoaderScene` lazy streaming.
- **Single-Texture WebGL Ceiling:** Every active PNG MUST satisfy `max(width, height) <= 1280px` (V2 HD hero sheets strictly `960×840`).
- **Offline Standalone Bundle (`integrity` Gate):** `WARN > 15.0 MB`, **HARD FAIL `> 16.0 MB`** (`optimize=True` on every PNG export, preserve `releaseInlineAssets()` post-boot).
- **`piPerformanceMode` Caps:** Cap simultaneous audio sources `<= 22`, zero chorus LFO, disable WebGL camera filters & heavy ghost afterimages, lock `CameraDirector2D` zoom to `1.0`, cap sanctuary ravens (`8`), and cap race speedlines/projectiles cleanly.

---

## 7. Automated Harness Reference (`tools/qa_asset_harness.py`)

| Gate | `--only` Key | Enforced Invariants | Exit Behavior |
|---|---|---|---|
| **1. Portrait Anti-Fidget** | `portraits` | `288×96`, intact 2px bevel, synced tight facial ROIs, `outROI_MAD <= 1.5`, `inROI_MAD >= 2.0`, `f2_MAD >= 3.0` | Hard Fail |
| **2. Hero & Boss Walk Fidelity** | `characters` | Strict `--require-v2-heroes` (default ON): all `hero-*.png` `960×840` 56f HD, `footY <= 1px` (`<= 2px` boss), `headX <= 1.5px` (with Arin `ignore_red_cloth=False`), `0.0%` chroma, `0` islands `<= 8px`, `halfIoU <= 0.78`, `torsoRet >= 0.85`, `consecAvg >= 0.65`, `upperMin >= 0.70`, `D1 >= 40px`, `I0!=I3 >= 100px`, `|h24-h47| <= 12px`, `f48/f50 smear >= 35px` | Hard Fail |
| **3A. World Objects & Sprites** | `world` | Exact dims for all 13 world/corvid/race/vertical sheets (`props`, `items`, `held-weapons`, `fx`, `seagull`, `corvid`, `corvid-sanctuary`, `corvid-elder`, `race-bikes`, `race-hazards`, `vertical-bikes`, `vertical-hazards`, `go-arrow`) + `0.0%` chroma across all sprite families | Hard Fail |
| **3B. Seamless Stage Layers** | `stages` | `mid-*` `960×166`, cutout `>= 28%`, seamless alpha wrap (`rawA <= 2.0`); `fg-*` `960×360`, transparent `>= 80%`; horizontal `road-*` 2× wrap (`<= 18.0`, `<= 2.25×`, excludes vertical roads); `sky-*` `768×156` (`<= 12.0`) | Hard Fail (`WARN` -> Fail in `--strict`) |
| **3C. Living Sanctuary** | `sanctuary` | `bg-corvid-sanctuary.png` `480×360` RGB w/ `0` baked sky-bird blobs; `corvid-sanctuary` & `corvid-elder` 0 empty frames, `0.0%` chroma, perched talon `maxY` spread `<= 1px`; `PERCH_SLOTS` in `[8..472, 48..348]` & `0` Act 4 banner overlaps `(67..413, 10..74)` | Hard Fail |
| **3D. Race & Multi-Mode** | `race` | `race-bikes` (`12/12`, `noseX <= 2px`, `wheelY <= 3px`), `race-hazards` (`12/12`), `vertical-bikes` (`12/12`, cross-row `minY <= 2px`), `vertical-hazards` (`10/10`), vertical wrap on `road-spire-ascent` (`320×256` RGB, `wrapMAD_Y <= 14.0`, `<= 2.25×`) & `wall-spire-ascent` (`96×256` RGBA, `wrapMAD_Y <= 16.0`, `rawA <= 2.0`), auto 2D H+V wrap on future `floor-*.png` | Hard Fail |
| **4A. BMFont ASCII Safety** | `ascii` | `0` non-ASCII chars in comment-stripped `src/{scenes,entities,systems,data,config}/` (excl. `storyArc.ts`) | Hard Fail |
| **4B. Pi Zero 2 W Budget** | `budget` | Active RGBA8 VRAM `<= 72 MB` (`WARN` at `64 MB`), every active texture `max(w, h) <= 1280px` | Hard Fail |
| **5. Catalog & Boot Parity** | `integrity` | `MusicTrack === RAW_TRACKS === MUSIC_TRACK_CATALOG` (`21/21`), `SfxName === sfx.ts switch === SFX_CATALOG` (`60/60`), 0 invalid runtime audio literals, `IN_STAGE_BANTER` ASCII `<= 46` chars, `CUTSCENES` ASCII `<= 4` BMFont rows (`<= 104` chars), `BootScene.ts` ↔ `public/assets` 100% parity (`0` missing / `0` orphaned), optional standalone HTML ceiling (`WARN > 15 MB`, `FAIL > 16 MB`) | Hard Fail |

