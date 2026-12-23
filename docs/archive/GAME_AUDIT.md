# Streets of Grump · Birthday Edition audit

> **Kept for history.** This audit describes the build of 20 December 2026. The cast, the stages and many of the findings have changed since then. The current rules are in [`AGENTS.md`](../../AGENTS.md), [`TEMPLATES.md`](../TEMPLATES.md) and [`QUALITY_GATES.md`](../QUALITY_GATES.md).

20 December 2026 · `main` at `8e0ed9d` · [Implementation plan and decisions](IMPROVEMENT_PLAN.md)

**After the audit** the agreed direction was to prioritize desktop couch co-op, keep Normal approachable, require steering in both campaign races and award a shared skill grade alongside individual scores. The findings below describe the audited build. See the [release order](IMPROVEMENT_PLAN.md#release-order) for the proposed changes.

**My assessment** — The game already has enough material for a distinctive, complete arcade adventure. The strongest idea is a three-person team that can swap, recover and help mid-fight. The biggest missed opportunity is how little the game asks players to learn about that team. The best next release would make combat choices legible, co-op dependable and results worth chasing. Keep the story, music, art and cast.

## What works

- **Personality and pace.** The rainy title street, expressive portraits, Glasgow props, Berlin rescue, vertical ascent and birthday payoff give the game a clear identity. The sanctuary changes both the story and how the team plays. Swaps speed up from 1,500 to 1,100 ms, and a special costs 75 instead of 100 meter. Preserve that payoff.
- **Combat depth.** Directional specials, a defensive escape from light hitstun, hitstop input buffering, back attacks, rolls, assists, grapples and wall follow-ups already support different styles. The three basic strike strings total 49, 45 and 61 base damage for Danny, Brian and Arin. Their walk speeds differ, too. There is room to teach these distinctions before adding more moves.
- **Presentation.** The pixel art stays coherent across the cabinet, character select and gameplay. The first stage has clear silhouettes, grounded shadows and a legible play area at desktop size. The HUD has useful separate health, bench and assist information. The busiest moments need better prioritization.
- **Production foundations.** Shared weapon transforms, portrait behavior, a stage router, race helpers, an asset harness and live Studio previews are worth retaining. The web and offline audio strategies serve different devices well. All six automated campaign runs reached the ending.

## Findings to address first

The table distinguishes browser observations, controlled fixtures and code review. Each source reference is relative to the audited revision. Plan IDs link the finding to a proposed change.

| Priority | Finding and evidence | Action |
|---|---|---|
| High | **Reading MOVES can cost a life.** In W1-1 the dialog suppressed input while HP fell from 110 to 100 and the timer from 96 to 92. Ordinary pause worked. See [dialog input](../../src/systems/InputManager.ts#L311) and [cabinet](../../src/main.ts#L144). | 04. Suspend the game and HUD until help closes, preserving any earlier pause. |
| High | **One keypress can operate two interfaces.** Pressing Tab and Enter on the title screen turned CRT off and entered character select. Enter on the mute button also paused W1-1. The button says SFX but changes the [master gain](../../src/audio/fmSynth.ts#L1349). | 04 and A2. Route a press to the focused control or the game exclusively. Test Enter and Space on every cabinet button and return focus deliberately. |
| High on handheld | **The 320×240 playfield is cropped.** With Pi mode on, the 320×240 canvas sat inside a roughly 175×131 box with hidden overflow. The header alone used 106 px. The hero and HUD were missing from the visible crop. See [CSS](../../src/styles/main.css#L145) and [minimum canvas size](../../src/main.ts#L51). | 05. Give the game the full small display. Validate on a device before claiming Pi performance. |
| High | **Co-op gives incorrect instructions.** P2's HUD showed Q/E, the pickup offered Z and pause suggested Shift to roll. On a shared keyboard those are P1 actions or P2 swap. P2 uses U/Shift, O, J and N respectively for swap, assist, attack and roll. See [bindings](../../src/systems/InputManager.ts#L379), [HUD](../../src/scenes/HudScene.ts#L601) and [pickup](../../src/entities/Pickup.ts#L101). | 06. Resolve the relevant player's binding for each prompt. Show Backspace as P2 Start. |
| High | **Co-op can hide or replace a hero.** Walking apart in the first lock put P2's center 42 px beyond the left edge. Both players could also lock Danny, after which P2 spawned as Brian. See [camera bounds](../../src/systems/CameraDirector.ts#L194) and [launch selection](../../src/scenes/CharacterSelectScene.ts#L480). | Keep both positions in view where possible. Show a selection conflict before confirmation. Playtest a tether and decide whether duplicate leads should be allowed. |
| High | **A cutscene can reset the stage's score baseline.** In a controlled W1-3 attempt, 2,000 points before the boss plus 500 after became 500 stage points before bonuses. The run correctly retained 2,500. With bonuses the stage record was 7,740 against a run total of 9,740. See [initialization](../../src/scenes/StageScene.ts#L294), [carryover](../../src/scenes/StageScene.ts#L883) and [tally](../../src/scenes/StageScene.ts#L1777). | 07. Preserve the baseline across the four graded pre-boss transitions. Treat U8 separately. |
| High | **Both timed escapes can award 1,500 twice.** On fresh idle starts, the race score snapshot and pre-tally run score differed by exactly 1,500 in both modes. With a shortened timer and award logging, each issued two calls for the same escape. See [highway](../../src/scenes/HorizontalRaceScene.ts#L2090), [ascent](../../src/scenes/VerticalRaceScene.ts#L1931) and [fade completion](../../src/systems/SettingsStore.ts#L344). | 07. Mark the result settled before any side effects. Keep that state until shutdown, including the frame when the fade ends. |
| High for releases | **The documented release checks cannot run as written here.** The exporter and audio audit point at a developer's Linux home. The audio CLI rejects the documented `--all` option. The [Pages workflow](../../.github/workflows/deploy-pages.yml#L27) checks types and builds the web app. The [manual publisher](../../tools/publish_pages.sh#L9) builds and force-pushes an artifact without the full checks. | 01–03. Share one reproducible verification path. Keep publishing a separate explicit action and retain a way to restore a previous artifact. |
| Medium | **The ending combines three different measures.** It reads a max combo that no code writes. Its best stage grade starts at the overall run grade and then includes lifetime records. A test ending with zero run points and an earlier A showed C overall, stage A and combo `--`. See [ending](../../src/scenes/EndingScene.ts#L245) and [combo updates](../../src/scenes/StageScene.ts#L469). | 08. Keep a typed per-run summary. Use lifetime records only when clearly labelled. |

## Gameplay and player decisions

### The easiest tactic competes with the best mechanic

The solo test driver aligned with the nearest opponent, walked into range and tapped basic attack. It held Fire in races and skipped dialogue. Normal and Hard both reached the ending without needing the fallback for a stalled fight or a continue. Automatic KO swaps still brought teammates into play. The driver had exact coordinates, so this tests what the rules reward. It cannot tell us how hard the game feels to a newcomer.

The mechanics I would teach are **neutral special versus directional special**, **swap to heal** and **assist without changing hero**. A bench member can recover up to 45% of damage taken, capped at 30% of max HP, at 1.8 HP per second. That makes swapping early meaningful. Show the next hero and recoverable amount when the player first takes a significant hit. The current two opening tip strips teach button names, and character select names moves without showing what triggers each one.

### Stage variety is mostly in enemies and scenery

There are nine brawler stages, two race stages and 32 brawler waves. All nine start their first lock at x=480. Six use exactly 480, 1,400, 2,320 and 3,240. Normal arenas are usually 600 px wide. The player can learn this rhythm quickly. Keep the first stage's predictability. Test one change of rhythm in W1-2 using the existing cast and compare it with the original before touching later worlds.

Hard increases enemy HP by 25% and raises the solo melee attacker cap from two to three. It also changes some enemy timings. Test whether players read those attacks before increasing pressure further. W2-3 already has an interesting handoff when a second boss joins at 40% HP. Make sure both threat directions stay visible through the entrance, armor warnings and quips.

### Races work as breaks, with little distinction for mastery

In real-time Chromium, starting directly with Danny on Normal gave the following results. Each cell represents one run per stage. Fixed-step input simulations separately reproduced the grades.

| Input | Rift Highway | Spire Ascent |
|---|---|---|
| No input | B, timed escape | B, timed escape |
| Hold Fire only | S, about 49 seconds to results | S, about 42 seconds to results |

The current race outcomes give players little reason to steer. Require successful steering before either a boss kill or a timed escape can advance the campaign. Show the goal before the action starts. On both openings the control strip, direction prompt, banter, meters and first collectible can compete at once.

### Records need a clear meaning

- **Run grade.** The default simulation had 69,880 points after W1-2 and ended at 368,580. S starts at 50,000 and the cabinet's top seed is 45,000. All four route variants passed S by stage two. Awarding an extra life every 30,000 points also warrants observation. Keep raw points, then tune grades and lives independently from human playtests.
- **Two players.** Stage points use the higher player's delta, HP grading uses P1's team, and both players receive the same bonus. Run ranking selects the higher total. The agreed replacement is a shared skill grade across stages with separate individual scores.
- **Second attempts.** In a restart fixture, 2,000 points stayed on the run while 50 HP became 77 and the stage timer reset. Repeating the opening can accumulate points. Difficulty can change mid-stage, and the final record uses the current setting. Stage Select and sandbox launches use the same record path. Define which attempts count before changing scoring.
- **Timed play and story.** The brawler clock ticks every 1.3 seconds and play continued at zero in a 137-second idle test. U8's ambush has a 42% boss HP floor, an early defeat trigger and a 13.5-second fallback. Its ritual bypasses the normal tally. The default 11-stage run stored ten graded clears. Label the timer's purpose and distinguish a completed story event from an unplayed stage.
- **Continuity.** The cartridge persists records and highest world. The active party, running score and current checkpoint live in memory. Stage Select is open but starts in solo mode. A stage-boundary resume could help interrupted couch sessions if that fits the intended arcade format.

## Engineering and production

The 59 TypeScript files under `src` contain 52,849 lines. The main risk is duplicated behavior. These are the boundaries I would tackle first.

| Area | Evidence | Practical consequence |
|---|---|---|
| Races | [Highway](../../src/scenes/HorizontalRaceScene.ts#L1050) and [Ascent](../../src/scenes/VerticalRaceScene.ts#L986) total 7,412 lines. [World data](../../src/data/worlds.ts#L566) describes the opening ring arc at 3 s with three rings. Runtime schedules the warning at 2 s for four. | Editing the apparent level data may leave play unchanged. Preserve real schedules in tests before consolidating them. Both escape bugs illustrate the cost of duplicate logic. |
| Brawler | The 2,222-line stage coordinates progression, hazards, input, scoring, effects, HUD and camera. Combat decisions also span the controller, entity and combat system. | Moving code blindly can change attack priority or timing. Extract presentation and lifetime management first. |
| Studio | [Studio](../../src/studio/studio.ts#L5282) is 5,292 lines. It initializes all tabs and [replaces global fetch](../../src/studio/studio.ts#L4374) for audio. The Characters tab measured 1,346 px wide at a 1,080 px viewport. | Split by tab, constrain wide previews locally, and expose the actual playback source. Retain the shared weapon solver and preview shortcuts. |
| Audio | The [4,920-line synth](../../src/audio/fmSynth.ts#L1395) combines streaming, caching, mixing, scheduling and instrument synthesis. One decoded stereo title track at 48 kHz occupied 12.06 MiB of sample data. | A single track exceeded the documented two-track estimate of under 9 MB. Budget using sample frames × channels × 4 bytes. Measure peaks during prefetch and fades. |
| Build and tests | The Python checks inspect pixels, audio and source text, including specific paths for the ritual, boot and music data. No checked-in gameplay test suite was found. | Move the relevant checks with each extraction. A file split that breaks the parser or silently skips validation is unfinished. |
| Maintenance | The README and package still say v1.2, the game says v3.0, and the committed lockfile says 1.0.0. Fourteen Python tools contain machine-specific paths. Some backlog proposals already exist in part. | Document the actual controls, stage count, default meter, release command and supported setups. Reconcile package metadata separately from the local lockfile edit. |

## Verification record

I tested an isolated archive of the pulled commit with the installed dependencies. Browser checks used locally built assets in headless Chromium and temporary instrumentation to observe scene state. The campaign driver stepped Phaser at 60 Hz with rendered frames skipped, read enemy positions and supplied input. It used the real combat and routing logic. The controlled score and restart fixtures deliberately set up specific states. They are separate from campaign scores.

| Check | Result |
|---|---|
| TypeScript and web | Typecheck, game + Studio build and the production Vite build passed. A second clean archive with `npm ci` also passed typecheck and `build:prod`. Production JS was 2,838 kB minified, 663 kB gzip. Vite warned about chunk size. Optional unused checks flagged only `restBar`. |
| Offline | Stock `npm run build:standalone` failed in Python. Redirecting the exporter root in a temporary copy produced a 14.03 MiB file with 117 embedded assets and no MP3s. It reached character select over `file:`. |
| Assets | With an offline export present, the strict harness passed 160 checks with zero failures or warnings and two intentional skips. Those cover the vertical road validated elsewhere and story data excluded from the ASCII scan. Without the export it still passed, with 159 checks and three skips. 115 active PNGs total 59.35 MB estimated RGBA versus a 64 MB warning and 72 MB limit. This is a texture estimate. |
| Audio | With the root and scratch paths redirected and the unsupported argument omitted, symbolic and acoustic checks passed for all 21 tracks, 6.03 MiB total. The Studio jukebox loaded and decoded the title MP3. |
| Game | All 11 stage starts, five boss shortcuts, ritual, opening, menu navigation, two-player keyboard, controls, pause/resume across all three modes, results, ending and all Studio tabs were exercised. |
| Campaign | Normal with both races, neither, only highway and only ascent reached the ending. Hard solo and Normal co-op with both races also completed. Results vary with random behavior. Test scripts ran in temporary storage outside the repository. |

**Limits.** Physical Pi and controller tests, Safari, human playtests, subjective listening and a live deployment check remain outstanding. Use the timing samples to design playtests. Final balance and performance targets need separate validation.
