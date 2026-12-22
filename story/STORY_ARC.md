# The Birthday Heist

The story as it plays today. Dialogue lives in `src/data/cutscenes.ts`, boss entrances in `src/data/bossEntrances.ts`, stages in `src/data/worlds.ts`. The older Conehead, fight dome and Scowling story is in git history before December 2026.

**Premise.** The birthday girl disappears from her own party at Tipsy Bear. J.K. Rowling took her and hides her in other people's worlds. Danny, Ninja Brian and Arin go after them, one fighter on stage at a time.

| Stop | Where | What happens | Boss |
| --- | --- | --- | --- |
| Prologue | Tipsy Bear, Berlin | Drag show, smoke, blackout, Rowling monologues | |
| W1-1 | Prenzlauer Berg | Prams, oat milk and quiet hours | Pram dad |
| W1-2 | The club queue | Sven only speaks German, Arin translates it wrong | Sven |
| W1-3 | U8 | A fight nobody can win. No life is lost | Baki |
| Ritual | Alexanderplatz | The crows on the world clock bless the crew: permanent buff | |
| W1-4 | Kottbusser Tor | Rematch, then his father arrives. Ends over spaghetti | Baki, Yujiro |
| W2-1 | Hielanman's Umbrella, Glasgow | Rain and a frozen haddock | Auld Jock |
| W2-2 | Royal Exchange Square | The statue has a cone on its head. Nobody mentions it | The Duke: mounted, then on foot |
| W2-R | Channel tunnel | The Brexit, a race | Customs Control |
| W2-3 | Clifftop | Short fight, then she writes the crew into other games | Rowling, human |
| W3-1, 2 | Orcrimmar | The raid has planned for six hours | Leeroy Jenkins |
| W3-3, 4 | Green Grill Zone | Robots, then the first trailer design | Ugly Sonic |
| W3-5, 6 | Temple and cathedral | Final Fantasy and Zelda in one budget | Sephiganon |
| W3-7, R | Vice-ish City | Lucia and Jason lend the car, the car can fly | HMS Subtext |
| W4-1 | The armada | Boarding party | Cpt. Cliffhanger |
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
- Enemies belong to their world and have joke names of their own.

## Gameplay phases

`src/data/storyArc.ts` holds the buffs: `bound_by_force` from the start, `corvid_awakening` after the ritual, `hanma_respect` after Kottbusser Tor.

## Making more art

Source sheets and prompts are in `assets-src/sprites/cast` (sprites, stages, portraits) and `assets-src/story-pitch` (scene art).

```bash
python3 tools/generate_cast.py <job>          # Antigravity above its quota floor, else Codex
OPENROUTER_API_KEY=... python3 tools/generate_cast.py --backend openrouter <job>   # about $0.05 per image
python3 tools/build_cast_sprites.py <name>    # sheets and portraits
python3 tools/build_stage_layers.py <stage>   # sky, middle and road layers
python3 tools/build_story_art.py              # cutscene panels, map, title, ending
```

Look at every new image before committing it. Check for: Danny's star on walls and other characters, crows wearing hoods, outfits changing between scenes, New York architecture in Berlin or Glasgow.
