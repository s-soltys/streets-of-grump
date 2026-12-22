# Streets of Grump: The Birthday Heist (v3.0 Birthday Edition)

A modern-retro `480×360` *Streets of Rage 2 & 4*-inspired 2.5D belt-scrolling beat 'em up built on **Phaser 4.3.0**, **TypeScript**, and **Vite**, starring **Danny Sexbang**, **Ninja Brian** (Ninja Sex Party), and **Arin Hanson** (Game Grumps) in **The Birthday Heist**: somebody took the birthday girl from her own party. **4 worlds, 16 brawls and 2 races** from a Berlin club queue through Glasgow and four other video games to an armada of floating ships, against **Sven**, **Baki & Yujiro Hanma**, **the Duke**, **Leeroy Jenkins**, **Ugly Sonic**, **Sephiganon** and **J.K. Rowling**.

[Play locally](#play-locally) · [Couch co-op and controls](#controls) · [Verify a build](#verify-locally) · [Implementation progress](docs/IMPROVEMENT_PLAN.md#implementation-progress)

## Live Public Links (GitHub Pages)

- **Play Game:** https://s-soltys.github.io/streets-of-grump/
- **Dev Content Studio:** https://s-soltys.github.io/streets-of-grump/studio/
- **Music Lab (old vs new soundtrack, seam check):** https://s-soltys.github.io/streets-of-grump/music-lab/
- **Direct Test Shortcuts:** [Crow ceremony](https://s-soltys.github.io/streets-of-grump/?scene=CorvidRitualScene) · [Baki and Yujiro at Kottbusser Tor](https://s-soltys.github.io/streets-of-grump/?stage=w1-4&boss=1&corvid=1) · [Final boss](https://s-soltys.github.io/streets-of-grump/?stage=w4-2&boss=1&corvid=1) · [The Epilogue](https://s-soltys.github.io/streets-of-grump/?stage=w4-2&boss=2&corvid=1)

> Published from `main` to the `gh-pages` branch root by `.github/workflows/deploy-pages.yml`. Every open pull request also gets its own preview at `https://s-soltys.github.io/streets-of-grump/pr-preview/pr-<N>/` (link posted as a PR comment); it is deleted automatically when the PR is merged or closed. Manual production deploy: `gh workflow run deploy-pages.yml --ref main` (or `bash tools/publish_pages.sh`).

<details>
<summary>Archived v1.2 release notes (Modern-Retro Overhaul + Wave 3 Polish)</summary>

- **Modern-Retro `480×360` Presentation, 16-Frame Bosses & 9 Animated Portraits:**
  - Crisp `480×360` internal 4:3 arcade canvas (`1.5×` over classic `320×240`, integer scales `2×` to `960×720` / `3×` to `1440×1080` and cleanly downscales via `Scale.FIT` on Raspberry Pi Zero 2 W / GamePi `320×240`).
  - **32-Frame Hero Sheets (`120×120`, `8×4`):** True 8-frame opposite-leg walk cycles locked to velocity (zero foot-skating!), 4-frame breathing idles, multi-frame combos & weapon swings.
  - **Extended 16-Frame `4×4` Boss Sheets (`BOSS_EXTENDED_FRAMES`):** All 5 main bosses (**Lord Conehead**, **Sven Gatekeeper**, **Baki Hanma**, **Yujiro Hanma**, **J.K. Rowling**) feature velocity-coupled 6-frame opposite-stride walks (`8..13`), bespoke Guard stances (`f14`), and dramatic Battle Roars (`f15` on boss intros, Poise Counter bursts, J.K. Phase 2, and Yujiro `OGRE UNLEASHED!`).
  - **All 9 Animated Portraits (`288×96`, `3×1`):** All 3 Heroes, all 5 Bosses, and the **Elder Corvid** animate expressively (`neutral`, `talk/blink`, `shout/roar/fury`) across Cutscenes, Boss Warning Strips, Boss HUD bars, Corvid Ritual, and `/studio/`.
  - **Unified Size-Class Profiles (`src/data/entitySizes.ts`):** `standard` (`120×120`), `heavy` (`144×144`), `large_boss` (`160×160`), and future `colossus` (`208×208`) bosses with auto-scaled shadows, hurtboxes, knockback resistance, and super armor.
- **5-Layer Depth Parallax Stages & Living Atmosphere (`StageParallaxRenderer`):**
  - Every stage renders 5 depth-ordered bands (`L0 Sky 0.12×`, `L1 Far Landmark 0.32×`, `L1.5 Dynamic Set-Pieces` like the passing yellow BVG U8 train, `L2 Midground 0.62×` with sky cutouts, `L3 Seamless AI Roads 1.00×`, and `L4 Foreground 1.22×` that auto-dims smoothly during locked brawls) plus wet-street neon reflections, searchlights, crowd flashbulbs, rain, embers, and fireflies.
  - Wide `600–680px` combat arenas keep parallax gliding during fights, with cinematic boss intro pans & slanted arcade warning banners.
- **Weapon Combat 2.0, Wall-Edge Rebounds & Arcade Depth:**
  - Full **3-hit weapon combos**, weapon blitzes, aerial weapon strikes, smooth interpolated fist-socket curves, tapered crescent slash trails, **deliberate Weapon Throw** (`V`/`I`/`T`, `RB`, or 60ms `Attack+Jump` chord — bounces back if uses remain, or shatters with `+50%` crit on final use!), HUD durability badges, and fair max-1-use-per-swing durability (`0` on breakable props).
  - ***Streets of Rage 4*-Style Wall-Edge Knockback Rebounds:** High-velocity airborne knockdowns and throws slam off active arena boundaries with seismic `wall_bounce` SFX, dust/shock-ring FX, and camera punch.
  - **Arcade Combo Rank meter**, boss Super Armor pip bar & anti-stunlock Poise Counters, tag-swap gray-health bench recovery, and smooth input-locked scene transitions.
- **Berlin Baki & Corvid Awakening Arc (`W2-1` -> `W2-2` -> `CorvidRitualScene` -> `W2-3`):**
  - Fight **Sven Gatekeeper** in Kreuzberg, survive **Baki Hanma**'s rigged U8 ambush, rally with benched teammates in the **Corvid Sanctuary Ritual** to unlock permanent **`corvid_awakening`** (`+15% DMG`, `+12% SPD`, `-25% SP Cost`, `1100ms` Swap CD, violet-gold Corvid Spirit Aura, piercing **Corvid Surge** raven finishers), and face the **Baki + Yujiro Hanma** dual boss showdown (Yujiro drops in when Baki hits `40% HP`!).
- **Dual-Mode Hybrid Web Audio Engine (17 Multi-Section Tracks + 45 Arcade SFX + Dynamic Combat Intensity):**
  - Zero external audio files — toggle live with zero clicks between **Modern-Retro Hybrid Stereo Synth/Rock** (reverb, ping-pong delay, sidechain pump, brass/supersaw/choir/guitar voices) and authentic **Classic 16-Bit Sega Genesis YM2612 FM**, plus 650Hz arcade pause-menu muffling, `arcade_countdown` timer ticks, `wall_bounce` impacts, and **Dynamic 3-Tier Combat Music Intensity** (`0` Normal -> `1` Hype at `10+` combo or active Boss -> `2` Boss Fury at `18+` combo, J.K. Phase 2, or `OGRE UNLEASHED!`).
- **Persistent Arcade High Scores, Stage Ranks (`S/A/B/C`) & Plug-and-Play Gamepad Toast:**
  - Cartridge memory (`ProgressStore`) saves top-5 High Scores and per-stage `S/A/B/C` best grades across `TitleScene`, `WorldMapScene`, `StageClearScene` (`NEW BEST!`), `EndingScene`, Game Over (`Continue = 0`), and `/studio/` (with graceful in-memory fallback when `localStorage` is unavailable).
  - Event-driven `GamepadToast` shows crisp non-blocking connect/disconnect arcade banners at `STAGE_DEPTHS.OVERLAY` and switches button prompt glyphs automatically between keyboard and gamepad.
- **Runtime Feature Flag System (`FeatureFlags.ts`):**
  - 13 live-toggleable flags across `TitleScene -> OPTIONS & FLAGS`, in-game `PauseScene -> FEATURE FLAGS`, `/studio/` Tab 5, and non-destructive URL query overrides (`?ff=modernAudioMix:0,dynamicHitZoom:1`, `?ff=+damageNumbers,-foregroundParallax`, `?ff=piPerformanceMode:1`, or `?ff=reset`).
- **Dev Content Studio (`/studio/`) & 1-Click Live Combat Sandbox:**
  - Browse all **28 animated sprite/world sheets** (auto-detecting 16-frame `4×4` bosses with `walk 6f` / `guard` / `roar`, Play/Pause, `PREV -1` / `STEP +1`, speed, zoom, Flip-X, Corvid Aura, sockets/hurtboxes, live **Held Weapon Preview**, 1:1 Size-Class Scale Strip, and **`TEST LIVE ->`** 1-click sandbox launch via `?stage=...&hero=...&weapon=...`), **Live 480×360 5-Layer Parallax Stage Composite Previewer** + **All 9 Live Animated Portrait Strips** with mood chips + full 85-asset Art gallery, **Music & SFX Jukebox** (live Modern/Classic A/B, **Combat Intensity 0/1/2** audition, Pause Muffle preview, 45 SFX, 32-bar spectrum), **Story Arc Timeline + Markdown Notebook**, and **Feature Flags + Arcade Records Panel**.
  - Strippable via `npm run build:prod` (`VITE_DISABLE_STUDIO=true`).

</details>

## Documentation & Templates

- [Game audit](docs/GAME_AUDIT.md) and [implementation plan](docs/IMPROVEMENT_PLAN.md) with co-op progress, evidence and remaining playtests.
- [`docs/TEMPLATES.md`](docs/TEMPLATES.md) — Drop-in recipes for Heroes `#4–#6`, Giant `colossus` Bosses, Weapons, 5-Layer Parallax Stages, and Feature Flags.
- [`story/STORY_ARC.md`](story/STORY_ARC.md): the story stop by stop, its rules, and how to make more art. [`story/CHARACTER_BIBLES.md`](story/CHARACTER_BIBLES.md): visual briefs, palettes and size classes.
- [`docs/PROPOSED_REFACTORS.md`](docs/PROPOSED_REFACTORS.md) — Scoped future architectural proposals.

## Play Locally

Use Node.js 22 and npm. From an existing checkout, start with `npm ci`.

```bash
git clone https://github.com/s-soltys/streets-of-grump.git
cd streets-of-grump
npm ci
npm run dev
```

- Game: `/`
- Dev Studio: `/studio/`

### Build Modes

```bash
npm run typecheck         # Strict TypeScript check
npm run build             # Multi-page build (game + /studio/)
npm run build:prod        # Production build WITHOUT /studio/
```

### Verify locally

For the full check, use Python 3.12 with NumPy and Pillow, FFmpeg on your PATH and Playwright's Chromium headless shell. Run these setup commands after `npm ci`. On Linux, add `--with-deps` to the Playwright install command if browser libraries are missing.

```bash
python3 -m venv "$HOME/.venvs/streets-of-grump"
source "$HOME/.venvs/streets-of-grump/bin/activate"
python3 -m pip install numpy pillow
npx playwright install chromium --only-shell
npm run verify
```

`npm run verify` checks types, runs unit tests, checks assets and audio, builds the web game and Studio, then runs the Chromium tests. It never publishes. A local `.githooks/pre-push` hook runs `npm run verify` automatically before `git push` (wired by `npm install` or `npm run hooks:install`). For a shorter loop, `npm test` runs the unit tests. Run `npm run test:game` after `npm run build`. It includes two scripted Normal co-op campaigns.

## Controls

Choose **2P Co-op** and join on character select. Press a button on each pad in player order. Each takes the first free slot. For a mixed setup, press a movement key on the keyboard side you want first. P1 uses WASD and P2 uses the arrows. The labels show who owns each slot.

Confirm a hero with Attack or Start. The first player to lock a hero gets that starting pick. Use Jump to undo before both players are ready, or Back on the pad or Esc to exit. If a pad disconnects, the game waits for Start on a free pad or the missing player's keyboard key (`F` for P1, `J` for P2). Release controls to resume.

| Action | Solo keyboard | P1 shared | P2 shared | Gamepad |
|---|---|---|---|---|
| Move | WASD or arrows | WASD | Arrows | D-pad or left stick |
| Attack / pickup / fire | Z, J, F | F, Z | J, Num1, / | X or B |
| Jump | X, K, G | G, X | K, Num2, . | A |
| Special | C, L, H | H, C | L, Num3, comma | Y |
| Throw | V, I, T | T, V | I, Num4, M | RB |
| Swap | Q, U, R, Tab | Q, R, Tab | U, Num0, Shift | LB or RB when unarmed |
| Roll | Shift, B | B | N, Num6 | RT |
| Assist when enabled | E | E | O, Num5 | LT |
| Start / pause | Enter, Space | Enter | Backspace | Start |

Esc also pauses for either player. A downed co-op player presses Attack to rejoin when a continue is available. Specials use the star meter by default and cost HP in classic mode. Attack and Jump together also throw a weapon. Use Num Lock for the optional number pad bindings. Open **MOVES** for help without advancing the action.

### Feedback

Add `?dev=true` to the address to get the **FEEDBACK** button and the **STUDIO** link. Players do not see them.

The **FEEDBACK** button (bottom right, or the `` ` `` key, also in full screen) pauses the game and opens a small note panel. Every note records where you are: stage, wave, health, enemies, music, settings and recent errors. **ADD SCREENSHOT** attaches the frozen frame, and clicking the picture marks a spot. Notes survive a reload. **NOTES > EXPORT JSON** downloads all of them as one file with the pictures inside, about 60-80 KB per picture. The code is in `src/feedback/`. Scenes report their own state through `describeForFeedback()`.

## Raspberry Pi Zero 2 W / GamePi Setup

See [`pi-console/PI_ZERO_2W_SETUP.md`](pi-console/PI_ZERO_2W_SETUP.md) and [`pi-console/StreetsOfGrump.sh`](pi-console/StreetsOfGrump.sh) (supports `?ff=piPerformanceMode:1` for ultra-smooth 60 FPS rendering within 512 MB RAM!).
