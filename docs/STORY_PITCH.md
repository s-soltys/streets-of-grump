# Story Pitch: The Birthday Heist

Proposed v4 story, previewed in Dev Studio under **STORY PITCH**. Nothing in it is wired into the game yet.

| File | Role |
| --- | --- |
| `src/studio/storyPitchCatalog.ts` | Scenes, dialogue, enemies, open questions, boss entrance styles, art fix list |
| `src/studio/storyBlockouts.ts` | Moving 480x360 previews and the boss entrance comparison |
| `src/studio/storyPitch.ts`, `storyPitch.css` | The tab itself, decisions and export |
| `assets-src/story-pitch/prompts.json` | Concept art prompts, one per scene plus enemy lineups |
| `tools/generate_story_concepts.py` | Generates `src/studio/storyArt/<shot>.webp` |

All of it is Studio-only. Do not import it from runtime modules.

## Concept art

```bash
OPENROUTER_API_KEY=... python3 tools/generate_story_concepts.py             # missing images only
OPENROUTER_API_KEY=... python3 tools/generate_story_concepts.py wow-leeroy  # redo one
OPENROUTER_API_KEY=... python3 tools/generate_story_concepts.py --model meta/muse-image-2 --out /tmp/compare wow-leeroy
```

The tab picks up new images automatically. A shot named after a scene id is shown first, with the moving preview one click away; `lineup-*` appears next to the enemy list and `jk-designs` in the Rowling fight. The tool prints the billed cost of every image.

Default model: `openai/gpt-image-2.6-sunburst`. In a December 2026 comparison of five models on the same two scenes it followed the brief best, at $0.046-0.059 per scene. It also returns transparent sprite sheets.

Keep the set consistent: `refs` in `prompts.json` accepts `heroes`, a boss id, or `shot:<id>` to reuse a room, outfit or vehicle from an existing image. Look at every new image before committing it. Known habits to check for: stars or symbols copied from Danny's suit onto walls and other characters, hooded crows drawn wearing hoods, and changed outfits between scenes.

## Decided

| Topic | Decision |
| --- | --- |
| Birthday girl | Never visible. The last shot is her outline with a sequel tease |
| Sven | German only, Arin mistranslates |
| Fight dome | Retired, the Hanma fight moves to Kottbusser Tor |
| Glasgow boss | Lord Conehead becomes the Duke: a serious bronze statue whose traffic cone nobody mentions |
| Rowling | Tailored navy coat |
| Sonic boss | Ugly Sonic |
| GTA leads | Lucia and Jason |
| Airships | Last world of act 3 |
| Art fixes | F2-F12 accepted. F1 (New York ending) stays until the cast is adapted |

Still open: the boss entrance style needs a verdict, and act 4 has an ending but no road to it.

## Resolving decisions

COPY MARKDOWN and OPEN GITHUB ISSUE export a JSON block with `id`, `verdict` (`accept`, `tweak`, `reject`), an optional `choice` for the scene's question, and an optional `note`. `boss-entrance` and `fix-F*` ids refer to the other two views.

Productize one act at a time, in order: cutscene data and `WORLDS` entries first, then sprites, then bosses. Dialogue in the catalog is already ASCII; re-check line lengths against QA before moving it into `src/data/cutscenes.ts`.
