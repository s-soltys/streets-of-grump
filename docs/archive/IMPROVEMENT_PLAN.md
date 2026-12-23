# Streets of Grump improvement plan

> **Kept for history.** This plan belongs to the audit of 20 December 2026. The agreed direction still holds, the open items may not. The current rules are in [`AGENTS.md`](../../AGENTS.md), [`TEMPLATES.md`](../TEMPLATES.md) and [`QUALITY_GATES.md`](../QUALITY_GATES.md).

Birthday Edition · Baseline `8e0ed9d` · 20 December 2026 · [Original audit and test evidence](GAME_AUDIT.md)

**Keep the campaign, dialogue, art, music, roster and stage order intact.** Make the game easier to read, make results trustworthy, then give players more reasons to use the moves already in the game. A returning player should still recognize the timing of the first combo, the rhythm of a swap and the payoff in Berlin.

## Agreed direction

- **Desktop couch co-op comes first.** Two gamepads and two people sharing one keyboard are the primary release setups.
- **Normal should be easy to finish.** Teach the basics quickly. Reward mastery through grades and Hard. Keep the current combat difficulty on Normal for the first playtest.
- **Both races are mandatory.** Rift Highway and Spire Ascent each require active steering to clear on both difficulties.
- **One team grade, individual scores.** Skill across the campaign determines the team's grade. Each player keeps their own points.

The steering targets, retry rules and grading weights below are proposed playtest settings. Keep refactors, defect fixes and balance changes independently reversible.

## Implementation progress

The first pass covers architecture, desktop co-op and score accounting. The original audit describes the game before these changes. See the [controls and verification guide](../../README.md#controls) for setup.

| Area | Implemented | Still to check or build |
|---|---|---|
| Verification · 01–03 | Portable audio and offline builds, a non-publishing `npm run verify` command, shared release checks and a browser test fixture with controlled time and input | Exercise CI on Linux and check the final release on target hardware. |
| Cabinet and input · 04–06, C1, C3 | MOVES suspends the game and preserves an existing pause. Pads claim the first free slot in join order. Keyboard sides are fixed. Either player can pause. A missing pad freezes play until reassigned. Held menu presses cannot consume a continue. | Check physical pad reconnects, simultaneous keys on a shared keyboard, fullscreen return and readability on a TV. Browser sizing covers 320×240, 480×360, portrait and desktop. |
| Shared camera · C2 | Frame both active players with a 24-pixel margin on each side, limiting separation to 432 pixels. Bring a trailing player into a fight gradually. Show player markers on overlap. | Playtest the limit during knockback and boss pans. Two W1-2 casters could retreat past opposite edges and stall the fight. In a shared view, ranged enemies now walk back into reach and must be visible to start casting. |
| Results · 07–08, part of A5 | Carry both score baselines through pre-boss scenes, pay a clear or escape once, and track best stage and combo for this run separately from lifetime records. | Track practice starts, continues, difficulty changes and the scripted U8 outcome before introducing the team grade. |
| Architecture · A1–A2, parts of A4, A6, A10 and A14 | Split settings validation, camera effects, transitions, cabinet controls, pause handling, input bindings, device ownership, route choices, brawler HUD data and popups. Use the actual meter cost for the ready mark. Enable unused-code checks. | Continue the scene splits as their mechanics change. Route selection still honors the old race flags. Studio, race schedules and the audio engine remain separate work. |

**Verified locally.** Nine unit tests and 17 Chromium tests pass. Both scripted Normal co-op runs reached the ending through all 11 stages using shared keys and simulated gamepads. The offline build booted without a network connection. The asset harness passed 172 checks with two expected exclusions, and all 21 tracks passed audio checks. Vite still warns about the size of the main bundle.

**Next gameplay work.** R1–R3 will make steering mandatory in both races. G1–G3 will replace the existing score thresholds with a shared skill grade while preserving individual points. The current campaign tests still hold Fire in the races. Keep that input as a failure case when adding steering. The present simulations verify progression and cannot establish how easy Normal feels to a new pair.

## Release order

| Order | Work | A player or developer can tell it worked when… |
|---|---|---|
| 1 | Reproduce the current game and repair verification (01–03) | A fresh checkout builds all three editions. Tests can replay the old failures. |
| 2 | Make desktop co-op dependable (04, 06, C1–C3) | Both players can join, choose heroes, identify themselves, pause, reconnect and finish the first stage on either primary setup. |
| 3 | Fix scoring and record one result per attempt (07–08, A5) | Boss scenes retain earlier points. Escape pays once. Each player can reconcile their own total. |
| 4 | Make steering a campaign objective (A4, A7–A8, R1–R3) | Both races require steering. A new pair can understand a miss and recover quickly. |
| 5 | Replace the run score threshold with a team grade (G1–G3) | The same performance earns the same grade with player slots reversed. The result screen explains what to improve. |
| 6 | Tune with couch playtests and complete compatibility checks (05, A10) | Newcomers finish Normal, practiced players can improve grades, and Hard rewards better execution. Check the handheld layout separately. |

## Desktop couch co-op

| ID | Proposed change | Acceptance check |
|---|---|---|
| C1 | On the existing character screen, let each player press a button to claim a pad or select shared keyboard. Display the assigned device and action labels beside each player. Keep assignments through scene changes. | Test two pads connected in either order, shared keyboard without a numpad, and a keyboard plus one pad. One press confirms only its owner. A conflicting hero pick is visible before lock-in. Nobody spawns as a surprise substitute. |
| C2 | Frame both active heroes before applying camera lead. Recenter first, then test a gentle limit on further separation if the pair cannot fit. Use distinct 1P and 2P markers during overlaps. | Walk apart in the first lock and final arena, swap to the same hero, get thrown toward an edge, then regroup. Both players remain identifiable and can act on visible threats. |
| C3 | Let either player pause and navigate help. On disconnect, pause the action, identify the missing player and let that player reconnect or switch to keyboard. Separate a downed player's rejoin action from pause. | Reconnect in a fight, at a race gate and on the results screen. No time, HP, score or gate progress is lost. No controller changes owner silently. Release held buttons before resuming. |

Test simultaneous diagonal movement, attack, jump and assist on a physical shared keyboard. Offer alternate bindings if the keyboard drops combinations. On a TV, verify that both players can read the smaller labels, distinguish their markers and see who gets a pickup without leaning forward.

## Making both races mandatory and approachable

**R1 · Campaign routing.** Keep the existing introductions and order. The Berlin exit leads to Rift Highway and then the world map. Crystal Airship leads to Spire Ascent and then the throne. Remove campaign bypasses in both the cutscene and stage router. Ignore old saved or URL values for `bonusRaceStage` and `bonusVerticalStage` in campaign mode. Retain Studio, Stage Select and boss shortcuts as clearly marked practice starts, isolated from campaign records.

**R2 · Steering objective.** Start with two sections before each boss, each offering two clearly signposted gates. On Normal, pass one gate in each section. On Hard, try three of four with at least one per section. Use existing ring and gate visuals with distinct arrows and a small shared progress display. The first section teaches the movement. The second asks the team to change direction. Keep the approach clear of mandatory jumps and banter.

| Stage | Steering to teach | First test |
|---|---|---|
| W2-R · Rift Highway | Move up and down across the road | Highlight a broad lane above the starting line, then a lower lane in the next section. Use the ring trail to preview the path. |
| W3-R · Spire Ascent | Move left and right across the shaft | Put a visible opening to one side, then across the center on the other side. Keep the warning clear of the HUD. |

Count a gate once when a rider steers into the marked path after the cue and crosses it. Accept early positioning during the warning. Test actual lateral travel under player control so drift, automatic movement, knockback, holding one direction or parking two riders in different lanes cannot complete the course. **Either rider could earn a gate for the team.** A stronger partner could help while a newer player learns. Both players keep their own pickup and combat points.

**R3 · Failure and recovery.** Check steering before the boss. On a miss, show which section needs another pass, demonstrate the direction and restart just that section after a short countdown. Restore both players' state and points from the section start. Preserve earlier successes and prevent repeated pickups from adding points twice. Normal retries cost no life. After repeated misses, widen the target or lengthen the cue while still requiring steering.

Both boss defeat and surviving to the time limit require completed steering sections. Route both outcomes through one completion check. Test idle, Fire only, constant direction, two parked riders, a missed gate, a late rejoin and a successful run. Only successful steering permits campaign progress. Keep the timed escape as a forgiving alternative to killing the boss once the driving objective is complete.

## One team grade with two scores

**G1 · Record performance.** Keep P1 and P2 point totals visible through results, game over, ending and cabinet history. Record stage performance once per successful attempt. Include both players' damage, knockouts and contributions. Retain participation before a knockout or disconnect. A reconnect keeps the same player's history. Solo uses the same rules with one participant.

**G2 · Prototype the grade.** Give each rated stage equal weight so a long or high-scoring stage cannot dominate. Start with eight graded brawls and two races. Mark the scripted U8 loss as a completed story event and exclude it from the average. Test these provisional weights using the existing encounters.

| Stage | 40 points | 40 points | 20 points |
|---|---|---|---|
| Brawl | Damage avoided across both teams relative to their combined starting maximum HP | Share of waves with a sustained combo or a successful counter, assist or juggle | Pace against a target specific to that stage |
| Race | Fraction of distinct marked gates passed | Hazard avoidance across participating riders | Effective boss damage before the finish |

Scale each component to its maximum and cap it there. Measure damage taken before healing, count a coordinated action once and set separate pace targets for solo and pairs. Keep grades independent of score pickups, point totals and the order of the players. Award the final letter only after the whole campaign. Show a provisional grade for partial runs. Set letter thresholds using playtests, with S achievable on Normal through consistently skillful play.

**G3 · Explain the result.** Show the team letter above two separate score rows, one strength and one concrete improvement such as “3 of 4 gates cleared”. A team earning 80 on each brawl and 90 in each race averages 82, regardless of who scored more points. Keep old records labelled as legacy scores. Never infer a partner's contribution from an old single-score entry.

Test that swapping P1 and P2 leaves the grade unchanged, that healing or rejoining cannot erase mistakes, and that someone who specializes in assists contributes to the grade. Verify that a high score by W1-2 cannot secure a final S.

## Engineering and defect fixes

Each row can be reviewed independently. S means a local change, M crosses a few modules, and L requires several small changes or playtesting. Sizes describe scope.

| ID | Scope | Deliverable | Acceptance check |
|---|---|---|---|
| 01 · S | Routine | Resolve paths from each tool, use temporary scratch space, fix the audio CLI contract, declare Python and FFmpeg prerequisites. Start with the exporter and audio audit. | From a checkout with spaces in its path, both documented commands run. The offline file opens with no network, Studio or embedded MP3s. |
| 02 · M | Routine | Add tests for route resolution, score snapshots, input edges, progress loading and meter costs. Add a headless game fixture with controlled time and input for integration tests. | Start all 11 stages. Capture the old flag behavior before R1. After R1 all four legacy flag combinations must lead through both races. Update the campaign driver to steer and retain Fire-only runs as failure tests. No test hooks ship in production. |
| 03 · S | Routine | Use one verification command in pull requests, Pages and the manual publisher. Build standalone before checking its size. Keep the web artifact separate so the second build cannot erase Studio. | Missing art, a failing audio check, an oversized export or a broken game route blocks release. Verification never publishes. |
| 04 · M | Fix | Isolate cabinet keyboard input from gameplay. Make MOVES suspend the active game and HUD together. Track who paused them. Restore focus, held-key state and audio on close. | Tab and Enter on CRT only change CRT. Open MOVES during a fight, race, pause and continue countdown. Wait five seconds. HP, positions, bullets, timers and cooldowns stay fixed. Closing from pause stays paused. Escape does one thing. |
| 05 · M | Fix | Add an edge-to-edge 4:3 cabinet layout at handheld sizes. Keep performance mode separate from display size. Retain desktop controls outside the game. | At 320×240 all four corners, HUD and feet are visible without scrolling or clicking FULL. At 1366×768 the footer fits. Verify 480×360, portrait, resize and fullscreen return. |
| 06 · M | Fix | Derive prompts from one action map keyed by player, assigned device, current mode and enabled mechanics. Use it for HUD, pickups, pause, help, title and footer. | P2 sees U/O and J where appropriate. P1 sees B for roll in shared keyboard play. A connected pad does not relabel the other player's keyboard. Classic specials report HP cost. |
| 07 · M | Fix | Give each player a stage score baseline that survives the pre-boss scene. Make victory, escape and record submission happen once per attempt. | A 2,000 + 500 point fixture records 2,500 before bonuses. A qualifying timed escape grants exactly 1,500 to each eligible player. Replaying a fade or skipping the tally cannot pay twice. |
| 08 · M | Fix | Collect best combo and stage grades for the current run. Label lifetime records separately. Use one result calculation across ending and game-over paths, ready for G1–G3. | A previous S cannot change a fresh run's best stage. A 15-hit combo survives swaps, cutscenes and later stages. Starting over clears it. A no-hit run has an honest empty state. |

**Dependencies.** Start 01 and 02 together. Use 02 to reproduce each defect before changing its behavior. Work on 04–06 can proceed independently from scoring. Combine 01 and 02 in 03. Keep the 07 and 08 fixes compatible with existing local records. Old records lack the inputs needed to recalculate them reliably. Do not silently rewrite or erase them.

## Architecture backlog

Preserve Phaser, TypeScript, Vite, existing scene keys, stage IDs, deep links, storage keys and offline support. Keep the scene in charge of Phaser objects. Put decisions that can run with just data and a clock into small functions. Extract one responsibility at a time behind the current public interface.

| Order | Change | Boundary and verification |
|---|---|---|
| A1 · S | Separate settings, effects and transitions | Move camera filters, wipes and scene handoff out of `SettingsStore`. Validate volume, booleans and difficulty on load. One audio adapter applies preferences. Test invalid storage, overrides, reset, interrupted fades and repeated transitions. |
| A2 · S | Clean up the app shell | Give cabinet listeners a disposer for reloads. Rename the master mute button to AUDIO. Add an unlock/retry state for audio, restore keyboard focus after every cabinet action and distinguish required load failures from optional art. |
| A3 · M | Split Studio by tab | Extract shared selection, asset paths, visibility and preview clock first. Then move Characters, Art, Jukebox, Story and Flags into separate modules. Defer expensive preview work until visible. Keep full asset accounting independent of which tab opened. Test tab changes, sandbox links, resize and keyboard controls. |
| A4 · M | Establish a campaign route table | Resolve the next destination from clear, story outcome or cutscene and launch mode. Keep effects such as unlocking a phase separate. Parse URL inputs once. Validate every destination, mandatory race, practice shortcut and terminal path. Preserve the current fallback for public links with a diagnostic in Studio. |
| A5 · M | Separate an attempt, a run and lifetime records | Keep the attempt baseline, pre-boss handoff and result in session state. Keep run highlights, start mode, difficulty history and continues in the run. Persist only the intended records. Model the U8 story outcome explicitly. Test restarts, cutscene skips, 2P knockouts and old saves. |
| A6 · M | Split the brawler scene | First extract HUD snapshot construction and popups. Then group biker, seagull and projectile lifecycles. Finally isolate continue and victory sequences. Keep movement, collision, hitstop and camera update order stable. Compare an identical input trace before and after each move. |
| A7 · M | Split the race scenes without merging the games | Reuse the existing race helpers. Extract the encounter clock, timer cleanup, pause, combo awards and completion state. Keep horizontal steering, vertical vaulting, warnings and bosses local. Compare first warning, pickup, boss entrance, escape and kill timings on both axes. |
| A8 · M | Give each race one schedule | Capture actual scene events including delayed groups, then move them to typed data consumed by runtime and Studio. Remove redundant timing data only after parity. Use the current live patterns as the reference. Verify all lane indices and event order. |
| A9 · M | Split the audio engine | Keep the public synth interface. Extract URL resolution, fetch/decode cache, transport and fades first, then mixer, sequencer and instrument families. Replace Studio's global fetch override with an injected asset base and source-status callback. Test failed fetch, late decode, track switching, mute, pause and offline playback. |
| A10 · M | Separate HUD responsibilities | Extract player panels, boss panel, contextual prompts and banner placement. Retain dirty updates. Derive the ready notch from the meter cost. Snapshot two players with weapons, a boss, alerts and a long name at native resolution. |
| A11 · M | Split ritual presentation | Separate rescue, council, ritual and completion from flock simulation and drawing. Give each phase ownership of its timers and tweens. Update the perch validator before moving its data. Test skip at each phase, exactly one blessing and one arrival in the dome. |
| A12 · L | Separate combat rules from presentation | Start with the three unarmed strikes as typed move data. Test startup, active windows, recovery, buffering, lane reach and damage. Then isolate attack selection, damage resolution and effects. Consolidate kill credit across melee, thrown weapons, specials, assists and environmental hits. |
| A13 · M | Reduce content and QA drift | Generate a small manifest from the typed catalog for asset checks, docs and Studio. Replace checks that parse source formatting incrementally. Split world definitions by world, separate runtime phase modifiers from Studio biographies, and move audio compositions by track family only after their checks read the manifest. |
| A14 · S | Make maintenance predictable | Align the package, title, setup guide, control tables and backlog with the actual release. Document which art tools need external source files. Remove the unused music helper, turn on unused checks, and keep the existing lockfile edit separate. |

Prioritize the remaining work on A4, A5, A7, A8 and A10 as the release reaches each feature. Later extractions should follow the next feature or recurring defect. A large file made mostly of authored notes or music data has lower priority than a smaller file that controls persistence and live gameplay together.

## Player experience and gameplay experiments

These are proposals for later playtests. Keep the current version as the comparison. Change one variable at a time in a local build. Use existing enemies, moves, rooms and dialogue.

| Area | First experiment | What would justify keeping it |
|---|---|---|
| First minute | Keep the quick start. Show a single prompt when it becomes useful, then retire it on success. Use the first rear attacker to teach back-hit or roll, and the first recoverable damage to teach swap. | New players can explain why they would swap and deliberately deal with pressure from behind by W1-2. Returning players can suppress hints. |
| Attack feedback | Show neutral special versus directional special on select and pause. Give a clear ready cue and different feedback for low meter, cooldown and an unavailable teammate. | Fewer repeated presses with no understood result. Players can use a defensive special to escape pressure. |
| Belt depth | Prototype a subtle contact-shadow alignment cue after repeated near misses. Keep hitboxes unchanged. Reuse the acceptance rules for pickup prompts and actions. | Players correct their lane without looking away from enemies. A pickup hint never promises a grab the action will refuse. |
| Tag strategy | Identify the next teammate and recoverable health with a small portrait or distinct shape. Show assist readiness separately from swap readiness. | Players make a voluntary tag before a KO and can distinguish swapping from calling an assist. |
| Co-op practice | Add a 2P option in Stage Select so pairs can rehearse any stage together. | Both players keep their device assignments and see the practice label. Practice leaves campaign records intact. |
| Rhythm | Change one existing W1-2 wave's timing or approach side, keeping enemies and HP fixed. Compare with the regular four-stop layout. | Testers remember a different encounter shape and still read where the next threat will come from. |
| Enemy pressure | In Hard, test a clearly telegraphed follow-up from one common heavy that rewards a dodge or counter. Preserve an opening for retaliation. Keep Normal unchanged. | A player can name the attack that hit them and demonstrate a counter on a second attempt. |
| U8 ambush | Keep the scripted outcome. Try a short holdout objective and a story-complete marker in place of a missing grade. Preserve the sanctuary reveal. | Players understand that play progressed and do not retry to chase an impossible kill or missing rank. |
| Race readability | During steering cues, delay nonessential banter and keep the opening clear of opaque banners. Use shapes as well as color to indicate the target. | Players can point to the route before reaching a gate and understand why the team passed or missed it. |
| Result screens | Separate stage points, bonuses, run total and personal best. Show one actionable reason for the grade. Call the brawler clock a time bonus if reaching zero remains harmless. | A player can explain their result, what the timer means and how to improve by one grade. |
| Accessibility | Offer reduced shake, flashes and zoom independent of performance mode. Add a scanline-free readability preset, hold-to-repeat as an opt-in, remapping with conflict checks, and shape cues alongside color. | A keyboard or pad user can get through the menus, read warnings and distinguish both players without relying on color. Test settings persistence and reset. |
| Pacing and replay | Offer retry from results and fast skip for previously seen scenes. Prototype a practice launch using the existing stage and boss routes with clearly labelled records. | A second attempt takes few inputs and leaves the campaign and cabinet scores intact. |
| Sound | Test lowering music briefly under a hazard cue, plus separate visual warnings for muted play. Preserve both mixes and the existing tracks. | A player can identify incoming danger with music on, and still react with all sound off. |

## Open design details for playtesting

| Decision | My starting recommendation | Trade-off |
|---|---|---|
| Can one rider carry the pair? | Let either rider qualify the team in each section. Track who contributed and show it on the results screen. | Requiring each rider to qualify encourages both to steer but risks frustrating a pair with different skill levels. |
| How should players share heroes? | Preserve distinct starting leads, show who claimed each hero and allow a player to undo a selection. | Duplicate leads would need clearer markers and readable silhouettes during overlaps. |
| What counts as a restart? | Restore the stage-entry snapshot including score and lives on retry. Keep an unrestricted practice path. | The current restart keeps accrued points and some damage. Changing this affects recovery and record comparability. |
| How much guidance? | Use contextual, dismissible instruction. Keep the ambush outcome and teach the objective without spoiling the twist. | A more cryptic cabinet style preserves discovery but leaves some rules invisible. |
| How should difficulty changes affect records? | Label runs that switch difficulty and keep separate Normal and Hard records. | A mid-run change lets a pair recover, but the result needs context for later comparisons. |

## Verification and stopping points

- **Per change** run typecheck, unit tests and the affected scene or build checks. Record input order and timings for behavior-preserving changes. Test initial press, hold and release across pause, hitstop, a lost window focus and a controller disconnect.
- **Before release** complete the 11-stage route on Normal and Hard. Verify all four old flag combinations still require both races. Exercise two pads, shared keyboard, scripted loss, boss return, continue, restart, ending, persistence and offline boot. Check cold and warm starts, audio fallback and missing assets. Compare the same camera and HUD on desktop, at 480×360 and at 320×240.
- **For performance work** measure cold time to title, first responsive frame, peak decoded audio bytes, frame-time percentiles and scene/listener counts over ten restarts. Profile busy co-op, the sanctuary and both bosses on target hardware. Keep the existing texture and export size limits.
- **For balance work** first watch a new pair on gamepads and another on a shared keyboard, then a solo player and an experienced pair on Hard. Record missed prompts, voluntary tags, avoidable hits, steering retries, stage length, continues and grades. Ask players to explain each missed gate and how they could raise their team grade. Tune cues and retry length first if either race blocks newcomers.
- **Defer** a fixed-step conversion, broad object pooling, world streaming, texture atlases, new shaders, an audio worklet, a roaming boss, new heroes and additional worlds. Revisit individual optimizations when traces show a bottleneck. Keep new content outside this release.
