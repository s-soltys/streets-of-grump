# Recipes for new content

Almost everything is data. These recipes say which files belong together. The shapes themselves are in the code, so copy the entry that is closest to what you want.

Good examples to read with `git show --stat`: `1467da3` (three bosses with art, brains, entrances and tests), `c076f88` (a whole hero), `b3cc9cc` (two race bosses).

For everything new: read [`TASTE.md`](TASTE.md) first, look at every picture you made, check the scene with `npm run shot`, and finish with `npm run verify`.

## Sizes

The screen is 480x360. Heroes stand between `groundY` 238 and 344.

| Class | Cell | Feet at | Used for |
| --- | --- | --- | --- |
| `standard` | 120x120 | 114 | Heroes (about 90 px tall), normal enemies |
| `heavy` | 144x144 | 136 | Big enemies, pairs of bosses |
| `large_boss` | 160x160 | 152 | Bosses |
| `colossus` | 208x208 | 198 | Giants |

Hit boxes, shadows and armour follow from `src/data/entitySizes.ts`. Frame numbers of every sheet are in `src/data/spriteFrames.ts`.

| Sheet | Layout |
| --- | --- |
| Hero | 8x8 cells (64 frames: Brian, Arin) or 10x10 (100 frames: Danny, Jimothy) |
| Enemy | 4x4. Older ones are 6x6 |
| Boss | 4x5: idle, wind-up, strikes, guard, roar, dizzy |
| Talking portrait | 4 cells of 96x96: closed, half open, open, shout |
| Stage layer | sky 768x166, middle about 1100x166 with the sky cut out, road 1024x150 |

## Enemy

1. **Drawing:** add a job of kind `enemy` to `assets-src/sprites/cast/prompts.json`, then `python3 tools/generate_cast.py <name>`. The skill `game-art` has the order of the image services.
2. **Sheet:** add the height to `HEIGHT` in `tools/build_cast_sprites.py`, plus `HEAVY` if it is big, then run `python3 tools/build_cast_sprites.py <name>`. It writes `public/assets/sprites/enemy-<name>.png`.
3. **Data:** add the id to `EnemyType` in `src/types/game.ts` and one `grunt(...)` entry in `src/data/enemies.ts`. The game loads the sheet by itself.
4. **Behaviour (optional):** `tuning` changes numbers. For a trick of its own add an id to `EnemyBrainId` and a small brain in `src/systems/EnemyBrains.ts`.
5. **Stage:** put it into a wave with `foe(...)` in `src/data/worlds.ts`. An enemy belongs to one world and has a joke name of its own.
6. **Studio:** add a brief in `src/studio/cast.ts`.

If the check says that the idle pose is much wider than the walk, look at the sheet. If that is meant (cape, wing, claws), add the file to `WIDE_IDLE` in `tools/qa_asset_harness.py`.

## Boss

The steps for an enemy, and:

1. **Drawing:** two jobs, `bossPoses` and `bossWalk`, and a row in a `portraits` job. Add the height to `BOSSES` and the crops to `FACES` in `tools/build_cast_sprites.py`.
2. **Face:** add the mouth region to `PORTRAIT_ROIS` in `tools/qa_asset_harness.py`. Add the portrait to `PORTRAIT_ANIM_MAP` in `src/systems/PortraitTalkController.ts`; the loader reads that list.
3. **Data:** use `boss(...)` in `src/data/enemies.ts`. `nextForm` starts a second form.
4. **Entrance:** one line for the boss and one answer in `src/data/bossEntrances.ts`. `<type>@<stage>` overrides it for one stage.
5. **Extra sheets** (a horse, a chin) are added by hand in `buildStreamableAssets()` and `addEnemyBundle()` in `src/systems/AssetRegistry.ts`.
6. **Wave:** the last wave of the stage, with `isBossWave: true`.
7. **Test:** use `bossFight()` in `tests/game/stage.test.mjs` for the one thing this boss does differently.
8. **Story:** update the row in [`STORY_ARC.md`](../story/STORY_ARC.md).

Look at it with `npm run shot -- w3-6:boss`.

## Hero

The biggest job here: 64 or more frames, and most systems know the heroes by name.

1. Free places are `slot5` and `slot6` in `src/data/characters.ts`. Add the id to `FighterId` in `src/types/game.ts`, so that `npm run typecheck` lists the places that need an entry.
2. Every frame needs a hand position in `src/data/weaponSockets.ts`. For Jimothy, `python3 tools/build_jimothy.py --sockets` prints them.
3. A row in `hand-clasps.png`, a row in both race sheets, portraits, special moves, lines in `src/data/banter.ts`, a brief in `src/studio/cast.ts`.
4. All story pictures show every hero, so they change too.

`tools/build_arin.py` and `tools/build_jimothy.py` are the two ways that worked: drawing over an existing sheet, or a puppet put together from parts.

## Weapon

1. Add the id to `NEW_WEAPON_IDS` in `src/data/items.ts` and an entry to `ITEM_DEFS`: damage, durability, class, grip, and where hand and muzzle sit in the picture.
2. Draw it into `items.png` (on the floor, 36x36) and `held-weapons.png` (in the hand, 60x60). Add the frame numbers to `ITEM_FRAMES` and `HELD_WEAPON_FRAMES` in `src/data/spriteFrames.ts`. Shots go into `fx-weapons.png`.
3. Run `python3 tools/measure_ground_contacts.py`, so that it lies flat on the floor.
4. Let a prop drop it in `src/data/worlds.ts`.

Look at it in a hero's hand with `npm run shot -- "?stage=w1-1&hero=danny&weapon=lead_pipe"`.

## Prop

Bins, crates and phone booths that break. The three stages of a prop are frames of one sheet.

1. Placing one: a line in `props` of the stage in `src/data/worlds.ts`, with `drop` for what falls out.
2. How props look in the game (outline, tint, shadow, hits needed): `src/entities/Prop.ts`. Every prop of the game shares it, so look at more than one stage.
3. A new one: the id in `PropType` in `src/types/game.ts`, its frames in `PROP_FRAMES` and the size in `PROPS_SHEET` in `src/data/spriteFrames.ts`, and its pictures at the end of `public/assets/sprites/props.png` (cells of 72x96, feet at 88). Then run `python3 tools/measure_ground_contacts.py`, so that the shadow sits right.

Look at them with `npm run shot -- w1-1:tour`, and before and after with `npm run shot -- --compare HEAD w1-1:tour`. What lies on the floor to be picked up is `src/entities/Pickup.ts`, and all pickups share it.

## Stage

1. **Layers:** jobs of kind `stage` and `mid` in `prompts.json`. Add the sky and road bands to `BANDS` in `tools/build_stage_layers.py` and run it with the name.
2. **Look:** add the id to `AmbientPresetId` in `src/types/game.ts` and a line with `streetTemplate(...)` to `STAGE_VISUAL_PRESETS` in `src/data/stageTemplates.ts`. The mood sets weather and light.
3. **Stage:** a `brawler({...})` with waves, props and music in `src/data/worlds.ts`, then add it to its world in `WORLDS`. Length and camera locks follow from the number of waves.
4. **Story:** cutscenes in `src/data/cutscenes.ts` and the row in `STORY_ARC.md`.

Races have their own scenes, `HorizontalRaceScene.ts` and `VerticalRaceScene.ts`. What both share is in `src/scenes/BaseRaceScene.ts`.

## Music and sounds

Music: [`MUSIC_PIPELINE.md`](MUSIC_PIPELINE.md). A sound effect is code: a name in `SfxName`, a case in the switch and an entry in `SFX_CATALOG`, all in `src/audio/sfx.ts`. The `integrity` check compares the three.
