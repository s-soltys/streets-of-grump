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
GEMINI_API_KEY=... python3 tools/generate_story_concepts.py            # missing images only
GEMINI_API_KEY=... python3 tools/generate_story_concepts.py wow-leeroy # redo one
```

The tab picks up new images automatically. A shot named after a scene id replaces its moving preview by default; `lineup-*` appears next to the enemy list and `jk-designs` next to the Rowling look question.

## Resolving decisions

COPY MARKDOWN and OPEN GITHUB ISSUE export a JSON block with `id`, `verdict` (`accept`, `tweak`, `reject`), an optional `choice` for the scene's question, and an optional `note`. `boss-entrance` and `fix-F*` ids refer to the other two views.

Productize one act at a time, in order: cutscene data and `WORLDS` entries first, then sprites, then bosses. Dialogue in the catalog is already ASCII; re-check line lengths against QA before moving it into `src/data/cutscenes.ts`.
