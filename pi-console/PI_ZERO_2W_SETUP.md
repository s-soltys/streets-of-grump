# Running *Streets of Grump* on a Raspberry Pi Zero 2 W / GamePi Handheld

This project builds to a pure static HTML5 + WebGL/Canvas bundle (`dist/`) at classic **320×240 (4:3)** resolution — an exact 1:1 match for most **Waveshare GamePi**, **Retroflag GPi Case**, and **3.5" SPI TFT** screens.

## 1. Build the Game
On your computer:
```bash
npm install
npm run build
```
Copy the generated `dist/` folder and `pi-console/StreetsOfGrump.sh` onto your Pi:
```bash
mkdir -p /home/pi/RetroPie/roms/ports/streets-of-grump
cp -r dist /home/pi/RetroPie/roms/ports/streets-of-grump/
cp pi-console/StreetsOfGrump.sh /home/pi/RetroPie/roms/ports/StreetsOfGrump.sh
chmod +x /home/pi/RetroPie/roms/ports/StreetsOfGrump.sh
```
*(Update `GAME_DIR` in the script to `/home/pi/RetroPie/roms/ports/streets-of-grump/dist` if you place the script one level up.)*

## 2. Recommended Browser Runtime (512 MB RAM)
On a **Raspberry Pi Zero 2 W**, **WPE WebKit (`cog`)** uses far less memory than Chromium and keeps frame times crisp:
```bash
sudo apt-get update && sudo apt-get install -y cog python3
```
If `cog` is unavailable on your OS image, the launcher falls back automatically to `chromium-browser --kiosk --use-gl=egl`.

> **Tip for ultra-fast rendering on older Pi displays:** toggle **9-BIT: OFF** and **CRT: OFF** in the cabinet header (or Options menu) if WebGL filter shaders slow down on software rendering; Phaser 4 cleanly runs raw crisp pixel sprites with zero shaders.

## 3. Gamepad / GPIO Button Mapping (Automatic)
The game reads standard HTML5 Gamepad API buttons out of the box (no extra plugins needed):

| GamePi / SNES Button | Action |
|---|---|
| D-Pad / Analog Stick | Move (8-way belt scrolling) |
| **X** (button 2) or **B** (button 1) | Attack / Pickup / Combo / Throw |
| **A** (button 0) | Jump / Jump Kick |
| **Y** (button 3) | Special (360° Def / Fwd + Spec Off) |
| **LB / RB** (buttons 4 / 5) | On-the-Fly Character Swap |
| **Start** (button 9) | Start / Pause / Confirm |

## 4. Expanding With Future Characters & Worlds
Everything is cleanly data-driven so you can drop in her next favorites without rewriting engine code:
- **Characters #4, #5, #6**: Fill in `slot4`, `slot5`, `slot6` inside [`src/data/characters.ts`](../src/data/characters.ts) and add a matching `512×448` (8×7, 64×64 cells, 56 frames) sprite sheet following [`src/data/spriteFrames.ts`](../src/data/spriteFrames.ts).
- **World 2 (Berlin) & World 3 (Fantasy Realm)**: Add stage arrays to the `berlin` and `fantasy` entries in [`src/data/worlds.ts`](../src/data/worlds.ts) and flip `playable: true`.
