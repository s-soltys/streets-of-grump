---
name: game-art
description: Generate, redraw or fix pictures for the game, such as sprites, portraits, stage layers and cutscene art. Use whenever a new or changed image is needed.
---

# Game art

## Before the prompt

- Read `docs/TASTE.md` (likeness, characters, pictures) and the brief in `story/CHARACTER_BIBLES.md`.
- Something real gets real reference pictures. Keep them in `assets-src/reference/`, which git ignores.
- Prompts live in `assets-src/sprites/cast/prompts.json` (sprites, portraits, stages) and `assets-src/story-pitch/prompts.json` (scenes). Change them there, so that the picture can be made again.

## Make it

```bash
python3 tools/generate_cast.py <job>                                          # sprites, portraits, stage layers
python3 tools/generate_story_concepts.py --redraw --backend agy <picture>     # change a scene picture
python3 tools/generate_story_concepts.py --jimothy --backend agy <picture>    # then put the right Jimothy in
```

`generate_cast.py` picks the service itself: Antigravity while its weekly meter is above 24 percent, then Codex. Two things to know:

- Antigravity counts pictures separately. It can answer HTTP 429 while the meter still looks full. The message says when it works again.
- OpenRouter costs money for every picture. Use it only if the other two are empty, and tell the owner. The key goes into the environment of that one command.

## Build it

| What | Command |
| --- | --- |
| Enemy and boss sheets, portraits | `python3 tools/build_cast_sprites.py <name>` |
| Arin, then Jimothy | `python3 tools/build_arin.py`, `python3 tools/build_jimothy.py` |
| Sky, middle, road | `python3 tools/build_stage_layers.py <stage>` |
| Scenes, map, title, ending, race art | `python3 tools/build_story_art.py <name>` |

`docs/TEMPLATES.md` ends with a list of old tools that no longer run. Leave them alone.

## Look at it

Open every new picture, enlarged, next to the brief and the reference. Usual mistakes:

- Danny's star on walls or on other people. Outfits that change between scenes.
- A hero is missing. All four are in every scene picture.
- Jimothy is too big, stands up or looks like an ordinary raccoon.
- Arin is too slim.
- The picture shows the fight instead of the moment before it.
- New York buildings in Berlin or Glasgow. Letters that say nothing.

Then see it in the game with `npm run shot` and run `python3 tools/qa_asset_harness.py --strict`.
