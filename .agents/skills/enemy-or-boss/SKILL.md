---
name: enemy-or-boss
description: Add, replace or rework an enemy or a boss, from the drawing to the test. Use for new enemies, new bosses, a different look for an existing one, or a new attack.
---

# Enemy or boss

1. Read `docs/TASTE.md` (likeness, characters) and the rules in `story/STORY_ARC.md`. An enemy belongs to its world and has a joke name of its own. Bosses come from Game Grumps or Ninja Sex Party lore.
2. If it is based on something real, look at real pictures first and write down its odd features.
3. Follow the recipe **Enemy** or **Boss** in `docs/TEMPLATES.md`. For the drawing use the skill `game-art`.
4. Keep the fight fair: every attack has a wind-up that can be seen, and Normal stays easy to finish.
5. Run `npm run check` after each step. It finds missing entries.
6. Look at it next to a hero for the size: `npm run shot -- <stage>:boss`, or `<stage>:wave2` for an enemy in the second wave.
7. Write one test for what this enemy does differently (`tests/game/stage.test.mjs`).
8. For a boss, update its row in `story/STORY_ARC.md`. Then `npm run verify`.

If the owner has not chosen between several ideas, build none of them. Make a card with the skill `decision-card`.
