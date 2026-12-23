# Combat animation, particle & foley review · Batch 08

> **Kept for history.** The choices from this batch are in the game.

## Why the roll, particles and combat audio needed a deeper pass

After promoting nine Batch 07 motion tracks, auditing the actual pixel geometry of each hero sheet and tracing runtime FX and audio exposed three separate issues behind the feedback:

| Area | Finding | Pitch |
| --- | --- | --- |
| Dodge roll grounding & silhouette | Brian and Arin's tucked pose (`frame 41`) sits 15 px above the pavement (`foot_gap = +15`). Danny stays grounded, but the opaque centroid shifts vertically across drawings while rotating around the bottom edge. | P76 `rollAxis` |
| Dodge afterimages | Two cyan copies linger for 180 ms each; at the end of a 260 ms roll they still display the starting stance and clutter the turning body. | P77 `rollTrace` |
| Jump & air-kick anchor | Airborne frames carry different blank margins beneath the boots, shifting Brian's and Arin's torso vertically by up to 18 px on takeoff and kick extension. | P78 `airAnchor` |
| Older enemy & boss attacks | Most regular enemies and four bosses have 16-frame sheets with one attack drawing (`4` or `5`), reading as fully extended for the full strike timer. | P79 `foeFollowThrough` |
| Special move phrasing | Fixed-rate special animations can finish before the special state timer expires, freezing on recovery. | P80 `specialMotion` |
| Particle shapes | Sparks (`7x2` / `4x4` rectangles), dust puffs, heavy hit cross bars, and prop debris relied on small hard-edged primitives or a single scaled sprite frame. | P81-P85 |
| Combat SFX realism | Electronic frequency sweeps gave punches, whiffs, blades, pipes, rolls, and landings similar tonal weight and synthetic tails. | P86-P88 |

## Architecture

- **Shared motion (`src/systems/CombatMotion.ts`):** `shoulderRoll` rotates `frame 41` around its measured opaque-pixel centroid using a 15-degree floor-support profile (`-120` to `+120` deg) so the lowest opaque pixel stays planted on the street for Danny, Brian, and Arin. `airShift`, `compactStrike`, and `specialPose` stay display-only and drive both the game runtime and Studio previews.
- **Smooth cached particles (`src/systems/CombatParticles.ts`):** `paintParticle` renders tapered spark trails, low/billowing foot dust, layered contact flares, split landing plumes, and rotating gravity-driven fragments into 128x128-cell per-scene CanvasTexture atlases (`<= 512x768`, disposed on scene shutdown, capped at 24 concurrent emitters). All five flags preserve the existing pixel-FX path when `'off'`.
- **Synthesized combat foley (`src/audio/combatFoley.ts`):** Deterministic seeded noise bands (difference of low-pass filters with material-tuned attack/decay) layered with damped modal resonators generate 24 kHz mono PCM clips cached per AudioContext. Studio cards expose **on-request cue buttons and one-click A/B compare** (`off` followed by the selected variant) with zero auto-play.

## Recommended review order

Open **Dev Studio -> Visual Pitches -> Batch 08**. All 13 flags start `'off'`.

1. **P76 `rollAxis` + P77 `rollTrace`:** Watch at `0.25x` and step `±1F` with both Brian and Danny. Verify the back contacts the road baseline through the tuck and exits into a planted stand.
2. **P78 `airAnchor` + P79 `foeFollowThrough` + P80 `specialMotion`:** Check Brian/Arin jump kicks, a Subcrawl punch or Lord Conehead on W1-3, and both offensive/defensive specials.
3. **P81-P85 Smooth particles:** Drag the A/B split wipe over contact frames and test in live combat (phone booth + wooden crate near the start of W1-1 for P85, sword for P83).
4. **P86-P88 Combat foley:** Use the per-card audition cues (`WHIFF`, `LIGHT HIT`, `HEAVY HIT`, `SWORD HIT`, `PIPE HIT`, `ROLL`, `LANDING`) and `A/B` compare buttons, then test in **Playtest Here**.

**Open carry-overs:** `P66` (`comboPoses`) remains open in **Batch 07**, and **Batch 05** (`P31`, `P43`-`P53`) remains accessible from the batch selector.
