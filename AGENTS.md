# Streets of Grump — AI Agent Harness & Repo Rules

## Default Session Completion Policy (Commit & Push)

**At the end of a coding session / completed task, generally commit and push your verified changes to `origin/main` by default** — unless the user explicitly asks to keep edits local or open a pull request instead.

1. Run `npm run verify` locally (must pass completely).
2. Stage and commit changes with clean, descriptive commit message(s).
3. Push to `origin/main` (`.githooks/pre-push` will automatically gate the push with `npm run verify`).

## Mandatory Pre-Push Verification

**ALWAYS run `npm run verify` locally before pushing to `main` or opening/updating a pull request.**

This command replicates the exact CI gate defined in `.github/workflows/deploy-pages.yml` (`build` job):

```bash
npm run verify
```

Which runs, in order:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm test` (`node --test tests/*.test.mjs`)
3. `npm run build:standalone` (`python3 tools/build_standalone.py --build`)
4. `npm run qa:assets -- --strict` (`python3 tools/qa_asset_harness.py --strict`)
5. `npm run qa:audio` (`python3 tools/qa_audio_audit.py --all`)
6. `npm run build` (`vite build`)
7. `npm run test:game` (`node --test tests/game/*.test.mjs`)

### Strict Rules
- **Do not push failing code** or bypass checks with `--no-verify` or `SKIP_VERIFY=1` unless the user explicitly instructs you to.
- When refactoring or deleting features/flags (e.g., `?ff=` or `?vf=`), update affected unit and Playwright tests in `tests/` as part of the same change so `npm run verify` stays green.
- A local git hook at `.githooks/pre-push` enforces `npm run verify` automatically before `git push` (installed via `npm install` / `npm run hooks:install`).
- GitHub repository ruleset **Protect main (CI verify)** requires the `build` status check (GitHub Actions) on `main` and blocks branch deletion and force-pushes.

## Key Repository Invariants

- **Gate 4A BMFont ASCII Safety:** All code, strings, and comments under `src/{scenes,entities,systems,data,config}/` (including `src/systems/VisualFlags.ts`) must contain only printable ASCII (`32..126`).
- **Studio / Standalone Isolation:** Never import from `src/studio/` in game runtime modules. Keep `dist-standalone/streets-of-grump.html` under `15.0 MiB` (no embedded MP3s or Studio code).
- **Visual Pitch Workflow:** Follow `docs/VISUAL_PITCH_WORKFLOW.md` when resolving Batch 01+ decisions or adding new feature-flagged visual pitches in Dev Studio.
- **Prerequisites for full `npm run verify`:** Node.js 22, Python 3.12 with `numpy` and `pillow`, `ffmpeg` on `PATH`, and Playwright Chromium headless shell (`npx playwright install chromium --only-shell`).
