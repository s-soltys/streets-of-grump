# Streets of Grump: Rage of the Realms (v1.2 Modern-Retro)

A modern-retro `480×360` *Streets of Rage 2 & 4*-inspired 2.5D belt-scrolling beat 'em up built on **Phaser 4.3.0**, **TypeScript**, and **Vite**, starring **Danny Sexbang**, **Ninja Brian** (Ninja Sex Party), and **Arin Hanson** (Game Grumps) across **3 Worlds and 9 playable stages** against **Lord Conehead**, **Baki & Yujiro Hanma**, and satirical final villain **Empress J.K. Scowling**.

## Live Public Links (GitHub Pages)

- **Play Game:** https://s-soltys.github.io/streets-of-grump-play/
- **Dev Content Studio:** https://s-soltys.github.io/streets-of-grump-play/studio/
- **Direct Test Shortcuts:** [Corvid Sanctuary Ritual](https://s-soltys.github.io/streets-of-grump-play/?scene=CorvidRitualScene) · [W2-3 Baki + Yujiro Fight Dome](https://s-soltys.github.io/streets-of-grump-play/?stage=w2-3&boss=1&corvid=1) · [Hanma Exit Cutscene](https://s-soltys.github.io/streets-of-grump-play/?cutscene=berlin_hanma_exit)

> Source code stays private in `s-soltys/streets-of-grump`. Publish updates anytime with `bash tools/publish_pages.sh` (or enable `.github/workflows/deploy-pages.yml` if this repo is ever made public).

## What's New in v1.2 (Modern-Retro Overhaul)

- **Modern-Retro `480×360` Presentation & Variable Entity Size Classes:**
  - Crisp `480×360` internal 4:3 arcade canvas (`1.5×` over classic `320×240`, integer scales `2×` to `960×720` / `3×` to `1440×1080` and cleanly downscales via `Scale.FIT` on Raspberry Pi Zero 2 W / GamePi `320×240`).
  - **32-Frame Hero Sheets (`120×120`, `8×4`):** True 8-frame opposite-leg walk cycles locked to velocity (zero foot-skating!), 4-frame breathing idles, multi-frame combos & weapon swings, and 3-frame animated expressive hero portraits (`96×96`).
  - **Unified Size-Class Profiles (`src/data/entitySizes.ts`):** `standard` (`120×120`), `heavy` (`144×144`), `large_boss` (`160×160` — towering Yujiro Hanma, Conehead, Sven, J.K. Scowling), and future `colossus` (`208×208`) bosses with auto-scaled shadows, hurtboxes, knockback resistance, and super armor.
- **5-Layer Depth Parallax Stages & Living Atmosphere (`StageParallaxRenderer`):**
  - Every stage renders 5 depth-ordered bands (`L0 Sky 0.12×`, `L1 Far Landmark 0.32×`, `L1.5 Dynamic Set-Pieces` like the passing yellow BVG U8 train, `L2 Midground 0.62×` with sky cutouts, `L3 Seamless AI Roads 1.00×`, and `L4 Foreground 1.22×` that auto-dims smoothly during locked brawls) plus wet-street neon reflections, searchlights, crowd flashbulbs, rain, embers, and fireflies.
  - Wide `600–680px` combat arenas keep parallax gliding during fights, with cinematic boss intro pans & slanted arcade warning banners.
- **Weapon Combat 2.0 & Arcade Depth:**
  - Full **3-hit weapon combos**, weapon blitzes, aerial weapon strikes, smooth interpolated fist-socket curves, tapered crescent slash trails, **deliberate Weapon Throw** (`V`/`I`/`T`, `RB`, or 60ms `Attack+Jump` chord — bounces back if uses remain, or shatters with `+50%` crit on final use!), HUD durability badges, and fair max-1-use-per-swing durability (`0` on breakable props).
  - **Arcade Combo Rank meter**, boss Super Armor pip bar & armor-break punishes, tag-swap gray-health bench recovery, and smooth scene transitions.
- **Berlin Baki & Corvid Awakening Arc (`W2-1` -> `W2-2` -> `CorvidRitualScene` -> `W2-3`):**
  - Fight **Sven Gatekeeper** in Kreuzberg, survive **Baki Hanma**'s rigged U8 ambush, rally with benched teammates in the **Corvid Sanctuary Ritual** to unlock permanent **`corvid_awakening`** (`+15% DMG`, `+12% SPD`, `-25% SP Cost`, `1100ms` Swap CD, violet-gold Corvid Spirit Aura, piercing **Corvid Surge** raven finishers), and face the **Baki + Yujiro Hanma** dual boss showdown (Yujiro drops in when Baki hits `40% HP`!).
- **Dual-Mode Hybrid Web Audio Engine (17 Multi-Section Tracks + 43 Arcade SFX):**
  - Zero external audio files — toggle live with zero clicks between **Modern-Retro Hybrid Stereo Synth/Rock** (reverb, ping-pong delay, sidechain pump, brass/supersaw/choir/guitar voices) and authentic **Classic 16-Bit Sega Genesis YM2612 FM**, plus 650Hz arcade pause-menu muffling!
- **Runtime Feature Flag System (`FeatureFlags.ts`):**
  - 13 live-toggleable flags across `TitleScene -> OPTIONS & FLAGS`, in-game `PauseScene -> FEATURE FLAGS`, `/studio/` Tab 5, and non-destructive URL query overrides (`?ff=modernAudioMix:0,dynamicHitZoom:1`, `?ff=+damageNumbers,-foregroundParallax`, `?ff=piPerformanceMode:1`, or `?ff=reset`).
- **Dev Content Studio (`/studio/`):**
  - Browse all **28 animated sprite/world sheets** (Play/Pause, `PREV -1` / `STEP +1`, speed, zoom, Flip-X, Corvid Aura, sockets/hurtboxes, live **Held Weapon Preview**, and 1:1 Size-Class Scale Strip), **Live 480×360 5-Layer Parallax Stage Composite Previewer** + full Art gallery, **Music & SFX Jukebox** (live Modern/Classic A/B, Pause Muffle preview, bar/section tracker, 32-bar spectrum), **Story Arc Timeline + Markdown Notebook**, and **Feature Flags Panel** (with `PI ZERO 2 W PRESET` & shareable `?ff=` URLs).
  - Strippable via `npm run build:prod` (`VITE_DISABLE_STUDIO=true`) and automatically omitted from single-file offline exports.

## Documentation & Templates

- [`docs/TEMPLATES.md`](docs/TEMPLATES.md) — Drop-in recipes for Heroes `#4–#6`, Giant `colossus` Bosses, Weapons, 5-Layer Parallax Stages, and Feature Flags.
- [`story/CHARACTER_BIBLES.md`](story/CHARACTER_BIBLES.md) & [`story/STORY_ARC.md`](story/STORY_ARC.md) — Locked v1.2 visual briefs, palettes, size classes, and narrative/gameplay phases.
- [`docs/PROPOSED_REFACTORS.md`](docs/PROPOSED_REFACTORS.md) — Scoped future architectural proposals.

## Play Locally

```bash
git clone https://github.com/s-soltys/streets-of-grump.git
cd streets-of-grump
npm install
npm run dev
```

- Game: `/`
- Dev Studio: `/studio/`

### Build Modes

```bash
npm run typecheck         # Strict TypeScript check
npm run build             # Multi-page build (game + /studio/)
npm run build:prod        # Production build WITHOUT /studio/
npm run build:standalone  # Single-file offline HTML export (no /studio/)
```

Outputs a lean self-contained single-file HTML bundle at `dist-standalone/streets-of-grump.html`.

## Controls

| Action | 1P Keyboard | 2P Co-Op (P1 / P2) | Gamepad / GamePi |
|---|---|---|---|
| Move | `WASD` or Arrows | `WASD` / Arrows | D-Pad / Left Stick |
| Attack / Pickup | `Z` / `J` / `F` | `F` or `Z` / `Num1`, `/`, or `J` | `X` / `B` |
| Jump | `X` / `K` / `G` | `G` or `X` / `Num2`, `.`, or `K` | `A` |
| Special (costs HP) | `C` / `L` / `H` | `H` or `C` / `Num3`, `,`, or `L` | `Y` |
| **Weapon Throw** | `V` / `I` / `T` (or `Atk+Jump`) | `T` or `V` / `Num4`, `M`, or `I` | `RB` (or `Atk+Jump`) |
| **Swap Hero** | `Q` / `U` / `R` / `Tab` | `R`, `Q`, or `Tab` / `Num0`, `Shift`, or `U` | `LB` (or `RB` unarmed) |
| Start / Pause | `Esc` (Pause) · `Enter` / `Space` | `Esc` / `Enter` | `Start` |

## Raspberry Pi Zero 2 W / GamePi Setup

See [`pi-console/PI_ZERO_2W_SETUP.md`](pi-console/PI_ZERO_2W_SETUP.md) and [`pi-console/StreetsOfGrump.sh`](pi-console/StreetsOfGrump.sh) (supports `?ff=piPerformanceMode:1` for ultra-smooth 60 FPS rendering within 512 MB RAM!).
