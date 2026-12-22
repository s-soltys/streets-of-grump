# The Birthday Heist

The story as it plays today. Dialogue lives in `src/data/cutscenes.ts`, boss entrances in `src/data/bossEntrances.ts`, stages in `src/data/worlds.ts`. The older Conehead, fight dome and Scowling story is in git history before December 2026.

**Premise.** The birthday girl disappears from her own party at Tipsy Bear. J.K. Rowling took her and hides her in other people's worlds. Danny, Ninja Brian, Arin and Jimothy the raccoon go after them, one fighter on stage at a time.

| Stop | Where | What happens | Boss |
| --- | --- | --- | --- |
| Prologue | Tipsy Bear, Berlin | Drag show, smoke, blackout, Rowling monologues | |
| W1-1 | Prenzlauer Berg | Prams, oat milk and quiet hours | None. The last wave has two pram dads |
| W1-2 | The club queue | Sven only speaks German, Arin translates it wrong | Sven |
| W1-3 | U8 | A fight nobody can win. No life is lost | Baki |
| Ritual | Alexanderplatz | The crows on the world clock bless the crew: permanent buff | |
| W1-4 | Kottbusser Tor | Rematch, then his father arrives. Ends over spaghetti | Baki, Yujiro |
| W2-1 | Hielanman's Umbrella, Glasgow | Rain and a frozen haddock | Auld Jock |
| W2-2 | Royal Exchange Square | The statue has a cone on its head. Nobody mentions it | The Duke: mounted, then on foot |
| W2-R | Channel tunnel | The Brexit, a race. The band once released him, now he works for customs | The Kraken |
| W2-3 | Clifftop | Short fight, then she writes the crew into other games | Rowling, human |
| W3-1, 2 | Orcrimmar | The raid has planned for six hours | Leeroy Jenkins, at the end of W3-2 |
| W3-3, 4 | Green Grill Zone | Robots, then the first trailer design | Ugly Sonic, at the end of W3-4 |
| W3-5 | Crystal temple | Final Fantasy and Zelda in one budget | The Tutorial, an owl |
| W3-6 | Cathedral | A girl in a crystal, but it is a different kidnapping. Afterwards Ninja Brian finishes him with Danny as a club, in a cutscene | The Necromancer |
| W3-7, R | Vice-ish City | Lucia and Jason lend the car, the car can fly | The Laser Dinosaur, on the hijacked HMS Subtext |
| W4-1 | The armada | Boarding party | Samurai Abstinence Patrol: Arin Neverbone and Samurai Barry |
| W4-2 | The bridge | She looks normal, then she does not | Rowling, then Rowling Uncut |
| W4-2, second half | On the way to the car | The deck bursts open: one giant head and the Unavoidable Chin Move | The Epilogue |
| Ending | Party | The birthday girl appears as an outline only, and the sequel is teased | |

## Rules that must not change

- The birthday girl is never visible. Only her outline, only at the very end.
- Sven speaks German only. Nobody corrects Arin.
- The Duke is serious. The cone is not in his name, his title or his health bar.
- Rowling starts as a normal-looking person in a navy coat. The horror comes later.
- The chin move always connects and never kills. That is the whole joke.
- Boss conversations are one or two lines. A boss walks on, talks, then fights.
- Jimothy is a real raccoon, famous in Seattle for his very short spine. He stays on four legs, holds weapons in one front paw, and the shape of his body never changes. Rolled up as a ball is the only exception.
- Next to the crew his back reaches the waist. Arin is the opposite: a giant with torn-off sleeves.
- Jimothy never speaks. His lines are short actions between asterisks. The joke is what he eats, steals and ignores, never how he is built.
- The Necromancer and his skeleton horse come from the Ninja Sex Party video "The Mystic Crystal": short messy hair, black war paint across the eyes, plum cloak, silver medallion, white crystal in the hand. No crown, no beard. The princess in the crystal is never the birthday girl.
- The Samurai Abstinence Patrol is the band's old rival and only appears as a pair. Arin Neverbone: all in pink, red headband, one blonde streak, open palm, never draws his sword. Samurai Barry: red and black armour, golden horns with a padlock.
- The Kraken comes from the Ninja Sex Party video "Release the Kraken": green-grey sea beast, heavy-lidded yellow eyes, always smug. The bowler hat is ours, because of customs. In the video King Danny releases him and he destroys Danny's own kingdom.
- The Laser Dinosaur comes from "Dinosaur Laser Fight" (2011), which Arin animated: pink, angry, huge teeth, blonde bowl cut. The sharks belong to him.
- Neither of them speaks. Bosses of the vehicle stages roar.
- Ghosts and guests from everywhere belong to World 4 only.
- The Epilogue fights with her chin only. She throws nothing.
- The crows belong to the ritual. Other scenes do not mention or show them.
- The world map hides everything after Glasgow until the crew has been there.
- Pictures before a fight show the calm moment before it: people standing, waiting, looking at each other. The fight itself belongs to the stage.
- Enemies belong to their world and have joke names of their own.

## Gameplay phases

`src/data/storyArc.ts` holds the buffs: `bound_by_force` from the start, `corvid_awakening` after the ritual, `hanma_respect` after Kottbusser Tor.

## Making more art

Source sheets and prompts are in `assets-src/sprites/cast` (sprites, stages, portraits) and `assets-src/story-pitch` (scene art).

```bash
python3 tools/generate_cast.py <job>          # Antigravity above its quota floor, else Codex
OPENROUTER_API_KEY=... python3 tools/generate_cast.py --backend openrouter <job>   # about $0.05 per image
python3 tools/build_cast_sprites.py <name>    # sheets and portraits
python3 tools/build_arin.py                   # Arin: sheet and portraits
python3 tools/build_jimothy.py                # Jimothy: every frame is put together from one body and four legs; also the race art of Arin and Jimothy
python3 tools/build_stage_layers.py <stage>   # sky, middle and road layers
python3 tools/build_story_art.py              # cutscene panels, map, title, ending
```

Look at every new image before committing it. Check for: Danny's star on walls and other characters, crows wearing hoods, outfits changing between scenes, New York architecture in Berlin or Glasgow.

### Changing a picture that is already there

```bash
python3 tools/generate_story_concepts.py --redraw --backend agy <picture>    # uses the `redraw` text in prompts.json
python3 tools/generate_story_concepts.py --jimothy --backend agy <picture>   # changes only the raccoon
python3 tools/build_story_art.py scenes
```

Image models turn Jimothy into an ordinary raccoon as soon as he sniffs at something or bends down. Let him stand, then run `--jimothy`, which gives the model his exact drawing. Check his size too: his back reaches the waist of the men.

`scene-berlin-u8.png` is not drawn. `tools/build_story_art.py u8` sets it up from the stage layers and idle sprites. `jk-ritual` may show action: that scene is the climax.
