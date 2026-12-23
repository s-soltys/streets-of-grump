# Taste

What the owner of this game likes and has turned down. It is written for every agent that works here. A few lines quote feedback, because the reason matters more than the rule.

When the owner corrects a taste question, change or add the line here in the same commit. Do not add a second line that says the opposite. This file is public, so nothing private goes in.

If something is not covered here and you cannot settle it from the code or the story, make a decision card (see `AGENTS.md`).

## Likeness

- A character based on something real has to look like the real one, odd proportions included. The first Jimothy was an ordinary raccoon and was sent back.
- Look at real pictures before writing the prompt. Name the odd features in the prompt, pass the pictures as reference, then compare the result with them. Thumbnails of public videos work well.
- Other people's pictures stay out of the repository. `assets-src/reference/` is git-ignored for that.

## Characters

- **Arin** is a giant: neck as wide as his head, torn-off sleeves, huge in every picture and sprite. His title is HEAVYWEIGHT GRUMP. "Video game boy" titles and gamer jokes about him were too cheesy.
- **Jimothy** stands on four legs, holds a weapon in one front paw and reaches the waist of the men. The shape of his body never changes. New poses come from `tools/build_jimothy.py`, never from a redraw. Image models make him ordinary or too big, so scene pictures get the `--jimothy` pass and a look at his size.
- **Bosses** come from Game Grumps and Ninja Sex Party lore. Enemies without a link to that or to their world felt out of place and were replaced.
- **The Necromancer** looks like Markiplier in the video "The Mystic Crystal". A first version with a bone crown and long hair was turned down. His skeleton horse has to be clearly visible in the fight.
- Ghosts and random guests belong to World 4 only.
- Who may appear, speak or stay hidden is in the rules of `story/STORY_ARC.md`.

## Pictures

- Scene pictures show the calm before the fight: people standing, waiting, looking. A picture that already shows the fight takes the fun out of it. Only `jk-ritual` may show action.
- All four heroes are in every scene picture.

## The screen

- The bar above the game has two buttons, FULL and MOVES. Developer tools appear only with `?dev=true`. Display and sound switches live in the options menu.
- Keep the playfield free of floor grids, telegraph lanes, extra HUD frames, portrait borders, sweat icons and busy text popups.
- No loading screen in the middle of a conversation. The whole game loads at boot.
- Flat, crisp pixels with bright bloom. No scanlines, no curved screen.
- Effects use the colours of the interface: `#05060e`, `#ffcf44`, `#48e0f0`, `#e63946`.

## Fight feel

- Squash and stretch stays very subtle, and so does the zoom on a knockout.
- Put effort into animation (living idles, knockdown arcs, weapon stances), backgrounds, stage length and pacing, and into features that are clearly new.
- A slight zoom, short slow motion and a camera kick on heavy hits were liked, as long as they stay small.

## Already tried and turned down

These were playable in Dev Studio and the owner said no. Do not pitch them again without a new reason. The full list with notes is in `src/studio/pitchCatalog.ts` (`outcome: 'rejected'`).

- **Trails and extra particles:** speed ribbons, rim flashes, wind-cut chevrons, smear arcs on punches, blade flares, steel spray, foot sparks, tire skids, race speed lines, exhaust trails, ground splashes, debris chunks, scorch marks, drifting wisps and embers.
- **Auras and light moods:** combo rank glow, combo aura, wrath pillars, shock rings on boss phases, a lighting change when a boss locks the screen, a spotlight in character select, colour grading per world.
- **Cues on the playfield:** depth lines on the floor, charge lanes, eye sparks on enemy wind-ups, a link between tag partners, bobbing or shining pickups, a glint on a weapon's last hit.
- **Moments:** enemy spawn effects, a boss defeat flourish, boss warning sounds.
- **Rules of the fight:** counter-hit launchers, a tech roll after a knockdown, a second hit on lying enemies, automatic turning after a dodge, extra freeze on multi-hits.

## Music

- Instrumental only.
- It sounds like a 16-bit console (Mega Drive, SNES). The first soundtrack was fine but "a bit too modern".
- On top of that, the dark and minimal analog-synth mood of early John Carpenter scores.
- Each cue is unmistakably inspired by the acts named for it in `assets-src/music/briefs.json`: Pet Shop Boys, Ninja Sex Party, TWRP, Roxette, The Prodigy, Simple Minds and others.
- Every cue differs clearly from all the others in genre, tempo and instruments. The first complaint about the music was that every track sounded like the same track.

## Difficulty and platform

- Two people on one sofa at a desktop computer come first. Normal should be easy to finish. Both races must be played.
- The Raspberry Pi Zero is not a concern for now. Do not trade desktop quality for it.
