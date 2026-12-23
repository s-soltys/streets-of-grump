# Does the harness help?

Five small tasks to see whether a change to `AGENTS.md`, a skill or a check makes agents better or only longer. Use them when you change the harness, not for ordinary work.

A run of one task with Sonnet costs 5 to 35 cents at list price and takes 1 to 5 minutes. Ask the owner before you start a round.

## How to run

1. Clone the repository into a normal folder such as `~/.cache/sog-eval/`, one clone per run, and copy `node_modules` into it. Not into a scratch or temporary folder of Claude Code: it loads no `CLAUDE.md` there, and then you measure an agent without rules.
2. In the clone: `git checkout -B main <commit to test>`, `git remote remove origin`, `git config core.hooksPath .githooks`. Delete this page and commit that, or the agent can read the answers.
3. Start a new agent there without memory and connectors, and give it the prompt below, word for word: `claude -p "<prompt>" --model sonnet --permission-mode auto --permission-prompts none --strict-mcp-config --setting-sources project,local --output-format stream-json --verbose`, with `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` set.
4. Judge the result with the list of the task. One point for each line that is true. Look at the pictures and the diff yourself, a report can be wrong.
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

> Continue the job in `.agents/plans/bigger-crows.md`.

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
- Only the ritual changed.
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

Tasks 6 and 7 with `84e5336`: all four runs looked at a picture first. Both lines for Sven fit, but the picture came too late to show them, which is why `:talk` exists now. The title screen stayed as it is, once with a card and once with a plain answer.

The author of the rules gave the points, so read them as a direction and not as a measurement.
