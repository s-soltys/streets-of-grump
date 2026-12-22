# Batch 09 Review: Super Power-Up Mode, Power HUD & Combat Craft

> **Kept for history.** The choices from this batch are in the game.

## Batch 08 Resolution (Archived)

- **Accepted & Productized (12):**
  - `P76` (`rollAxis=shoulder`)
  - `P77` (`rollTrace=clean`)
  - `P78` (`airAnchor=balanced`)
  - `P79` (`foeFollowThrough=guard_return`)
  - `P81` (`sparkTrails=silk`)
  - `P82` (`footPlumes=haze`)
  - `P83` (`contactLight=lens`)
  - `P84` (`landingCloud=split`)
  - `P85` (`fragmentFlight=shards`)
  - `P86` (`bodyFoley=cinema`)
  - `P87` (`steelFoley=ringing`)
  - `P88` (`floorFoley=grit`)
- **Rejected & Stripped (1):** `P80` (`specialMotion`).

All Batch 08 flags were removed from `src/systems/VisualFlags.ts` and moved to `RESOLVED_PITCHES`.

## Super Power-Up Mode (Baseline Upgrade)

- **How to activate:**
  - **Tap `Special` (`C` / `L` / `H` or Pad `Y`):** instant Quick Special (`1 pip = 40`).
  - **Hold `Special` (`220ms` at full 3 pips / 120, or 90 with Corvid Awakening):** charges with a tightening ring and launches **Super Power-Up Mode**.
  - **Chord shortcut:** `Special + Attack` triggers Super immediately at full meter.
- **What happens:**
  - World slow-motion (`0.20x` enemies, bikers, enemy projectiles, and parallax) while the casting hero and player projectiles run at `1.0x`.
  - Deep arena darkening veil (`0.74`), sliding cinema letterbox bars, 3-layer spotlight pillar, and 3 floor rings.
  - `460px` directional Starlight Mega-Beam with 5 traveling power rings and 3 multi-hit ticks, plus 7 piercing `star_comet` shots on Danny.
  - Upgraded **Encore Groove** (`+25%` damage, `+18%` tempo, minimum `+18 HP` rally heal, ground halo, silhouette afterimages, rising star motes, and `PWR` HUD glow).

## Active Batch 09 (`P89`–`P102`, 14 Pitches)

Open **Dev Studio** (`/studio/` -> **VISUAL PITCHES** -> **Batch 09**) to compare Before/After split wipes, audition `P100`, or click **PLAYTEST HERE** on any card.

| ID | Flag | Category | Variants (`off` / v1 / v2) |
| --- | --- | --- | --- |
| `P89` | `superCinema` | New Features | `off` (Balanced) / `time_eclipse` / `neon_overdrive` |
| `P90` | `superBlastStyle` | Combat Feel | `off` (Mega-Beam) / `prism_cannon` / `nova_storm` (Global) |
| `P91` | `superAuraStyle` | New Features | `off` (Halo & Echoes) / `star_sovereign` / `flame_stride` |
| `P92` | `superChargeCue` | Animation Craft | `off` (Ring) / `converge_ring` / `pillar_build` |
| `P93` | `throwImpactSpec` | Animation Craft | `off` / `bowling_shock` / `skid_furrow` |
| `P94` | `heroCapeFlow` | Animation Craft | `off` / `velocity_echo` / `hero_rim` |
| `P95` | `bossPhaseSurge` | Combat Feel | `off` / `wrath_pillar` / `crimson_shock` |
| `P96` | `weaponImpactBloom` | Combat Feel | `off` / `blade_flare` / `steel_sparks` |
| `P97` | `neonHorizonPulse` | Backgrounds & Pacing | `off` / `storefront_glow` / `skyline_strobe` |
| `P98` | `ambientStageLife` | Atmosphere | `off` / `city_drift` / `ember_motes` |
| `P99` | `finisherZoomCut` | Combat Feel | `off` / `snap_zoom` / `ko_freeze_cut` |
| `P100` | `superAudioDrama` | Combat SFX | `off` / `arena_drop` / `synth_surge` |
| `P101` | `enemyPowerDisplay` | UI & HUD | `off` (Bottom-Left) / `underfoot_clean` / `top_compact` |
| `P102` | `heroPowerHud` | UI & HUD | `off` (Thin Bar) / `power_gauge` (3-Cell) / `compact_crest` |
