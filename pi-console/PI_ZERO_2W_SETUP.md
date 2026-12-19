# Running *Streets of Grump* (v1.2) on a Raspberry Pi Zero 2 W / GamePi Handheld

This project builds to a pure static HTML5 + WebGL/Canvas bundle (`dist/`) at **`480×360` (4:3)** internal resolution that downscales cleanly via `Phaser.Scale.FIT` onto **`320×240` (4:3)** **Waveshare GamePi**, **Retroflag GPi Case**, and **3.5" SPI TFT** screens — while keeping total preloaded GPU VRAM at **~41.7 MB** (well inside the Pi Zero 2 W's 512 MB unified RAM!).

## 1. Build the Game
On your computer:
```bash
npm install
npm run build:prod
```
*(Uses `VITE_DISABLE_STUDIO=true` to omit `/studio/` and keep the Pi footprint lean.)*

Copy the generated `dist/` folder and `pi-console/StreetsOfGrump.sh` onto your Pi:
```bash
mkdir -p /home/pi/RetroPie/roms/ports/streets-of-grump
cp -r dist /home/pi/RetroPie/roms/ports/streets-of-grump/
cp pi-console/StreetsOfGrump.sh /home/pi/RetroPie/roms/ports/StreetsOfGrump.sh
chmod +x /home/pi/RetroPie/roms/ports/StreetsOfGrump.sh
```
*(Update `GAME_DIR` in the script to `/home/pi/RetroPie/roms/ports/streets-of-grump/dist` if you place the script one level up.)*

## 2. Recommended Browser Runtime (512 MB RAM) & `piPerformanceMode`
On a **Raspberry Pi Zero 2 W**, **WPE WebKit (`cog`)** uses far less memory (~70 MB) than Chromium and keeps frame times crisp:
```bash
sudo apt-get update && sudo apt-get install -y cog python3
```
If `cog` is unavailable on your OS image, the launcher falls back automatically to `chromium-browser --kiosk --use-gl=egl`.

### Built-in Pi Performance Mode (`?ff=piPerformanceMode:1`)
`pi-console/StreetsOfGrump.sh` defaults to launching with **`?ff=piPerformanceMode:1`** (configurable via `PI_PERF_FLAGS` env var), which automatically:
- Strips ALL WebGL camera filter FBO passes (`Barrel`, `Quantize`, `ColorMatrix`, `Wipe`) for zero shader/fill-rate overhead.
- Halves ambient weather particles and disables secondary afterimages, weapon echoes, and dynamic hit zoom.
- Switches the Web Audio synthesizer into low-CPU mode (trimming unison voices, metallic hat partials, and reverb send load).
- You can also toggle **PI PERF MODE** live anytime inside `Title -> OPTIONS & FLAGS -> FEATURE FLAGS` or the in-game `Pause -> FEATURE FLAGS` menu.

## 3. Gamepad / GPIO Button Mapping (Automatic)
The game reads standard HTML5 Gamepad API buttons out of the box (including 4-button handhelds with no shoulders via the universal `Attack + Jump` chord!):

| GamePi / SNES Button | Action |
|---|---|
| D-Pad / Analog Stick | Move (8-way belt scrolling) |
| **X** (button 2) or **B** (button 1) | Attack / Pickup / 3-Hit & Weapon Combos / Grapple |
| **A** (button 0) | Jump / Jump Kick / Aerial Weapon Strike |
| **Y** (button 3) | Special (`360°` Def + hitstun escape / Fwd + Spec Blast) |
| **LB** (button 4) | On-the-Fly Character Swap (tag-in burst + bench gray-health heal) |
| **RB** (button 5) or **`Attack+Jump` chord** | Deliberate Weapon Throw (falls back to Swap when unarmed) |
| **Start** (button 9) | Start / Pause / Confirm |

## 4. Expanding With Future Characters, Bosses & Worlds
All 3 Worlds (Glasgow, Berlin Baki/Corvid Arc, Fantasy Realm) are playable out of the box! To drop in future **Heroes `#4–#6`**, **Giant `colossus` (`208×208`) Bosses**, **Weapons**, or **Worlds 4+**, follow the complete data-driven recipes in [`docs/TEMPLATES.md`](../docs/TEMPLATES.md) and [`story/CHARACTER_BIBLES.md`](../story/CHARACTER_BIBLES.md).
