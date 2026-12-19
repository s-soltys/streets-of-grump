# Streets of Grump: Rage of the Realms (v1.1)

A full 16-bit *Streets of Rage 1 & 2*-style 2.5D belt-scrolling beat 'em up built on **Phaser 4.3.0**, **TypeScript**, and **Vite**, starring **Danny Sexbang**, **Ninja Brian** (Ninja Sex Party), and **Arin Hanson** (Game Grumps) across **3 Worlds and 9 playable stages** against **Lord Conehead**, **Baki & Yujiro Hanma**, and satirical final villain **Empress J.K. Scowling**.

## Live Public Links (GitHub Pages)

- **Play Game:** https://s-soltys.github.io/streets-of-grump-play/
- **Dev Content Studio:** https://s-soltys.github.io/streets-of-grump-play/studio/
- **Direct Test Shortcuts:** [Corvid Sanctuary Ritual](https://s-soltys.github.io/streets-of-grump-play/?scene=CorvidRitualScene) · [W2-3 Baki + Yujiro Fight Dome](https://s-soltys.github.io/streets-of-grump-play/?stage=w2-3&boss=1&corvid=1) · [Hanma Exit Cutscene](https://s-soltys.github.io/streets-of-grump-play/?cutscene=berlin_hanma_exit)

> Source code stays private in `s-soltys/streets-of-grump`. Publish updates anytime with `bash tools/publish_pages.sh` (or enable `.github/workflows/deploy-pages.yml` if this repo is ever made public).

## What's New in v1.1

- **Berlin Baki & Corvid Awakening Arc:**
  - `W2-1 Kotti & Spati Night`: Mini-boss **Sven Gatekeeper** guards the U8 entrance (*"Heute leider nicht."*).
  - `W2-2 U8 Express Tunnel`: Scripted rigged ambush against **Baki Hanma** (rendered with authentic *Baki the Grappler* ink-crosshatched manga pixel art; no life lost!).
  - **Corvid Sanctuary Ritual (`CorvidRitualScene`)**: Uncontrolled/benched teammate(s) dynamically rescue the fallen hero(es), gather in a moonlit Berlin courtyard filled with ravens & crows, hold a spiritual-yet-cheesy council with **Elder Corvid**, and perform an animated team ritual that permanently unlocks the **`corvid_awakening`** gameplay phase (`+25% DMG`, `+12% SPD`, `-25% SP Cost`, `1100ms` Swap CD, violet-gold Corvid Spirit Aura around every hero, and piercing spectral raven **Corvid Surge** finishers & specials!).
  - `W2-3 Underground Fight Dome`: Empowered rematch against **Baki Hanma** inside a brutalist fight dome — when Baki drops to 38% HP, **Yujiro Hanma ("The Ogre")** crashes down from above for a dual boss showdown, ending in a cheesy Baki-style *"We were just training / pretending!"* exit cutscene with deadpan narrator commentary!
- **Story Bible & Character Design Consistency System:**
  - [`story/CHARACTER_BIBLES.md`](story/CHARACTER_BIBLES.md) — locked visual briefs, palette hex codes, target sprite heights, and prompt anchors for every hero, boss, NPC, enemy, and biker.
  - [`story/STORY_ARC.md`](story/STORY_ARC.md) — living narrative & gameplay-phase design tracker with structured expansion slots for future characters `#4–#6`.
  - [`src/data/storyArc.ts`](src/data/storyArc.ts) — typed story nodes, phase modifiers, and character briefs shared between gameplay and the Dev Studio.
- **Dev Content Studio (`/studio/`):**
  - Open `./studio/` from the top arcade bar to browse all **21 animated characters/sprites** (with play/pause/step, speed, zoom, Corvid Aura, fist-socket, and grid overlays + appearance briefs), **all generated screens & art** (with native lightbox), **FM Music & SFX Jukebox** (17 tracks + 27 SFX + live spectrum visualizer), and the **Story Arc & Phases Timeline** (with 1-click `TEST IN GAME` deep links and a local Markdown idea notebook).
  - Strippable in production builds via `npm run build:prod` (`VITE_DISABLE_STUDIO=true`) and automatically omitted from single-file standalone exports.
- **17-Track YM2612-Style Web Audio FM Soundtrack + 27 Arcade SFX:** Includes *Parliament of Ravens*, *Underground Fight Dome*, and *The Ogre Descends*.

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

Outputs a self-contained single-file HTML bundle at `dist-standalone/streets-of-grump.html`.

## Controls

| Action | 1P Keyboard | 2P Co-Op (P1 / P2) | Gamepad / GamePi |
|---|---|---|---|
| Move | `WASD` or Arrows | `WASD` / Arrows | D-Pad / Left Stick |
| Attack / Pickup | `Z` / `J` / `F` | `F` / `Num1` or `/` | `X` / `B` |
| Jump | `X` / `K` / `G` | `G` / `Num2` or `.` | `A` |
| Special (costs HP) | `C` / `L` / `H` | `H` / `Num3` or `,` | `Y` |
| **Swap Hero** | `Q` / `U` / `R` / `Tab` | `R` / `Num0` or `Shift` | `LB` / `RB` |
| Start / Pause | `Enter` / `Space` / `Esc` | `Enter` / `Esc` | `Start` |

## Raspberry Pi Zero 2 W / GamePi Setup

See [`pi-console/PI_ZERO_2W_SETUP.md`](pi-console/PI_ZERO_2W_SETUP.md) and [`pi-console/StreetsOfGrump.sh`](pi-console/StreetsOfGrump.sh).
