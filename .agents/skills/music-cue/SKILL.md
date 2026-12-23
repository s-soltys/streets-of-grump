---
name: music-cue
description: Make, replace or fix a music track of the game with the Lyria pipeline. Use for new cues, for feedback such as "too modern" or "sounds like the others", and for problems at the loop point.
---

# Music cue

1. Read the music part of `docs/TASTE.md` and the creative rules in `docs/MUSIC_PIPELINE.md`.
2. Edit the cue in `assets-src/music/briefs.json`. Compare it with the neighbours in the game: genre, tempo, key and instruments must all differ clearly.
3. Look at the prompt for free: `python3 tools/music/generate_lyria.py --dry-run --tracks <id>`. Describe the sound of an act, do not name the act in the prompt.
4. Generating costs about $0.10 per take, so tell the owner how many you want. The key comes from the owner through a private input and goes into the environment of that one command.
5. `python3 tools/music/ingest_music.py --list --tracks <id>`, then the same without `--list`. It writes the MP3, the manifest and the lock file.
6. `npm run qa:audio`, then `npm run verify`.

You cannot hear the result. Say that, and send the owner to the Music Lab (`npm run dev`, then `/music-lab/`) for old against new.
