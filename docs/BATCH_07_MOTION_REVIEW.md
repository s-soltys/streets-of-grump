# Combat animation review · Batch 07

> **Kept for history.** The choices from this batch are in the game.

## What the current clips do

Batch 06 gives each combo hit a physical step and gives waiting enemies room to move. The largest remaining mismatch is between **when the game resolves contact and what the sprite shows**. The first active tick is the earliest possible contact. Actual contact still depends on distance, facing and lane.

| Action | Current drawing schedule | Combat timing | What to watch |
| --- | --- | --- | --- |
| Danny’s first jab | Six drawings at 24 fps take 250 ms. Full extension starts around 83 ms. | The 185 ms action opens at 14%, about 26 ms. | A nearby enemy can react before the fist extends. |
| Danny’s finisher | Seven drawings at 20 fps take 350 ms. | The action lasts 300 ms and opens at 72 ms. | The kick arrives late and its last drawing can be cut off. |
| Corner Punk punch | Frame 4 starts around 83 ms. | Damage checks start just after 160 ms. | The fist may already be pulling back when the hero reacts. |
| Danny’s roll | Six drawings at 20 fps take 300 ms. | The roll lasts 260 ms and slows after 65%. | The standing pose gets about 10 ms before the transition. |
| Walking into a boundary | The current speed multiplier bottoms out at 0.55 walking or 0.65 sprinting. | Actual travel can reach zero. | The feet keep cycling in place. |

These are timing calculations from the registered clips and state timers. Frame rounding, cancels and hitstop affect what is visible on a particular run.

## Review order

Open **Dev Studio → Visual Pitches → Batch 07**. First watch at 1×. Use 0.25× and ±1F to find the frame where a motion breaks. Drag the divider over the contact point or switch to full view. The loops are staged demonstrations using the game’s pose functions. Use **Playtest Here** for collisions, hitstop, animation interruptions and crowd behavior.

| Order | Recommended first pass | Acceptance test |
| --- | --- | --- |
| 1 | P66 Contact lock + P75 Strike sync | Trade punches at point-blank range and at the edge of reach. The limb should still read as attacking when the other body reacts. |
| 2 | P67 Distance lock + P68 Quick plant + P74 Backstep | Sprint, reverse, stop at a boundary and advance on waiting enemies. Look for a sliding foot, a repeated lead leg or a turn that masks an immediate attack. |
| 3 | P70 Flow cut | Compare sword and pipe in both directions. Follow the blade tip through the return stroke and watch for a grip jump between drawings. |
| 4 | P69 Travel roll + P71 Arc match | Roll out of a jab. Kick early and late. Check for a clear return to standing without a change in responsiveness. |
| 5 | P72 Single turn + P73 Breakfall | Throw a Corner Punk across open floor, then into a wall. Compare a nonlethal knockdown with a throw and watch the first grounded drawing. |

All ten flags start off. The prototypes change drawing selection, wrist rotation and display offsets. They preserve the accepted step and spacing, collision geometry, input windows and damage. Batch 05 remains independently reviewable.

## Where the artwork still limits motion

The current Danny sheet has 100 cells. Brian and Arin have 64 each. Their tracks use compatible poses. P73’s hero fall needs Danny’s extra drawings. The paired tumble uses the 36-cell enemy sheet and yields to wall reactions. Enemies with fewer than 30 cells keep their existing knockdown. These pitches reuse existing artwork, so a change of silhouette can still be abrupt.

For the next art pass, prioritize **new connecting drawings** over more effects. Start with a low pivot and a planted stop for each hero, then the transition from prone through one supporting arm to kneeling. Today P68 and P73 borrow existing stances. Add a dedicated overhead-to-forward hand position for the sword and pipe where the grip travels farthest between cells. Record the planted foot and weapon socket for each new drawing. Judge the sequence in both directions and with interrupted combos before expanding it across the roster.
