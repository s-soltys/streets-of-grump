# Streets of Grump — AI Agent Harness & Repo Rules

## Default Session Completion Policy (Commit & Push)

**At the end of a coding session / completed task, generally commit and push your verified changes to `origin/main` by default** — unless the user explicitly asks to keep edits local or open a pull request instead.

1. Run `npm run verify` locally (must pass completely).
2. Stage and commit changes with clean, descriptive commit message(s).
3. Push to `origin/main` (`.githooks/pre-push` will automatically gate the push with `npm run verify`).

## Mandatory Pre-Push Verification

**ALWAYS run `npm run verify` locally before pushing to `main` or opening/updating a pull request.**

This command replicates the exact CI gate defined in `.github/workflows/deploy-pages.yml` (jobs `checks` and `game`):

```bash
npm run verify
```

Which runs, in order:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm test` (`node --test tests/*.test.mjs`)
3. `npm run qa:assets -- --strict` (`python3 tools/qa_asset_harness.py --strict`)
4. `npm run qa:audio` (`python3 tools/qa_audio_audit.py --all`)
5. `npm run build` (`vite build`)
6. `npm run test:game` (`node --test tests/game/*.test.mjs`)

CI runs steps 1-4 (`npm run verify:checks`) and 5-6 (`npm run verify:game`) at the same time. Change the steps in `package.json`, not in the workflow. The files in `tests/game/` run in parallel, so put a long new test into the file that finishes first. Python packages for CI are pinned in `tools/requirements-ci.txt`.

### Strict Rules
- **Do not push failing code** or bypass checks with `--no-verify` or `SKIP_VERIFY=1` unless the user explicitly instructs you to.
- When refactoring or deleting features/flags (e.g., `?vf=`), update affected unit and Playwright tests in `tests/` as part of the same change so `npm run verify` stays green.
- A local git hook at `.githooks/pre-push` enforces `npm run verify` automatically before `git push` (installed via `npm install` / `npm run hooks:install`).
- GitHub repository ruleset **Protect main (CI verify)** requires the `build` status check (GitHub Actions) on `main`, which passes only when `checks` and `game` pass, and blocks branch deletion and force-pushes.

## Key Repository Invariants

- **Gate 4A BMFont ASCII Safety:** All code, strings, and comments under `src/{scenes,entities,systems,data,config}/` (including `src/systems/VisualFlags.ts`) must contain only printable ASCII (`32..126`).
- **Studio Isolation:** Never import from `src/studio/` in game runtime modules.
- **Open decisions:** A change that needs the owner's taste goes into `src/studio/decisions.ts` as a card (how it is now, options, one recommendation). Dev Studio shows it under DECISIONS (`/studio/?tab=decisions`). Delete the card once the answer is built. The site is public, so nothing private goes there.
- **Story:** follow the rules in `story/STORY_ARC.md` when touching dialogue, bosses or art.
- **Visual Pitch Workflow:** Follow `docs/VISUAL_PITCH_WORKFLOW.md` when resolving Batch 01+ decisions or adding new feature-flagged visual pitches in Dev Studio.
- **Prerequisites for full `npm run verify`:** Node.js 22, Python 3.12 with `numpy` and `pillow`, `ffmpeg` on `PATH`, and Playwright Chromium headless shell (`npx playwright install chromium --only-shell`).

## Music Pipeline & PR Previews

- **Music:** follow `docs/MUSIC_PIPELINE.md`. `assets-src/music/briefs.json` is the source of truth; ship cues via `tools/music/ingest_music.py` (never hand-edit `src/audio/trackManifest.ts`). Each cue must be unmistakably inspired by its named act(s) (Pet Shop Boys, NSP, TWRP, ...), instrumental only, and clearly different from every other cue in genre/tempo/palette. Audition at `/music-lab/`.
- **API keys:** only via the `GEMINI_API_KEY` env var of the single command that needs it; never write keys to the repo, logs, or chat.
- **PR previews:** GitHub Pages serves the `gh-pages` branch. `main` deploys to its root; each same-repo PR deploys to `/pr-preview/pr-<N>/` and is removed when the PR closes. Do not switch Pages back to "GitHub Actions" source or the previews break.

## Visual Direction & User Steering Preferences

Use these preferences from the user's Batch 01 resolution when designing future pitches or polish passes:

- **Avoid UI bloat & information overload:** Do not clutter the playfield with extra floor grids, telegraph lanes, extra HUD frames, sweat icons, or busy text popups over gameplay.
- **Subtle, UI-aligned combat juice:** Keep squash-and-stretch very subtle and align impact/KO effects with the crisp pixel-snapped retro UI palette (`#05060e`, `#ffcf44`, `#48e0f0`, `#e63946`).
- **Clean modern-retro bloom:** Favor scanline-free flat crisp pixels with rich luminous bloom rather than dark CRT scanlines or barrel curvature.
- **Focus areas for future batches:** Prioritize animation craft (living idles, knockdown arcs, weapon stances, boss aura), background presentation & stage length/pacing, and bold almost-new gameplay/visual features (e.g. floor reflections, debris/ripples, finisher spotlight, tag choreography).
