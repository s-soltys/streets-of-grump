---
name: playtest
description: Look at the game or measure something in it without a window. Use after any change that a player can see, to find out how a scene looks right now, to compare it with an earlier version, or to script key presses in a fight.
---

# Playtest

## Look at a scene

```bash
npm run shot -- --list                       # every name
npm run shot -- w1-1 w2-r title              # stages, races, cutscenes, screens
npm run shot -- w1-4:boss w4-2:boss2         # boss fights
npm run shot -- w1-2:talk                    # what the boss and the hero say before the fight
npm run shot -- w1-3:wave2                   # a later wave with its enemies
npm run shot -- w1-1:tour                    # the whole stage without enemies: props, pickups, backdrop
npm run shot -- w1-1:x960                    # one place of it
npm run shot -- w1-1@600                     # after 600 frames, 60 per second
npm run shot -- "?stage=w1-1&hero=arin&weapon=lead_pipe&demoHp=30@120"
```

The command prints the path of a sheet in `.shots/`. Open it and look. Name what you see before you call it right.

## Compare with an earlier state

```bash
npm run shot -- --compare origin/main        # all scenes, about 90 seconds
npm run shot -- --compare HEAD~3 w1-1 w1-2   # some scenes, any commit
npm run shot -- --compare HEAD w1-1:tour     # your uncommitted changes against the last commit, whole stage
```

Without names it compares the start of every scene and nothing that comes later. For pickups and props further on, name the stage with `:tour`.

Only scenes that differ are listed, with before, after and difference. Every scene on the list should be one you meant to change. A few soft dots in the difference are weather particles: they move when code asks for random numbers in another order.

## Address options

| Option | Meaning |
| --- | --- |
| `stage=w1-1` | Stage or race |
| `boss=1`, `boss=2` | Start at the boss, or at the second one |
| `corvid=1` | With the buff from the ritual |
| `cutscene=<id>`, `scene=<SceneName>` | A cutscene, or a screen such as `StageClearScene` |
| `hero=danny\|brian\|arin\|jimothy` | Who starts |
| `weapon=<id>` | Weapon in the hand, ids in `src/data/items.ts` |
| `demoHp=30`, `demoRegen=5` | Health to start with, and healing while you watch |
| `dev=true` | Shows the FEEDBACK button and the Studio link |

## Press keys and measure

Write a small script outside the repository, for example in your scratch folder, and import `tools/play.mjs` by its full path. The comment at its top shows how. `g.press('f')` is Attack. Time only moves with the frames and chance is seeded, so a script gives the same result every time.

Something worth keeping becomes a test in `tests/game/`, which uses the same helpers from `tests/game/fixture.mjs`.

## What this cannot tell you

How a fight feels, how it sounds, and how fast it runs on a real machine. Say so in your report when it matters.
