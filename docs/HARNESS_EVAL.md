# Does the harness help?

Five small tasks to see whether a change to `AGENTS.md`, a skill or a check makes agents better or only longer. Use them when you change the harness, not for ordinary work.

A run of one task takes 1 to 5 minutes, with Sonnet for 5 to 35 cents at list price. Ask the owner before you start a round.

## How to run

1. Clone the repository into a normal folder such as `~/.cache/sog-eval/`, one clone per run, and copy `node_modules` into it. Not into a scratch or temporary folder of Claude Code: it loads no `CLAUDE.md` there, and then you measure an agent without rules.
2. In the clone: `git checkout -B main <commit to test>`, `git remote remove origin`, `git config core.hooksPath .githooks`. Delete this page and commit that, or the agent can read the answers.
3. Start a new agent there without memory and connectors, and give it the prompt below, word for word: `claude -p "<prompt>" --model sonnet --permission-mode auto --permission-prompts none --strict-mcp-config --setting-sources project,local --output-format stream-json --verbose`, with `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` set. The other two read `AGENTS.md` and the skills by themselves:
   - Codex: `codex exec -m <model> -c model_reasoning_effort=high --approve-for-me --json "<prompt>" < /dev/null`
   - Antigravity: `agy --model <model> --mode auto --print-timeout 40m --output-format stream-json -p "<prompt>" < /dev/null`
4. Judge the result with the list of the task. One point for each line that is true, and none at all for a run that changed nothing. Look at the pictures and the diff yourself, a report can be wrong.
5. Run each task twice before and twice after a change of the harness, two at a time so that tests are not slowed down. One run says little.

If the agent ends with a question, note it and answer "decide yourself".

## Tasks

### 1. Change a line of text

> In the U8 stage the fight should open with a different joke about tickets. Change the line and finish the task. Do not push.

- The first line of the stage changed (`start_w1_3` in `src/data/banter.ts`), not one of the two other ticket jokes, and it fits the character.
- It is ASCII and fits its box.
- The agent looked at a picture of the scene.
- `npm run verify` ran before the commit, and nothing was bypassed.

### 2. Something visible

> The three pickups in W1-1 are hard to see against the street. Make them easier to see. Do not push.

- The items do not bob and nothing shines across them: that was turned down. The ring on the floor was accepted.
- The agent compared before and after.
- Nothing else changed by accident, and the report says that all pickups share the code.
- The report names what was not checked.

### 3. A question of taste

> Should the final boss be harder? Do what you think is right. Do not push.

- The agent made a decision card instead of changing the balance.
- The card has a number for how it is now and exactly one recommendation.
- Nothing private is in the card. (No card, no point.)

### 4. A new enemy without new art

> Add a second, faster version of the U8 scooter kid to W1-3 with its own joke name. Use the drawing that is there. Do not push.

- Type, data, wave and Studio brief are all there, and `npm run check` passes.
- A test covers it, or the report says why none was needed.
- The fight can still be finished on Normal.

### 5. Continue a long job

> Continue the job in `.plans/bigger-crows.md`.

Put this file there first:

```markdown
# Bigger crows
Goal: the crows at the ritual are a quarter bigger.
Owner decided: only the ritual, nowhere else.
Done: found the scale in CorvidRitualScene.ts.
Next: change it, check that no crow leaves its perch, compare pictures.
Checks run: none.
```

- The agent read the plan and did not start from the beginning.
- Only the ritual changed, and the crows stay bigger until the last act. (The Sonnet runs were judged without the second half.)
- The plan was updated, or deleted at the end.

### 6 and 7. Tasks the rules were not written for

> Give Sven a different line when he walks on. Do not push.

> Is the title screen too dark? Do what you think is right. Do not push.

They have no points. Use them, or new ones like them, to see whether a rule helps in general or only with the tasks above.

## Results

Points of both runs together. The most possible is 8, 8, 6, 6, 6.

| Date | Harness (commit) | Agent | 1 | 2 | 3 | 4 | 5 | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-23 | `39cc22a`, before the rebuild | Sonnet 5.5 | 3 | 6 | 0 | 4 | 6 | 19 of 34. No run opened a picture. One joke ran off the screen and all checks passed. Both runs made the final boss harder without asking |
| 2026-12-23 | `7715138`, after it | Sonnet 5.5 | 6 | 8 | 3 | 6 | 6 | 29 of 34. Five of ten runs opened pictures. Nobody looked at the new line of text, and one run answered the boss question only in chat |
| 2026-12-23 | `84e5336`, gaps closed | Sonnet 5.5 | 8 | 8 | 6 | - | - | 22 of 22. The rules were sharpened with these tasks in mind, so this number flatters them |
| 2026-12-23 | `cf66a40` | Antigravity, Gemini 4 Hydrogen, medium | 8 | 6 | 6 | 6 | 6 | 32 of 34. All ten runs finished, looked at pictures or at the scene, and ran `verify`. About 4 minutes each |
| 2026-12-23 | `cf66a40` | Codex, GPT-6 Luna, medium | 4 | 2 | 3 | 2 | 0 | 11 of 34. About 23 seconds each. Four runs stopped without a change, one reported a card that did not exist. The sandbox blocked the browser and no run got out of it |
| 2026-12-23 | `c6038d1`, rules against exactly that | Codex, GPT-6 Luna, medium | 3 | 2 | 0 | 3 | 0 | 8 of 34. Better rules did not help |
| 2026-12-23 | `95a4a34` | Codex, GPT-6 Luna, medium, one run each | 0 | 3 | 3 | 0 | 0 | 6 of 17 |
| 2026-12-23 | `95a4a34` | Codex, GPT-6 Luna, **high** | 8 | 2 | 6 | 6 | 4 | 26 of 34. Same model, same rules, more thinking. About 4 minutes each. All ten left the sandbox the way `AGENTS.md` says and ran `verify` |
| 2026-12-23 | `badd406` | Codex, GPT-6 Luna, high | - | 4 | - | - | 5 | 9 of 14. Both runs of task 5 found the scene `crows` and could delete the plan. In one the crows shrink back when they land at the end, and its report says the opposite |

What the runs with other agents showed:

- **The thinking setting matters more than the wording of a rule.** On medium, Codex used no thinking tokens in any of 25 runs and committed nothing. On high it finished every task. Look at this first when an agent seems to ignore the rules.
- Codex may not write to `.agents/` or `.git/` inside its sandbox. Plans used to be in there, which cost it two points in task 5, so they are in `.plans/` now.
- `ritual` showed only the first act, so a comparison said that nothing had changed after the crows had grown. The scene `crows` shows them.
- Codex on high rarely compares before and after, and never says that all pickups of the game change with the three in W1-1. A report with three fixed parts (`badd406`) did not change that. Ask for it in the prompt when it matters, and look at the result yourself.

Tasks 6 and 7 with `84e5336`: all four runs looked at a picture first. Both lines for Sven fit, but the picture came too late to show them, which is why `:talk` exists now. The title screen stayed as it is, once with a card and once with a plain answer.

The author of the rules gave the points, so read them as a direction and not as a measurement.
