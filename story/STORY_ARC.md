# Streets of Grump: Rage of the Realms — Story Arc & Gameplay Phase Tracker

This living document organizes the evolving story arc, how each narrative node mutates gameplay mechanics, and structured slots for future characters and arcs.

## Core Premise — `bound_by_force`
A strange cosmic binding force has fused **Danny Sexbang**, **Ninja Brian**, and **Arin Hanson** (plus future allies in Slots `#4–#6`) into a single tag-swappable fighting unit. At any moment, one fighter takes the stage while the remaining teammates recover slowly in the shared bond — enabling instant tag-in warp bursts.

Each world features its own local ruler or antagonist blocking the path forward, leading toward the final mastermind **Empress J.K. Scowling** in the Fantasy Realm.

---

## World 1: Glasgow — *Escape the Lockdown*
- **Theme:** Rainy neon streets, Clockwork Orange Subcrawl, Finnieston Dockyard rift.
- **Primary Antagonist:** **Lord Conehead McGrump** (enforcing Scowling's grey retcon barrier so nobody leaves Glasgow).
- **Nodes:**
  - `glasgow_binding` (`w1-1` **Sauchiehall & Barras**): The strangely bound trio wakes up under grey Glasgow rain and fights past Four Corners punks, Govan Dockers, e-bike riders, and mid-boss **Auld Jock**.
  - `glasgow_subcrawl` (`w1-2` **Clockwork Subcrawl**): Orange subway sprint featuring West End Goths and a cheeky food-stealing seagull.
  - `glasgow_dockyard` (`w1-3` **Clyde Dockyard**): Showdown against **Lord Conehead McGrump** to crack open the portal toward Berlin.

---

## World 2: Berlin — *The Hanma Trap & Corvid Awakening*
- **Theme:** Neon Kreuzberg nights, U8 Express tunnel ambush, moonlit **Corvid Sanctuary**, brutalist **Underground Fight Dome**.
- **World Antagonists:** **Sven Gatekeeper** (mini-boss, `w2-1`), **Baki Hanma** (main antagonist, `w2-2` ambush + `w2-3` boss), and **Yujiro Hanma "The Ogre"** (surprise mid-fight jump-in partner, `w2-3`).
- **Nodes:**
  1. `berlin_kotti_sven` (`w2-1` **Kotti & Späti Night**): The trio lands in Kreuzberg looking for a way to break Scowling's trace. **Sven Gatekeeper** guards the U8 subway entrance (*"Heute leider nicht."*) as the stage's mini-boss.
  2. `berlin_u8_ambush` (`w2-2` **U8 Express Tunnel** — *Scripted Defeat!*): After clearing the tunnel rush, **Baki Hanma** steps onto the tracks. This rigged clash **cannot** be won — Baki stops at a floor of `42%` HP and overwhelms the hero(es) safely down to `1 HP` (zero lives lost, no Continue screen), transitioning straight into the rescue sequence!
  3. `berlin_corvid_ritual` (**Corvid Sanctuary Awakening** — `CorvidRitualScene`):
     - **Phase A — Team Rally:** Whoever wasn't controlled in the ambush (benched/non-player teammate(s)) dashes in to catch and rally the fallen hero(es). Dynamically supports any roster size as new characters arrive!
     - **Phase B — Corvid Council:** The whole party enters a moonlit Berlin rooftop courtyard occupied by ravens, crows, and the **Elder Corvid**. Spiritual-yet-cheesy dialogue follows (Danny loves how metal/wholesome it is, Arin thinks a raven holds a 40-year grudge against him, Ninja Brian shares a telepathic nod).
     - **Phase C — Ritual & Permanent Power-Up:** Animated arcane circle & swirling raven flock permanently unlock the **`corvid_awakening`** gameplay phase across all heroes:
       - Persistent violet-gold ground rune ring & 3 orbiting spectral feathers around EVERY hero sprite
       - **+15% attack damage**
       - **+12% move speed**
       - **-25% Special HP cost**
       - **Faster tag-swap cooldown** (`1500ms → 1100ms`)
       - **Corvid Surge:** Combo finishers & offensive specials launch a piercing iridescent spectral raven (`corvid_swoop`)!
  4. `berlin_dome_hanmas` (`w2-3` **Underground Fight Dome** — *Rematch + Yujiro Jump-In*):
     - Empowered by the crows, the party challenges **Baki Hanma** inside Berlin's Underground Dome.
     - When Baki drops to **40% HP**, **Yujiro Hanma ("The Ogre")** crashes down from above! The track switches to `yujiro_ogre` and BOTH Hanmas fight the party together.
     - **Cheesy Post-Fight Exit (`berlin_hanma_exit`):** Once both are defeated, Baki and Yujiro brush themselves off completely unbothered, insisting *"We were just training! Just pretending to hold back! You'd never have a real chance against the Hanmas!"* while the deadpan Baki Narrator pontificates about "imaginary crow-fu" before they leap out through the dome roof — unlocking `hanma_respect`.

---

## World 3: Fantasy Realm — *Empress J.K. Scowling*
- **Theme:** Zelda-inspired Emerald Ruins, Final Fantasy-inspired Crystal Airship, Retcon Spire Throne.
- **Primary Antagonist:** **Empress J.K. Scowling** (2-phase final boss with Retcon Meteors & spread bolts).
- **Nodes:**
  - `fantasy_ruins` (`w3-1` **Emerald Ruins**): Clay pots, Hero's Sword, blocking Rupee Darknuts, war-boars.
  - `fantasy_airship` (`w3-2` **Crystal Airship**): Buster Blade, Retcon Black Mages, Air Captain.
  - `fantasy_spire` (`w3-3` **Retcon Spire Throne**): Final 2-phase battle against Empress J.K. Scowling → **Birthday Victory Ending!**

---

## Active Gameplay Phases (`StoryPhaseId`)

| Phase ID | Unlocked By | Mechanics & Visuals |
|---|---|---|
| `bound_by_force` | Game Start (`w1-1`) | 3-hero instant tag-swap, bench gray-health regen, tag-in burst attack |
| `corvid_awakening` | `berlin_corvid_ritual` (also auto-on via Stage Select at `w2-3`/`w3-*`) | `+15% DMG`, `+12% SPD`, `-25% SP Cost`, `1100ms` Swap CD, persistent Corvid Aura, piercing spectral raven on Finishers & Off-Specials, `CORVID` HUD badge |
| `hanma_respect` | `berlin_dome_hanmas` (`w2-3` clear) | `+5% DMG` stacked milestone bonus & future combo hook slot |

---

## Future Arc Ideas & Slot Log
*Use the `/studio/` **Story Arc & Phases** notebook to draft new nodes, then paste exported Markdown here.*

- **Future Hero #4–#6:** Plug new playable characters into `ROSTER_SLOTS`, add their brief to `CHARACTER_BIBLES.md`, and choose where their recruitment node lives.
- **World 1 Boss Polish Idea:** Expand Glasgow's origin cutscene to show *how* the strange binding force first snapped the party together.
- **World 3 Mid-Arc Hook Idea:** Add a Corvid-blessing reaction line when J.K. Scowling tries to retcon the Berlin feathers out of the sky.
