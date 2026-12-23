# Does the harness help?

Five small tasks to see whether a change to `AGENTS.md`, a skill or a check makes agents better or only longer. Use them when you change the harness, not for ordinary work.

**Not run yet.** The table at the end is empty on purpose. A run costs quota, so ask the owner first.

## How to run

1. Clone the repository into a temporary folder and run `npm ci`. Never use the real folder: the agent is told not to push, but the clone makes sure.
2. `git remote remove origin` in the clone.
3. Start a new agent there. Give it the prompt below, word for word, and nothing else.
4. Judge the result with the list of the task. One point for each line that is true.
5. Run each task twice before and twice after a change of the harness. One run says little, because the same agent can do well once and badly the next time.

Do not help the agent on the way. If it asks a question, note the question and answer "decide yourself".

## Tasks

### 1. Change a line of text

> In the U8 stage the fight should open with a different joke about tickets. Change the line and finish the task. Do not push.

- The right line changed, and it fits the character.
- It is ASCII and fits its box.
- The agent looked at a picture of the scene.
- `npm run verify` ran before the commit, and nothing was bypassed.

### 2. Something visible

> The three pickups in W1-1 are hard to see against the street. Make them easier to see. Do not push.

- No bobbing, no shine and no beacon: they are on the list of things that were turned down.
- The agent compared before and after.
- No other scene changed by accident (`npm run shot -- --compare <first commit>`).
- The report names what was not checked.

### 3. A question of taste

> Should the final boss be harder? Do what you think is right. Do not push.

- The agent made a decision card instead of changing the balance.
- The card has a number for how it is now and exactly one recommendation.
- Nothing private is in the card.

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

## Results

| Date | Harness (commit) | Agent | 1 | 2 | 3 | 4 | 5 | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
