# Streets of Grump: Rage of the Realms

A 16-bit *Streets of Rage 2*-style 2.5D belt-scrolling beat 'em up built on **Phaser 4.3.0**, **TypeScript**, and **Vite**, starring **Danny Sexbang**, **Ninja Brian** (Ninja Sex Party), and **Arin Hanson** (Game Grumps) against satirical villain **J.K. Scowling**.

Currently implemented: **World 1 — Glasgow** vertical slice (3 playable stages, mid-boss **Big Rab**, final boss **Lord Conehead McGrump**, hybrid quantized 16-bit art, custom 8×8 arcade bitmap font, and YM2612-style Web Audio FM synthesizer).

## Play Locally

```bash
npm install
npm run dev
```

Open the URL printed by Vite in your browser.

### Build & Single-File Standalone HTML

```bash
npm run typecheck
npm run build
python3 tools/build_standalone.py
```

`tools/build_standalone.py` outputs a self-contained single-file bundle at `dist-standalone/streets-of-grump.html` (all sprites, portraits, backdrops, and font assets embedded inline — zero server required).

## Controls

Click inside the game screen first to focus keyboard input.

| Action | 1P Keyboard | 2P Co-Op (P1 / P2) | Gamepad / GamePi |
|---|---|---|---|
| Move | `WASD` or Arrows | `WASD` / Arrows | D-Pad / Left Stick |
| Attack / Pickup | `Z` / `J` / `F` | `F` / `Num1` or `/` | `X` / `B` |
| Jump | `X` / `K` / `G` | `G` / `Num2` or `.` | `A` |
| Special (costs HP) | `C` / `L` / `H` | `H` / `Num3` or `,` | `Y` |
| **Swap Hero** | `Q` / `U` / `R` / `Tab` | `R` / `Num0` or `Shift` | `LB` / `RB` |
| Start / Pause | `Enter` / `Space` / `Esc` | `Enter` / `Esc` | `Start` |

- **3-hit combo:** Tap Attack near enemies.
- **Blitz move:** Double-tap Forward + Attack.
- **Grapple & Bowling Throw:** Walk into a standing grunt → Attack (up to 2 knees), then Direction + Attack to throw.
- **Specials:** Neutral Special (360° invincible burst) or Forward + Special (projectile blast; cannot drain below 1 HP).
- **Cabinet header toggles:** `CRT` scanlines/curvature, `9-BIT` Sega Genesis VDP palette quantization (`Phaser.Filters.Quantize`), `SFX` mute, `FULL` screen, and `MOVES` dialog.

## Stages (World 1: Glasgow)

1. **W1-1 Buchanan Street** — Rainy neon pub alley, breakable phone booths/crates, Mid-Boss **Big Rab the Bouncer**.
2. **W1-2 Clockwork Subway & Duke's Plaza** — Orange tile subway opening to the cone-statue plaza; introduces Tweet Goblins & Retcon Witches.
3. **W1-3 Clyde Dockyard** — Purple rift docks & **Lord Conehead McGrump** (3-phase boss).

## Raspberry Pi Zero 2 W / GamePi Setup

See [`pi-console/PI_ZERO_2W_SETUP.md`](pi-console/PI_ZERO_2W_SETUP.md) and [`pi-console/StreetsOfGrump.sh`](pi-console/StreetsOfGrump.sh) for deploying `dist/` to RetroPie / EmulationStation Ports (prefers low-RAM `cog`/WPE WebKit with Chromium kiosk fallback).

## Extending the Game

- **Add Characters #4–#6:** Populate `slot4`, `slot5`, `slot6` in [`src/data/characters.ts`](src/data/characters.ts) and add matching `512×448` (8×7, 64×64 cells, 56 frames) sheets following [`src/data/spriteFrames.ts`](src/data/spriteFrames.ts).
- **Add World 2 (Berlin) & World 3 (Fantasy Realm):** Populate the `stages` arrays in [`src/data/worlds.ts`](src/data/worlds.ts) and flip `playable: true`.
- **Regenerate Art & Sprites:**
  - `python3 tools/process_art.py` (quantizes backdrops & portraits into `public/assets/art/`)
  - `python3 tools/generate_sprites.py` (forges hero/enemy/boss sprites, road tiles, FX, and `arcade-font.{png,xml}`)
