# GitHub Copilot Repository Instructions

Follow the full rules in [`AGENTS.md`](../AGENTS.md).

- **Default session completion:** Generally run `npm run verify`, commit verified changes with clean commit message(s), and push to `origin/main` at the end of a coding session, unless the user explicitly asks to keep edits local or use a pull request.
- **Mandatory pre-push check:** Always run `npm run verify` locally before committing/pushing to `main` or opening/updating a pull request. It matches `.github/workflows/deploy-pages.yml` (`build` job): `typecheck`, `test`, `build:standalone`, `qa:assets -- --strict`, `qa:audio`, `build`, and `test:game`.
- Never bypass `.githooks/pre-push` with `--no-verify` or `SKIP_VERIFY=1` unless explicitly requested.
- Update affected unit and Playwright tests in `tests/` whenever removing or refactoring features or flags.
- Keep `src/{scenes,entities,systems,data,config}/` strictly printable ASCII (`32..126`) for QA Gate 4A.
- Never import from `src/studio/` in game runtime modules; keep `dist-standalone/streets-of-grump.html` under `15.0 MiB`.
- Follow `docs/VISUAL_PITCH_WORKFLOW.md` when resolving or adding Dev Studio visual pitches, and respect the **Visual Direction & User Steering Preferences** in `AGENTS.md`.
