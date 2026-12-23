# Streets of Grump: rules for agents

A 480x360 couch co-op beat 'em up made with Phaser 4, TypeScript and Vite. The repository and the site are public. This page is a map. The details are in the files it names, so open the one you need before you start.

## Commands

| When | Command | Time |
| --- | --- | --- |
| After every change | `npm run check` (types, unit tests, text and catalogue checks) | under 10 s |
| After every change a player can see, a single line of text included | `npm run shot -- w1-1` takes a picture of the start, `w1-3:wave2` of a later wave, `w1-1:tour` of the whole stage. `npm run shot -- --compare origin/main` shows every scene that looks different | 5 to 90 s |
| At the end of every task, pushed or not | `npm run verify`, the same steps as CI | about 2 min |

- Open the pictures in `.shots/` and look at them. A green test does not say that something looks right. `npm run shot -- --list` names every scene.
- `git commit` runs `check` and `git push` runs `verify`. A state that already passed is not checked twice.
- The owner works on a Mac: `sed -i` needs `''` after it, and there is no `timeout`. Use your edit tool instead of `sed`.
- Codex in a sandbox: run `npm run shot`, `npm run verify` and `git commit` yourself, with `sandbox_permissions: "require_escalated"`. Inside it the browser and `.git` are blocked. Everything else works inside, `npm run check` too.
- Setup: Node 22, Python 3.12 with `numpy` and `pillow`, `ffmpeg`, and `npx playwright install chromium --only-shell`.

## Finishing a task

Carry the task through to a result. If something is open, choose what fits the documents and say so in the report. Stop with a question only if a wrong choice could not be undone.

1. `npm run verify` passes.
2. Commit. Then push to `origin/main`, unless the owner asked for a pull request or wants to keep it local.
3. Read `git show --stat`, then report in plain words and name only what is really there. Three parts: **Changed**, with everything else that uses the same code. **Checked**. **Not checked**.

Never use `--no-verify` or `SKIP_VERIFY=1` unless the owner asks for it.

## Hard rules

- Text in `src/{scenes,entities,systems,data,config}/` is printable ASCII only. The bitmap font has nothing else.
- Game code never imports from `src/studio/`.
- A change to a feature or flag includes its tests in `tests/`.
- Never edit `src/audio/trackManifest.ts` by hand. The tools in `tools/music/` write it.
- API keys come from an environment variable of the one command that needs them. Never put one in a file, a log or a chat.
- GitHub Pages serves the `gh-pages` branch. Do not change that source, or the pull request previews break.

## Decide or ask

- Build clear fixes without asking.
- Read `docs/TASTE.md` before you change anything people see or hear. If the owner corrects you on taste, update it in the same commit.
- Other questions of taste become a card in `src/studio/decisions.ts`: how it is now, the options, one recommendation. How hard a fight is counts as taste. Write the card right away, also when your advice is to change nothing. The owner answers in Dev Studio under DECISIONS. Delete the card once its answer is built.

## Long jobs

Keep a plan in `.plans/<task>.md` (git-ignored) if a job may outlast one session: the goal, what the owner decided, what is done, what is next, which checks ran. Update it after each step and read it first when you continue. Delete it at the end.

## Where to look

| Topic | File |
| --- | --- |
| What the owner likes and has turned down | `docs/TASTE.md` |
| Story, bosses, dialogue, commands for making art | `story/STORY_ARC.md` |
| How each character looks | `story/CHARACTER_BIBLES.md` |
| Adding a hero, enemy, boss, weapon or stage | `docs/TEMPLATES.md` |
| A check failed, or Phaser 4 traps | `docs/QUALITY_GATES.md` |
| Music | `docs/MUSIC_PIPELINE.md` |
| Visual ideas behind a switch in Dev Studio | `docs/VISUAL_PITCH_WORKFLOW.md` |
| Step-by-step guides for common jobs | `.agents/skills/` |

`docs/archive/` is history. Nothing in it is a rule.

## Tests and CI

- CI runs `verify:checks` and `verify:game` side by side. Change the steps in `package.json`, not in `.github/workflows/deploy-pages.yml`.
- One game test: `npm run build && node --test --test-name-pattern="<part of its name>" tests/game/stage.test.mjs`. It plays the last build, so build again after every change.
- The files in `tests/game/` run in parallel. Put a long new test into the file that finishes first.
- A pull request needs a green `build` check. A direct push to `main` lands before CI has run, so look at the run afterwards (`gh run list --branch main`). The site is only deployed when it is green. Force pushes are blocked.
- Python packages for CI are pinned in `tools/requirements-ci.txt`.
- Every pull request from this repository gets a preview at `/pr-preview/pr-<number>/`.
