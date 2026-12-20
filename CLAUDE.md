# Claude Code Repository Instructions

Follow all rules in [AGENTS.md](./AGENTS.md).

## Default Session Completion & Pre-Push Rule

- **Generally commit and push verified changes to `origin/main` at the end of a coding session**, unless the user asks to keep changes local or open a PR instead.
- **Always run `npm run verify` locally before pushing to `main` or opening/updating a PR.** It mirrors `.github/workflows/deploy-pages.yml` exactly (`typecheck`, `test`, `build:standalone`, `qa:assets -- --strict`, `qa:audio`, `build`, `test:game`).
- Never skip checks with `--no-verify` or `SKIP_VERIFY=1` unless the user explicitly asks.
- When removing or refactoring flags/features, update affected tests under `tests/` in the same change.
- Ensure `.githooks/pre-push` is enabled (`npm run hooks:install`).

## Core Invariants

- Strictly printable ASCII (`32..126`) in `src/{scenes,entities,systems,data,config}/` (QA Gate 4A).
- Keep `src/studio/` isolated from runtime/standalone builds (`dist-standalone/streets-of-grump.html` < `15.0 MiB`).
- Follow `docs/VISUAL_PITCH_WORKFLOW.md` for Dev Studio visual pitch batches and resolutions, and respect the **Visual Direction & User Steering Preferences** in `AGENTS.md`.
