# Streets of Grump: The Birthday Heist (v3.0 Birthday Edition)

![Danny, Brian, Arin and Jimothy on a rainy Berlin street at night](public/link-card.png)

**[Play it in the browser](https://s-soltys.github.io/streets-of-grump/)** with a keyboard or a controller, alone or with a friend on the same screen.

Somebody took the birthday girl from her own party. **Danny Sexbang**, **Ninja Brian**, **Arin Hanson** and **Jimothy**, a raccoon, go and get her back: **4 worlds, 16 brawls and 2 races**, from a Berlin club queue through Glasgow and four other video games to an armada of floating ships. On the way: **Sven**, **Baki and Yujiro Hanma**, **the Duke**, the **Kraken**, **Leeroy Jenkins**, the **Necromancer**, an **owl** that explains everything, the **Samurai Abstinence Patrol**, **Ugly Sonic**, the **Laser Dinosaur** and **J.K. Rowling**, who also wrote an Epilogue.

It is a `480x360` beat 'em up in the style of the 16-bit *Streets of Rage* games, built with **Phaser 4.3**, **TypeScript** and **Vite**.

[Play locally](#play-locally) · [Couch co-op and controls](#controls) · [Verify a build](#verify-locally) · [Credits](#credits)

## Live Public Links (GitHub Pages)

- **Play Game:** https://s-soltys.github.io/streets-of-grump/
- **Dev Content Studio:** https://s-soltys.github.io/streets-of-grump/studio/
- **Music Lab (old vs new soundtrack, seam check):** https://s-soltys.github.io/streets-of-grump/music-lab/
- **Direct Test Shortcuts:** [Crow ceremony](https://s-soltys.github.io/streets-of-grump/?scene=CorvidRitualScene) · [Baki and Yujiro at Kottbusser Tor](https://s-soltys.github.io/streets-of-grump/?stage=w1-4&boss=1&corvid=1) · [Final boss](https://s-soltys.github.io/streets-of-grump/?stage=w4-2&boss=1&corvid=1) · [The Epilogue](https://s-soltys.github.io/streets-of-grump/?stage=w4-2&boss=2&corvid=1)

> Published from `main` to the `gh-pages` branch root by `.github/workflows/deploy-pages.yml`. Every open pull request from a branch of this repository also gets its own preview at `https://s-soltys.github.io/streets-of-grump/pr-preview/pr-<N>/` (link posted as a PR comment); it is deleted automatically when the PR is merged or closed. Manual production deploy: `gh workflow run deploy-pages.yml --ref main` (or `bash tools/publish_pages.sh`).

## Documentation & Templates

- [`AGENTS.md`](AGENTS.md): the rules for AI agents, and the shortest way into the repository for people.
- [`docs/TASTE.md`](docs/TASTE.md): what this game should look, sound and feel like, and what was tried and turned down.
- [`docs/TEMPLATES.md`](docs/TEMPLATES.md): recipes for new heroes, enemies, bosses, weapons and stages.
- [`story/STORY_ARC.md`](story/STORY_ARC.md): the story stop by stop, its rules, and how to make more art. [`story/CHARACTER_BIBLES.md`](story/CHARACTER_BIBLES.md): visual briefs and palettes.
- [`docs/QUALITY_GATES.md`](docs/QUALITY_GATES.md): what the checks protect and how to fix a failure.
- [`docs/archive/`](docs/archive/README.md): older reviews and plans, kept for history.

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

`npm run verify` checks types, runs unit tests, checks assets and audio, builds the web game and Studio, then runs the Chromium tests, which include two scripted Normal co-op campaigns. It never publishes. A state that already passed is not checked again; `npm run verify -- --force` does it anyway.

For a shorter loop:

```bash
npm run check                           # types, unit tests, text and catalogue checks: under 10 seconds
npm run shot -- w1-1 w4-2:boss          # pictures of scenes in .shots/, no window needed
npm run shot -- --compare origin/main   # every scene that looks different from the pushed state
npm run test:game                       # the Chromium tests alone, after npm run build
```

`npm install` (or `npm run hooks:install`) sets up the git hooks: a commit runs `check`, a push runs `verify`.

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

The run is saved at the start of every stage. **CONTINUE** on the title screen goes back to it.

**OPTIONS > SHAKE + FLASH** turns off screen shake and full-screen flashes. It starts off if your system asks for reduced motion.

Esc also pauses for either player. A downed co-op player presses Attack to rejoin when a continue is available. Specials use the star meter by default and cost HP in classic mode. Attack and Jump together also throw a weapon. Use Num Lock for the optional number pad bindings. Open **MOVES** for help without advancing the action.

### Feedback

Add `?dev=true` to the address to get the **FEEDBACK** button and the **STUDIO** link. Players do not see them.

The **FEEDBACK** button (bottom right, or the `` ` `` key, also in full screen) pauses the game and opens a small note panel. Every note records where you are: stage, wave, health, enemies, music, settings and recent errors. **ADD SCREENSHOT** attaches the frozen frame, and clicking the picture marks a spot. Notes survive a reload. **NOTES > EXPORT JSON** downloads all of them as one file with the pictures inside, about 60-80 KB per picture. The code is in `src/feedback/`. Scenes report their own state through `describeForFeedback()`.

## Raspberry Pi Zero 2 W / GamePi Setup

See [`pi-console/PI_ZERO_2W_SETUP.md`](pi-console/PI_ZERO_2W_SETUP.md) and [`pi-console/StreetsOfGrump.sh`](pi-console/StreetsOfGrump.sh).

## Credits

An unofficial fan parody. It is not connected to or approved by Game Grumps, Ninja Sex Party or anyone else who appears in it. All names and characters belong to their owners.

- Engine: [Phaser](https://phaser.io) (MIT licence)
- Music: made with Google Lyria, see [`docs/MUSIC_PIPELINE.md`](docs/MUSIC_PIPELINE.md) and the [Music Lab](https://s-soltys.github.io/streets-of-grump/music-lab/)
