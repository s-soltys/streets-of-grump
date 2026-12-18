# Streets of Grump: Rage of the Realms (v1.0)

A full 16-bit *Streets of Rage 1 & 2*-style 2.5D belt-scrolling beat 'em up built on **Phaser 4.3.0**, **TypeScript**, and **Vite**, starring **Danny Sexbang**, **Ninja Brian** (Ninja Sex Party), and **Arin Hanson** (Game Grumps) across **3 Worlds and 9 playable stages** against satirical villain **Empress J.K. Scowling**.

## What's in v1.0

- **High-detail 16-bit arcade sprites** extracted from custom Sega Mega Drive-style sheets: 16 poses per hero (`80×80`), 8 poses per enemy (`80×80`) & boss (`96×96`), and 4 poses per mounted biker/steed (`96×80`).
- **Fixed fist-grip weapons**: Dedicated `held-weapons.png` anchored directly to auto-measured hero fist sockets (`src/data/weaponSockets.ts`) — zero floating weapons, with swing follow-through arcs, slash colors, and knockdown scatter drops.
- **Mounted Biker / Scooter / War-Boar Rushes**: Incoming lane warnings (`!>` / `<!`), engine rev SFX, knock-off dismounts into on-foot enemies, and empty skidding vehicles/boars!
- **3 Worlds × 9 Stages**:
  - **World 1 — Glasgow** (deep insider lore): `W1-1 Sauchiehall & Barras` (Four Corners punks, Govan Dockers, E-Bike Delivery Riders, Mid-Boss **Auld Jock**), `W1-2 Clockwork Subcrawl` (orange SPT runners, West End Art-Goths, cheeky food-stealing **Seagull**), `W1-3 Clyde Dockyard` (**Lord Conehead McGrump**).
  - **World 2 — Berlin**: `W2-1 Kotti & Späti Night` (Späti regulars, U8 Vespa riders, Döner heals, Club-Mate weapons), `W2-2 U8 Express Tunnel` (high-speed tunnel lights, Strobe Ravers, Explosive Hazard Drums), `W2-3 Concrete Club` (**Sven the Gatekeeper** — *"Heute leider nicht."*).
  - **World 3 — Fantasy Realm**: `W3-1 Emerald Ruins` (Zelda homage: clay pots, Hero's Sword, blocking Rupee Darknuts, War-Boar Chargers), `W3-2 Crystal Airship` (Final Fantasy homage: Retcon Black Mages, Buster Blade), `W3-3 Retcon Spire Throne` (2-phase final boss **Empress J.K. Scowling** + Retcon Meteors + Birthday Victory Ending!).
- **Catchy 14-track YM2612-style Web Audio FM Soundtrack** (16th-note lookahead sequencer, slap bass, detuned leads, 90s house triad chord stabs, harp arps, 7-piece drum kit + **25 retro SFX**).
- **Gameplay Variety**: Combo counter (`RADICAL!` / `UNSTOPPABLE!`), forearm/shield blocking (`BLOCK!` clang), explosive red hazard drums, grapple/bowling throws, on-the-fly **Character Swap** with bench HP regen, and 3-World Stage Select.

## Play Locally

```bash
git clone https://github.com/s-soltys/streets-of-grump.git
cd streets-of-grump
npm install
npm run dev
```

Open the URL printed by Vite in your browser and click inside the cabinet screen to focus keyboard controls.

### Build & Single-File Standalone Export

```bash
npm run typecheck
npm run build
python3 tools/build_standalone.py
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

- **3-hit combo:** Tap Attack near enemies. **Blitz:** Double-tap Forward + Attack.
- **Grapple & Bowling Throw:** Walk into a standing grunt → Attack (up to 2 knees), then Direction + Attack to throw.
- **Guard Break:** Break Docker/Darknut/Sven guards using Jump-Kick, Blitz, Finisher, Special, or Weapons.
- **Stage Select:** On the Title screen choose `STAGE SELECT`, then press **Left/Right** to switch between **Glasgow**, **Berlin**, and **Fantasy Realm**!
- **Header toggles:** `CRT` scanlines/curvature, `9-BIT` Sega Genesis VDP palette quantization (`Phaser.Filters.Quantize`), `SFX` mute, `FULL`, and `MOVES`.

## Raspberry Pi Zero 2 W / GamePi Setup

See [`pi-console/PI_ZERO_2W_SETUP.md`](pi-console/PI_ZERO_2W_SETUP.md) and [`pi-console/StreetsOfGrump.sh`](pi-console/StreetsOfGrump.sh).
