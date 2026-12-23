# Checks: what they protect and how to fix a failure

Each check exists because the bug behind it reached the game once. The limits are not repeated here, because copies go stale. They are constants at the top of [`tools/qa_asset_harness.py`](../tools/qa_asset_harness.py) and [`tools/qa_audio_audit.py`](../tools/qa_audio_audit.py).

A limit may be wrong for a new kind of picture. Then add a named exception with its reason next to the existing ones (`WIDE_IDLE`, `MIN_CUTOUT_PCT`, `QUADRUPED_HEROES`). Do not loosen the limit for everybody.

```bash
python3 tools/qa_asset_harness.py --only portraits,characters -v   # some checks, with the measured values
python3 tools/qa_asset_harness.py --strict                         # what CI runs: warnings fail too
python3 tools/qa_audio_audit.py --all                              # music
```

`--json` prints the report for a script. `--warn-only` reports without failing.

**Numbers do not see everything.** Open each new or changed sheet, portrait and layer enlarged, then look at it in the game with `npm run shot`.

## Pictures

| `--only` | Protects | Usual fix |
| --- | --- | --- |
| `portraits` | A talking face moves only its mouth. Hair, eyes and background once flickered with every syllable, and the shout frame flashed during normal speech | Set the mouth region in `PORTRAIT_ROIS` and the crop in `FACES` of `tools/build_cast_sprites.py`, then build the portrait again. Frame 3, the shout, is never used for normal talking |
| `characters` | Every frame is filled, feet stay on the ground, legs alternate, heads do not jump, and weapons sit in the hand instead of in the air | Rebuild the sheet with its tool. Weapon points are in `src/data/weaponSockets.ts` and have to land on a drawn pixel in every frame |
| `world` | Props, items, weapons and effects have the exact sheet size, no empty cells, no stray pixels and no pink or green rim from the key colour | Cut the picture out again. Do not paint over the rim |
| `stages` | Road, sky and middle layers repeat without a visible seam, and enough sky shows through the middle layer | `python3 tools/build_stage_layers.py <stage>` |
| `sanctuary` | The ravens at the ritual sit on their perches, away from the banner | `PERCH_SLOTS` in `src/scenes/CorvidRitualScene.ts` |
| `race` | Vehicles do not jitter when they change lanes, and roads and walls repeat | Rebuild the race sheet |
| `budget` | No texture is wider or higher than every graphics card can load | Split the sheet |

`python3 tools/measure_ground_contacts.py` writes `src/data/groundContacts.ts` again after a change to the props or items sheet. Without it, shadows sit in the wrong place.

Red cloth is ignored when a head or hip is measured, because Danny's cape and Brian's scarf wave about. Arin's hoodie is red too and is his body, so that rule must stay off for him.

## Text and catalogues

- `ascii`: the bitmap font has printable ASCII only. Any other character in `src/{scenes,entities,systems,data,config}/` shows up as a gap. Comments are skipped.
- `integrity`: text fits its box, and lists match the files. A banter line holds 46 characters. A boss entrance line is never wrapped and holds 366 px, about 38 characters. A cutscene line holds 104 characters on at most four rows, so aim for 96. Every music cue, sound and picture that is named has to exist, and the other way round.

## Sound

`npm run qa:audio` measures loudness, peaks, harsh highs, the click at the loop point and the total size of each cue. Early mixes were tiring to listen to and clicked at the loop. Fix the cue through `docs/MUSIC_PIPELINE.md`, never by hand.

## Low-memory mode

The game loads everything once at boot. Only a machine with 1 GB of memory or less (or `?stream=1`) loads art per scene. The `budget` check reports how much memory that mode needs and never fails because of it, because desktop quality comes first.

## Phaser 4 traps

These have all broken the game before. A test finds the second and the third, nothing finds the others:

- In shutdown handlers and delayed callbacks the camera may be gone. Write `this.cameras?.main?.`.
- `setTintFill()` no longer exists. Use `sprite.setTintMode(Phaser.TintModes.FILL)` with `sprite.setTint(color)`. Undo it with `sprite.clearTint()` and `sprite.setTintMode(Phaser.TintModes.MULTIPLY)`.
- Never call `this.tweens.killAll()`. It also stops the camera wipe, and the screen stays covered. Keep your own tweens and timers in a set and stop those.
- Do not create objects or closures in code that runs every frame. Reuse them, and write to the HUD only when a value changed.
