# Streets of Grump — Taste Constitution & Quality Gates (Waves 1–6 · v3.0)

> **Purpose:** This document is the permanent engineering and aesthetic constitution for *Streets of Grump* (`v3.0`). Every lesson learned across Waves 1–6 is enshrined here as an explicit, non-negotiable standard — enforced automatically by **`npm run qa:assets -- --strict`** ([`tools/qa_asset_harness.py`](../tools/qa_asset_harness.py)) and **`python3 tools/qa_audio_audit.py --all`** ([`tools/qa_audio_audit.py`](../tools/qa_audio_audit.py)) so regressions, emotion-strobing portraits, puppet walks, floating weapons, harsh ear-fatiguing audio, seam tears, chroma halos, non-ASCII font bugs, audio catalog drift, or Pi Zero 2 W budget overruns never ship again.

---

## Mandatory Pre-Publish Checklist

Before any Wave, new hero (`#4–#6`), new boss, new stage (`World 4+`, `vertical_race`, `roaming_boss`), or GitHub Pages publish is considered complete, **all 6 gates must pass**:

```bash
npm run qa:assets -- --strict          # Pure Python + Pillow CI harness (all 9 pixel/ASCII/VRAM/integrity gates) -> exit 0
python3 tools/qa_audio_audit.py --all  # Symbolic + acoustic FFT/LUFS/True-Peak/Loop-Seam audit on all 21 MP3s -> exit 0
npm run typecheck                      # TypeScript strict check (tsc --noEmit) -> exit 0
npm run build:prod                     # Production bundle (Studio stripped, 21 MP3s preserved) -> exit 0
npm run build:standalone               # Offline single-file HTML (< 15.0 MiB target, 0 embedded MP3s) -> exit 0
```

Plus **mandatory visual inspection**: every newly generated or modified sprite sheet, portrait strip, weapon rig sheet, or stage layer MUST be inspected on a zoomed contact sheet / diff heatmap via `view_file` (never ship blind on numbers alone).

Targeted fast checks during active development:
- `python3 tools/qa_asset_harness.py --only portraits -v`
- `python3 tools/qa_asset_harness.py --only characters -v` *(enforces `--require-v3-heroes` 64f `960×960` by default; pass `--no-require-v3-heroes` only for legacy WIP)*
- `python3 tools/qa_asset_harness.py --only world,stages -v`
- `python3 tools/qa_asset_harness.py --only sanctuary,race -v`
- `python3 tools/qa_asset_harness.py --only ascii,budget,integrity -v`
- `python3 tools/qa_asset_harness.py --json` *(machine-readable JSON telemetry report)*
- `python3 tools/qa_asset_harness.py --warn-only` *(non-blocking diagnostic audit)*
- `python3 tools/qa_asset_harness.py --strict` *(escalates all warnings to hard failures)*

---

## 1. Character Animation, 16-Frame Combatants & Anti-Puppet Rules (v3.0)

### Root Causes Eliminated (Waves 4–6 Forensic Audits)
Waves 4–5 eliminated flat 90° cardboard side-profiles, duplicated left/right half-cycles, unconditional red-cloth stripping on red/maroon-garbed characters (Arin's hoodie), buried smears, collapsed dodge rolls, near-duplicate `I3` idle frames, and height-teleporting `special_def` alternates. Wave 6 additionally identified and permanently banned: Walk10 double-clutch stalls (`adjFullIoU > 0.84`) or leg-snaps (`< 0.58`), Sprint6 `SP1` head-snaps (`headX > 2.5px`), Idle4 boot sliding (`footSpan > 3px`), empty-air weapon sockets (`alpha <= 0`), legacy 3-frame enemy hopping (`enemy-*.png` upgraded to 16f 8-frame 3/4 walks), and 2-frame biker stutter (`biker-*.png` upgraded to 6f with 4-frame smooth ride).

### Enshrined Standards
1. **Strict V3 64-Frame Hero Floor (`--require-v3-heroes`, Default ON):**
   - All unlocked heroes (Danny, Brian, Arin — and any future hero `#4–#6`) MUST ship as **`960×960`** (`8×8 = 64` frames of `120×120`, strictly `< 1024px` per axis): 10-frame 3/4 walk (`[0..7, 29, 30]`), 4-frame feet-pinned idle (`[8, 9, 10, 31]`), 4-frame jump (`32, 11, 33, 12`), 6-frame head-locked sprint (`34..39`), 4-frame full-volume dodge roll (`40..43`), top-layer smeared jabs/finishers (`44..50`), unarmed `back_attack` (`51`), AND **Row 7 (`56..63`) dedicated weapon mastery** (`56` weapon_idle_ready, `57` weapon_heavy_rest, `58` weapon_aim, `59` weapon_fire_recoil, `60` weapon_throw_windup, `61` weapon_throw_release, `62..63` weapon_special).
   - Legacy `960×840` (56f) and `960×480` (32f) hero sheets fail CI by default under `--require-v3-heroes`.
   - **Hard Hero Gates:**
     - `0` empty frames in `0..63`, `0.00%` chroma, `0` stray islands `<= 8px`, walk `footSpread <= 1px`, walk `headX <= 1.5px`.
     - Walk10 smooth flow: **`0.58 <= adjFullIoU <= 0.84`** (avg `>= 0.65`, `upperMin >= 0.70`), **`halfFullMax <= 0.79`**, **`torsoRet >= 0.85`**.
     - Sprint6 head lock: **`headX_range <= 2.5px`** (bans `SP1` head-snap).
     - Idle4 boot pin: **`foot_span_range <= 3px`** (bans idle boot sliding) AND `I0 (f8) != I3 (f31) >= 100px`.
     - Wave 5 anti-regressions preserved: `D1 (f41) bbox_h >= 40px`, `|h24 - h47| <= 12px`, `f48` & `f50` visible smear `>= 35px`.
     - **64/64 Weapon Socket Sanity:** Every `WEAPON_SOCKETS.<hero>.byFrame[0..63]` coordinate `(60 + x, 114 - y)` MUST land on **`alpha > 0`** inside its exact frame (zero empty-air floating weapons!).
2. **ALL 5 16-Frame Bosses, ALL 9 16-Frame Enemies/`miniboss-jock` & ALL 3 6-Frame Bikers (`tools/extract_enemy_boss_v3.py`):**
   - **5 Bosses (`boss-*.png`, `4×4` 16f):** 8-frame 3/4 walk across `[8, 9, 10, 11, 12, 13, 1, 2]`, breathing `idle_2` (`f3`), `guard` (`f14`), `roar` (`f15`).
   - **9 Regular Enemies + `miniboss-jock.png` (`4×4` 16f):** 8-frame 3/4 walk across `[8..15]`, breathing `idle_2` (`f1`), dedicated `guard` (`f2`), ready alt-idle (`f3`).
   - **3 Mounted Bikers (`biker-*.png`, `864×120` = `6×1` of `144×120`):** 4-frame smooth ride `[0..3]`, `attack/brake` (`f4`), `hurt/skid` (`f5`).
   - **Hard Combatant Gates:** `0` empty frames, `0.00%` chroma, `0` islands `<= 8px`, **`footSpread <= 1px`**, **`torsoRet >= 0.84`**, **`halfLegIoU <= 0.68`** (hover glide allowed on `boss-jk.png` and `enemy-blackmage.png`), **`headX <= 1.5px`** (with `jk_face` mode on `boss-jk.png` and `<= 2.5px` on `boss-conehead.png`'s tilted traffic cone), and biker ride `topPop <= 1px` (`<= 2px` on boar-gallop `biker-fantasy.png`).
3. **`ignore_red_cloth` Character Guard (NEVER Strip Red/Maroon Clothing!):**
   - Ignoring red cape/scarf pixels during skull/pelvis measurement is ONLY valid for trailing secondary accessories (Danny's red cape, Brian's red scarf). Gate `ignore_red_cloth = (name != "arin")` (and for any future hero wearing red/maroon primary garments) across both `extract_ai_sprites.py` and `qa_asset_harness.py`.

---

## 2. Calm 4-Frame Portrait & Anti-Strobe Rules (v3.0)

### Root Causes Eliminated (Waves 4B–6)
Wave 6 permanently eliminated emotion-jumping dialogue portraits (where talking jumped between neutral `f0` and roaring `f2` via `isDramaticLine`, or binary `f1 <-> f2` mouth snapping) and expanded all 9 speaker strips from 3 frames to 4 frames so normal speech NEVER touches the dramatic shout frame.

### Enshrined Asset Standards ([`tools/stabilize_portraits.py`](../tools/stabilize_portraits.py))
1. **Strict `384×96` RGB 4-Frame Strip + Locked 2px Arcade Bevel:**
   - Frame size `96×96` × 4:
     - **`f0`**: Neutral closed portrait (preserved verbatim with locked 2px arcade bevel `(12,12,24)` / `(104,114,152)` / `(26,26,48)`).
     - **`f1`**: Subtle half-open talk (`~2px` parting) / Ninja Brian half-lidded blink / Elder Corvid `2px` lower-beak hinge — pixel-crafted directly from `f0` in the **exact same emotion**.
     - **`f2`**: Natural conversational open talk (`~4px` parting) / Ninja Brian calm full blink / Elder Corvid `5px` lower-beak hinge — pixel-crafted directly from `f0` in the **exact same emotion**.
     - **`f3`**: Dramatic Battle Shout / Ninja Brian glowing Death Glare / Elder Corvid starlight prophecy (phase-aligned to `f0` via `±6px` 2D cross-correlation). **Strictly isolated for battle shouts, boss phase roars, and explicit `/studio/` `TEST BATTLE SHOUT (f3)` — NEVER flashed during normal speech!**
2. **Exact Pixel-Locked Outer ROI (`outROI_MAD == 0.00`) & Monotonic Aperture Progression:**
   - **Hard CI Gate (`portraits`):**
     - Exact size **`384×96`** + intact 2px bevel on **all 4 frames** (`f0..f3`).
     - **`outROI_MAD == 0.00`** on BOTH `f0->f1` AND `f0->f2` (zero hair, brow, eye, cheek, or background boiling!).
     - Monotonic interior progression: **`0.0 < inROI_MAD(f0, f1) < inROI_MAD(f0, f2) <= 36.0`** (with `inROI_MAD(f0, f1) >= 2.0`).
     - Distinct dramatic frame: **`f3_MAD >= 3.0`**.
3. **Static Runtime Anti-Strobe Gate (`CutsceneScene.ts`):**
   - `PortraitTalkController` drives all talking loops across `CutsceneScene`, `BanterOverlay`, `CorvidRitualScene`, and `/studio/` with a smooth syllable/vowel envelope **`0 -> 1 -> 2 -> 1 -> 0`** (returning cleanly to `f0` on punctuation/spaces/ellipses, Brian-only serene eye-blinks, zero vertical portrait bounce).
   - Gate 1 statically verifies `src/scenes/CutsceneScene.ts` contains **ZERO `isDramaticLine`**, **ZERO `f1<->f2` or `f3` speech strobing**, and active `portraitTalk.update(...)` wiring.

---

## 3. Weapon Combat 3.0 Rig, Tonal Cohesion & Living Sanctuary Integrity

1. **Weapon Rig v3.0 & 100% Cohesive Modern-Retro Pixel Art (Zero Floating Weapons or MS-Paint Primitives):**
   - **`held-weapons.png` (`720×60`, `12×1` of `60×60`):** All 12 weapons across 4 grip archetypes (`melee_light`, `melee_heavy`, `ranged_gun`, `thrown_pack`) with exact per-weapon `(gripX, gripY)` and `(muzzleX, muzzleY)` coordinates.
   - **`items.png` (`648×36`, `18×1` of `36×36`):** Food, score, and all 12 floor weapon pickups.
   - **`hand-clasps.png` (`64×96`, `4×6` of `16×16`):** Foreground finger/glove clasp overlays (4 grip styles × 6 hero rows) rendered on Layer 3 over the weapon handle via shared `resolveWeaponRigTransform()` in `src/data/weaponSockets.ts`.
   - **`fx-weapons.png` (`288×96`, `6×2` of `48×48`):** Muzzle flashes, laser/SMG/arcane bolts, brass shell casing, tumbling Irn-Bru fizz-bomb, fizzy explosion splash, spinning kunai.
   - **Hard Gate (`world`, Gate 3A):** Exact dims on all 15 world/corvid/race/vertical/weapon sheets, `0.00%` chroma across every runtime sprite sheet, and strict **`0` empty cells & `0` stray islands `<= 8px`** across `held-weapons.png`, `items.png`, `hand-clasps.png`, and `fx-weapons.png`.
2. **Zero Chroma-Key Fringe (`0.00%`), `sel-out` Contours & Dark-Fighter Rim Lift:**
   - Extract on solid `#FF00FF` (or `#00FF00` for magenta/violet art) via 8-CC segmentation, 3-ring despill, crisp alpha thresholding, `min_island_px=10` cleanup, hue-tinted dark contours (`sel-out`), and cool cyan/lavender rim lift on dark silhouettes.
3. **Living Sanctuary Integrity Gate (`sanctuary`, Gate 3C):**
   - `public/assets/art/bg-corvid-sanctuary.png` (`480×360` RGB): **0 baked static sky-bird blobs**, 0 frozen feathers, dormant floor runes.
   - `corvid-sanctuary.png` (`256×192`, `4×4`) & `corvid-elder.png` (`384×160`, `4×2`): 0 empty frames, `0.0%` chroma, perched talon `maxY` spread `<= 1px`.
   - `PERCH_SLOTS` in `CorvidRitualScene.ts`: all coordinates within `[8..472, 48..348]`, `0` Act 4 banner overlaps `(67..413, 10..74)`.

---

## 4. Seamless Multi-Layer Parallax, Horizontal/Vertical Roads & Future 2D Arenas

Every scrolling stage uses the declarative 5-layer `StageVisualTemplate` rendered by `StageParallaxRenderer`:

| Layer / Asset | Naming & Size | Mode | Scroll | Hard Quality Gate |
|---|---|---|---|---|
| **L0 Sky** | `sky-*.png` (`768×156`) | RGB | `0.12×` + drift | Non-mirrored asymmetric overlap-fold wrap (`wrapMAD <= 12.0`) |
| **L1 Far Landmark** | `far-*.png` (`768×164`, train `768×120`) | RGBA | `0.32×` | Transparent upper sky; seamless horizontal wrap |
| **L2 Midground** | `mid-*.png` (`960×166`) | RGBA | `0.62×` | **Cutouts `>= 28%`** (target `35–55%`); premultiplied-alpha seamless wrap (`rawA <= 2.0`, slope `<= 2.0%`, cliff `<= 8px`) |
| **L3 Horizontal Road** | `road-*.png` (`256×150`, `256×158` `W2-R`) | RGB | `1.00×` | Orthographic straightening; 2× horizontal wrap (`wrapMAD <= 18.0`, `ratio <= 2.25×`) |
| **L3 Vertical Road (`W3-R`)** | `road-spire-ascent.png` (`320×256`) | RGB | Vertical Y | Excluded from H-wrap; **vertical wrap (`y=h-1 \| y=0`)**: `wrapMAD_Y <= 14.0`, `ratio <= 2.25×` |
| **Vertical Side Wall (`W3-R`)** | `wall-spire-ascent.png` (`96×256`) | RGBA | `0.55×` Y | Mirrored right via `flipX`; **vertical wrap**: `wrapMAD_Y <= 16.0`, `rawA <= 2.0`, `0.0%` chroma |
| **2D Arena Floor (`W3-B+`)** | `floor-*.png` (`256×256` tileable) | RGB | 2D X & Y | 2D tileable **H+V seamless wrap** (`wrapMAD_X <= 16.0`, `wrapMAD_Y <= 16.0`, ratios `<= 2.25×`) |
| **L3.5 `ROAD_FX`** | Depth **`-5`** (`STAGE_DEPTHS.ROAD_FX`) | Runtime | `1.00×` | Wet shimmers, curb shadows, headlight pools, and rift reflections ALWAYS sit at depth `-5` |
| **L4 Foreground** | `fg-*.png` (`960×360`) | RGBA | `1.22×` | **`>= 80%` empty transparent**; sparse ~480px framing; auto-dims during combat locks |

**Multi-Mode Vehicle Swap-Lock Rules (`race`, Gate 3D):**
- `race-bikes.png` (`384×288`, `12/12`, `0.0%` chroma, ride `noseX <= 2px`, wheel `bottomY <= 3px`), `vertical-bikes.png` (`256×192`, `12/12`, cross-row nose `minY <= 2px`), `race-hazards.png` (`576×192`, `12/12`), `vertical-hazards.png` (`480×192`, `10/10`).

---

## 5. Hybrid Studio Soundtrack & Acoustic Taste Constitution (v3.0)

*Streets of Grump* v3.0 adopts **Option C Hybrid Audio** (`src/audio/{fmSynth,tracks,sfx,trackManifest}.ts`, `tools/render_soundtrack.py`, `tools/qa_audio_audit.py`):
- **Web / Desktop / GitHub Pages / Raspberry Pi Zero 2 W (`modern` default):** Lazy-streams **21 studio-mastered 96kbps VBR MP3 tracks** (`public/assets/audio/*.mp3`, **`6.03 MiB <= 6.5 MiB`**) decoded into a **2-track LRU cache (`< 9 MB` RAM)** with sample-exact looping (`loopStartSec`/`loopEndSec` in `trackManifest.ts`), smooth 180ms equal-power crossfades, shared 650Hz Pause muffle, warm dynamic combat EQ lift, and live FFT spectrum analysis.
- **Offline Single-File Standalone HTML (`dist-standalone/streets-of-grump.html`) & Slow-Network Fallback:** Deliberately excludes `assets/audio/*.mp3` from Base64 embedding (`tools/build_standalone.py`) so the offline HTML stays cleanly `< 15.0 MiB` and automatically runs the rebuilt **Warm Web Audio v3 Engine** (band-limited `PeriodicWave` analog wavetables + anti-fatigue velvet master EQ: `-4.0 dB @ 3.2 kHz`, `-2.8 dB @ 9.5 kHz`, `14.5 kHz` LPF, zero stacked upper-mid spikes).
- **Classic Mode (`modernAudioMix: false`):** Click-free live A/B switch to warm band-limited 16-bit YM2612-style FM synth.
- **65 Dual-Mode SFX (`src/audio/sfx.ts`):** Includes 5 new v3.0 weapon SFX (`gun_laser`, `gun_smg`, `gun_arcane`, `grenade_bounce`, `gun_empty_click`), zero-click `attachCleanup` GC hygiene, and anti-stacking rate guards.

### Aesthetic North Star (Enshrined Artist DNA)
Combine **Nazca / SNK *Metal Slug* live-band craft** with genuine rhythmic grooves, harmonic craft, and hooks from:
- **Pet Shop Boys** (*Title A2*, *Berlin Street*), **Roxette** (*Glasgow Street B*, *Rift Highway*, *Airship*, *Spire Ascent A2/B*, *Victory*), **Ninja Sex Party & TWRP** (*Title B*, *Select*, *Banter Groove*, *Emerald Ruins*), **Poets of the Fall / *Old Gods of Asgard*** (*Corvid Sanctuary*, *Cutscene*, *Final Boss*, *Colossus Arena*, *Yujiro*), **Dogstar** (*Glasgow Subway A2*, *Airship*), **The Prodigy** (*Berlin Club*, *Boss*, *Baki Arena*, *Yujiro*, *Spire Ascent A/C*), and **'80s Glasgow Cult Classics** — **Simple Minds** (*Glasgow Street A*), **The Blue Nile** (*Title A*, *Cutscene*), **Deacon Blue** (*Glasgow Street A2*, *Victory B*), **Orange Juice** (*Glasgow Subway A*, *Banter Groove*), and **The Jesus and Mary Chain** (*Glasgow Subway B* with the *Just Like Honey* beat).

### Hard Acoustic MP3 QA Gates (`python3 tools/qa_audio_audit.py --all`)
Every one of the 21 studio MP3s MUST pass all 6 hard acoustic measurements (zero harshness, zero ear fatigue, zero loop clicks):
- **Spectral Centroid:** **`850 – 1650 Hz`** (bans shrill/tinny treble mixes)
- **Upper-Mid Fatigue Band (`2.5 – 6.5 kHz`):** **`<= 5.5%`** of total spectral energy
- **Harsh / Body Ratio (`2.5–6.5 kHz` vs `120–900 Hz`):** **`<= -10.5 dB`**
- **Integrated Loudness (BS.1770-4):** **`-14.0 ± 1.2 LUFS`**
- **True Peak (4× Oversampled):** **`<= -0.8 dBTP`** with **`0` digital clips**
- **Seamless Loop-Seam Click Delta (19 looping tracks):** **`< -42 dB`**
- **Total Studio MP3 Bundle Size:** **`<= 6.5 MiB`** (Wave 6 actual: **`6.03 MiB`** across 21 tracks)

---

## 6. Combat Feel, Phaser 4, 19 Feature Flags & Pi Zero 2 W Guardrails

### Combat Feel, Boss Polish & Ergonomics
- **Responsive Core Moveset:** Tactical Dodge/Roll (`260ms`, `160ms` i-frames, Just-Evade counter cancel), True Sprint (`1.42×`) + Running Blitz, Unarmed Back-Attack (`Attack+Jump`), Corner Wall-Bounce Juggle (`WALL JUGGLE! +300`), 12-weapon 4-archetype melee/shooting/throwing loop, and optional cinematic **`bossIntroCards`** (default ON; auto-skipped in `piPerformanceMode`).
- **19 Runtime Feature Flags (`FeatureFlags.ts`):** `17` default ON (`softTintedOutlines`, `modernColorDepth`, `enhancedAtmosphere`, `foregroundParallax`, `hitStopAndShake`, `dynamicHitZoom`, `playerFootstepDust`, `enemyHealthBars`, `enemyTelegraphs`, `enemyPoiseSystem`, `bossIntroCards`, `modernAudioMix`, `bonusRaceStage`, `bonusVerticalStage`, `inStageBanter`, `teamAssist`, `superMeterMode`) and `2` default OFF (`coopFriendlyFire`, `piPerformanceMode`).
- **Zero-Overlap `480×360` HUD & Pause Sync:** Bottom-left Enemy/Boss HP (`x=8..276`) and bottom-right `BanterOverlay` (`x=282..474, y=306..356`, `192×50`) keep a 6px gutter; `PauseScene` pauses and resumes `HudScene` alongside `parentSceneKey`.

### Phaser 4 Hard Safety Rules
1. **Null-Safe Camera Access:** ALWAYS use optional chaining `this.cameras?.main?.` in `SHUTDOWN`, subscriptions, and delayed callbacks.
2. **Phaser 4 Tint API:** NEVER call Phaser 3's removed `setTintFill()`. Use `sprite.setTintMode(Phaser.TintModes.FILL); sprite.setTint(color);` and ALWAYS restore `sprite.clearTint(); sprite.setTintMode(Phaser.TintModes.MULTIPLY);`.
3. **Never Call `this.tweens.killAll()`:** Track scene tweens, timers, and ephemeral FX in self-pruning `Set`s so active camera Wipe filters never freeze.
4. **Zero-Allocation Hot Loops:** Pool per-frame HUD snapshots, `WeaponRigTransform` scratch structs, and hoisted `compactInPlace` predicates; dirty-check all `HudScene` writes; pre-bake static Graphics layers once.
5. **Strict Printable ASCII (`32..126`) & Text-Fit Ceilings:**
   - **Hard Gate (`ascii`):** `0` non-ASCII chars in comment-stripped `src/{scenes,entities,systems,data,config}/` (excl. Studio-only `storyArc.ts`).
   - **Hard Gate (`integrity`):** Every `IN_STAGE_BANTER` line ASCII `32..126` & `<= 46` chars; every `CUTSCENES` line ASCII `32..126` & `<= 4` BMFont-12 wrapped rows (`<= 104` chars hard cap; author new lines `<= 96` chars).

### Pi Zero 2 W Hardware & Standalone Bundle Ceilings (Wave 6 v3.0 Actuals)
- **Active Uncompressed RGBA8 VRAM (`budget` Gate):**
  - Wave 6 v3.0 actual: **`59.35 MB`** across **`115`** active runtime PNGs (**`4.65 MB` below `64 MB WARN`**, **`12.65 MB` below `72 MB HARD FAIL`**!).
  - **`<= 64 MB`:** Safe upfront preload in `BootScene`.
  - **`64–72 MB`:** `WARN` — begin preparing `WorldLoaderScene` lazy streaming.
  - **`> 72 MB`:** **HARD FAIL** — mandatory `WorldLoaderScene` lazy streaming.
- **Single-Texture WebGL Ceiling:** Every active PNG MUST satisfy `max(width, height) <= 1280px` (V3 64f hero sheets strictly `960×960`).
- **Studio Audio RAM & Bundle Ceiling:** 2-track decoded LRU `< 9 MB` RAM; 21 MP3s on disk `6.03 MiB <= 6.5 MiB`.
- **Offline Standalone Bundle (`integrity` Gate):** `WARN > 15.0 MiB`, **HARD FAIL `> 16.0 MiB`**, **0 embedded `assets/audio/*.mp3`**.
- **`piPerformanceMode` Caps:** Cap simultaneous Web Audio fallback voices `<= 22`, zero chorus LFO, auto-skip `bossIntroCards`, disable WebGL camera filters & heavy ghost afterimages, lock `CameraDirector2D` zoom to `1.0`, cap sanctuary ravens (`8`).

---

## 7. Automated Harness Reference (`tools/qa_asset_harness.py` v3.0)

| Gate | `--only` Key | Enforced v3.0 Invariants | Exit Behavior |
|---|---|---|---|
| **1. Calm 4f Portraits & Anti-Strobe** | `portraits` | All 9 `portrait-*-anim.png` `384×96`, intact 2px bevel on `f0..f3`, **`outROI_MAD == 0.00`** on `f0->f1` & `f0->f2`, monotonic **`0 < inROI(f1) < inROI(f2) <= 36.0`** (`inROI(f1) >= 2.0`), `f3_MAD >= 3.0`; static check on `CutsceneScene.ts` (`0 isDramaticLine`, `0 f1<->f2 / f3` speech strobing, `portraitTalk.update` wired) | Hard Fail |
| **2. Hero, Boss, Enemy & Biker Fidelity** | `characters` | Strict `--require-v3-heroes` (default ON): all `hero-*.png` `960×960` 64f V3 (`0` empty in `0..63`, `Walk10 adjFullIoU [0.58..0.84]`, `halfFullMax <= 0.79`, `torsoRet >= 0.85`, `Sprint6 headX <= 2.5px`, `Idle4 footSpan <= 3px`, `D1 >= 40px`, `I0!=I3 >= 100px`, `|h24-h47| <= 12px`, `f48/f50 >= 35px`, **64/64 `weaponSockets.ts` `alpha > 0`**); ALL 5 16f bosses (`[8..13,1,2]`), ALL 9 16f enemies + `miniboss-jock` (`[8..15]`), ALL 3 6f bikers (`864×120`): `halfLegIoU <= 0.68` (hover ok on `boss-jk`, `enemy-blackmage`), `torsoRet >= 0.84`, `footSpread <= 1px`, `headX <= 1.5px` (`<= 2.5px` Conehead), `0` chroma, `0` islands `<= 8px` | Hard Fail |
| **3A. World Objects & Weapon Rig** | `world` | Exact dims for all 15 sheets incl. `held-weapons.png` (`720×60` 12f), `items.png` (`648×36` 18f), `hand-clasps.png` (`64×96` `4×6`), `fx-weapons.png` (`288×96` `6×2`) with `0` empty cells, `0.00%` chroma, `0` islands `<= 8px` + `0.00%` chroma across all sprite families | Hard Fail |
| **3B. Seamless Stage Layers** | `stages` | `mid-*` `960×166`, cutout `>= 28%`, seamless alpha wrap (`rawA <= 2.0`); `fg-*` `960×360`, transparent `>= 80%`; horizontal `road-*` 2× wrap (`<= 18.0`, `<= 2.25×`, excludes vertical roads); `sky-*` `768×156` (`<= 12.0`) | Hard Fail (`WARN` -> Fail in `--strict`) |
| **3C. Living Sanctuary** | `sanctuary` | `bg-corvid-sanctuary.png` `480×360` RGB w/ `0` baked sky-bird blobs; `corvid-sanctuary` & `corvid-elder` 0 empty, `0.0%` chroma, perched talon `maxY` spread `<= 1px`; `PERCH_SLOTS` in `[8..472, 48..348]` & `0` Act 4 banner overlaps `(67..413, 10..74)` | Hard Fail |
| **3D. Race & Multi-Mode** | `race` | `race-bikes` (`12/12`, `noseX <= 2px`, `wheelY <= 3px`), `race-hazards` (`12/12`), `vertical-bikes` (`12/12`, cross-row `minY <= 2px`), `vertical-hazards` (`10/10`), vertical wrap on `road-spire-ascent` (`320×256` RGB, `wrapMAD_Y <= 14.0`, `<= 2.25×`) & `wall-spire-ascent` (`96×256` RGBA, `wrapMAD_Y <= 16.0`, `rawA <= 2.0`), auto 2D H+V wrap on future `floor-*.png` | Hard Fail |
| **4A. BMFont ASCII Safety** | `ascii` | `0` non-ASCII chars in comment-stripped `src/{scenes,entities,systems,data,config}/` (excl. `storyArc.ts`) | Hard Fail |
| **4B. Pi Zero 2 W Budget** | `budget` | Active RGBA8 VRAM `<= 72 MB` (`WARN` at `64 MB`; Wave 6 actual `59.35 MB` across `115` PNGs), every active texture `max(w, h) <= 1280px` | Hard Fail |
| **5. Catalog, Audio & Boot Parity** | `integrity` | `MusicTrack === RAW_TRACKS === MUSIC_TRACK_CATALOG` (**`21/21`**), `public/assets/audio/*.mp3` ↔ `trackManifest.ts` (**`21/21`**, exact bytes, `<= 6.5 MiB`), `SfxName === sfx.ts switch === SFX_CATALOG` (**`65/65`** incl. 5 v3.0 weapon SFX), `0` invalid runtime audio literals, `IN_STAGE_BANTER` ASCII `<= 46` chars, `CUTSCENES` ASCII `<= 4` BMFont rows (`<= 104` chars), `BootScene.ts` ↔ `public/assets/{art,sprites,font}` 100% PNG parity (`audio/*.mp3` lazy-streamed), optional standalone HTML ceiling (`WARN > 15 MiB`, `FAIL > 16 MiB`, `0` embedded MP3s) | Hard Fail |


