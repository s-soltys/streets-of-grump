# Streets of Grump — Character Design, Size-Class & Animation Bibles (v1.2 Modern-Retro)

This document locks the canonical visual briefings, color palettes, unified `480×360` Entity Size-Class contracts, 32-frame Hero animation layouts, and AI generation/extraction templates for every hero, boss, NPC, enemy, and biker in **Streets of Grump: The Birthday Heist**. Always anchor future art and sprite generations to these exact specs (and pass canonical single-pose references via `ImagePaths`) so characters remain 100% tonally and visually cohesive across waves.

---

## Global v1.2 Modern-Retro Style Rules

- **Canvas & Resolution:** `480×360` internal 4:3 arcade canvas (`1.5×` of classic `320×240`), `walkMinY = 222 .. walkMaxY = 338` (`218..342` in Fight Dome / Throne arenas).
- **Art Style Anchor:** Crisp modern-retro 32-bit arcade pixel art (*Streets of Rage 4* / *Metal Slug* / *Capcom CPS-3* aesthetic) with rich 4–5 stop shading ramps, expressive faces, weathered material textures, and **selective hue-tinted dark outlines ("sel-out")** — NEVER harsh flat `#000000` "concrete" contours and NEVER flat procedural MS-Paint shapes!
- **Color Richness:** Extracted sprite sheets use unified **128-color** modern-retro palettes (portraits use **144-color** palettes). Classic 9-bit Sega Genesis VDP quantization (9-BIT VDP in the options) is applied non-destructively at runtime via WebGL shader.
- **Extraction Pipeline (`tools/extract_ai_sprites.py` v2.0):** Connected-component pose segmentation (zero cell-boundary limb slicing), HSV+distance `#FF00FF` chroma keying + 3-ring magenta un-matting, 1px pre-scale thick-ink thinning, `LANCZOS` resampling, crisp `alpha >= 155` cutoff, and selective hue-tinted contour pass.
- **Zero-Limp Walk Generation Rule:** Never pass an existing `4×2` grid sheet as `ImagePaths` when generating new walk poses (diffusion models copy the old grid verbatim). Always pass a **single cropped idle sprite** + `portrait_*` + a color-coded mannequin pose guide (`pose_guide_walk_a.png` / `pose_guide_walk_b.png`) to generate Half-Cycle A (`0..3`, near leg forward / near arm back) and Half-Cycle B (`4..7`, far leg forward / near arm forward) cleanly.

---

## Unified Sheet, Size-Class & Frame Contracts (`src/data/entitySizes.ts`, `src/data/spriteFrames.ts`)

| Category / `sizeClass` | Cell Size | Layout | Foot Anchor Y | Target Idle Height | Shadow (`W×H`) | Background Key |
|---|---|---|---|---|---|---|
| **Playable Hero (`standard`)** | `120×120` | `8×4` (32 frames: `960×480`) | `114` | `86–91 px` | `38×10` | `#FF00FF` flat magenta |
| **Standard Enemy (`standard`)** | `120×120` | `4×2` (8 poses: `480×240`) | `114` | `82–87 px` | `38×10` | `#FF00FF` flat magenta |
| **Heavy / Mini-Boss (`heavy`)** | `144×144` | `4×2` (8f: `576×288`) or `4×4` (16f Boss: `576×576`) | `136` | `98–106 px` | `50×13` | `#FF00FF` flat magenta |
| **Large Boss (`large_boss`)** | `160×160` | `4×4` (16f Extended Boss: `640×640`; `4×2` 8f fallback) | `152` | `120–136 px` | `64×16` | `#FF00FF` flat magenta |
| **Colossus Template (`colossus`)** | `208×208` | `4×2` (8f: `832×416`) or `4×4` (16f Boss: `832×832`) | `198` | `160–186 px` | `96×22` | `#FF00FF` flat magenta |
| **Biker / Mount (`biker`)** | `144×120` | `4×1` (4 poses: `576×120`) | `114` | `88–92 px` | `48×12` | `#FF00FF` flat magenta |
| **Portrait (`portrait-*`)** | `96×96` | Single bevel-framed bust (`hud-*` at `36×36`) | — | — | — | Stage/accent backdrop |
| **Animated Portrait (All 9 Speakers)** | `96×96` | `3×1` (`288×96`: `0` neutral, `1` blink/talk, `2` shout/roar/fury) | — | — | — | Stage/accent backdrop |

### Hero 32-Frame Index Contract (`HERO_SHEET` `8×4` @ `120×120`, `footAnchorY: 114`)
- **Row 0 (`0..7`) — 8-Frame True Opposite-Stride Walk Cycle** (contact stride `~36–40 px` calibrated 1:1 to `strideCyclePx = 70–84 px`):
  - `0` Contact-A (near leg heel strike fwd, far leg back, near arm back) · `1` Down-A · `2` Passing-A · `3` Up-A
  - `4` Contact-B (**opposite stride:** far leg heel strike fwd, near leg back, near arm fwd) · `5` Down-B · `6` Passing-B · `7` Up-B
- **Row 1 (`8..15`) — Breathing Idle, Jump & Utility:**
  - `8` `idle_0`, `9` `idle_inhale`, `10` `idle_exhale`, `11` `jump_rise`, `12` `jump_fall`, `13` `jump_kick`, `14` `pickup` (kneeling reach), `15` `hurt`
- **Row 2 (`16..23`) — Multi-Frame Combos & Weapon Combat 2.0:**
  - `16` `attack_windup`, `17` `jab1`, `18` `jab2`, `19` `heavy_windup`, `20` `finisher`, `21` `blitz`, `22` `weapon_windup` (raised over-shoulder empty fist), `23` `weapon_cleave` (extended forward slash empty fist)
- **Row 3 (`24..31`) — Specials, Grapple, Knockdown, Victory & Reserve:**
  - `24` `special_def`, `25` `special_off`, `26` `grapple`/`throw`, `27` `knockdown`, `28` `victory`, `29..31` reserved for future expansion

### Enemy 8-Pose Contract (`ENEMY_FRAMES` `4×2`) & Extended Boss 16-Frame Contract (`BOSS_EXTENDED_FRAMES` `4×4`, Wave 3)
- **8-Pose Standard / Miniboss (`4×2`):** `0` idle, `1` walk1, `2` walk2, `3` walk3, `4` attack1, `5` attack2/guard, `6` hurt, `7` knockdown.
- **16-Frame Extended Boss (`4×4`, `tools/extract_boss_walks.py`):** Auto-detected by `BootScene` (`frameTotal - 1 >= 16`) and `/studio/` (`naturalHeight >= frameHeight * 4`) for the main bosses (`boss-sven`, `boss-baki`, `boss-yujiro`, `boss-jk`):
  - **Rows 0–1 (`0..7`):** Preserved verbatim from the 8-pose contract (`0` idle, `4` attack1, `5` attack2, `6` hurt, `7` knockdown).
  - **Row 2 (`8..13`):** **6-frame true opposite-stride walk cycle** (`walk` @ `10 fps`, dynamically velocity-coupled to `strideCyclePx` in `EnemyEntity` for zero foot-skating).
  - **Row 3 (`14..15`):** `14` **bespoke Guard stance** (`guardFrame: 14`), `15` **dramatic Battle Roar / Power-Up** (`playRoar()` on boss intro flourish, Poise Counter bursts, J.K. Phase 2, and Yujiro `OGRE UNLEASHED!`).

---

## Playable Heroes (Bound by the Strange Force)

### 1. Danny Sexbang (`hero-danny`)
- **Role:** Glam Rock Brawler (Balanced / Starlight specials)
- **Size Class & Height:** `standard` (`120×120`, `footAnchorY: 114`), Target Idle Height **`88 px`** (`strideCyclePx: 76`)
- **Palette:** Royal Blue `#2563EB` / `#3FA9F5`, Gold `#FACC15`, Crimson `#DC2626`, Hair `#4A2B18`, Skin `#F2BE96`, Sel-Out Midnight Cobalt `#14244C`
- **Canonical Visual Brief:** Tall, lanky glam-rock hero with big curly dark-brown afro hair, bright confident grin, royal-blue spandex bodysuit with bold gold six-pointed Star of David chest emblem, crimson briefs & flowing crimson cape, gold belt, gold wrist cuffs, and gold boots.
- **Prompt Anchor:** `"Modern-retro 32-bit arcade pixel art sprite, tall lanky glam-rock hero with big curly dark-brown afro hair, bright confident smile, royal-blue spandex bodysuit with gold six-pointed star chest emblem, red briefs, gold belt, gold wrist cuffs and gold boots, flowing crimson cape, crisp hue-tinted dark outlines, zero text"`
- **Animated Portrait (`portrait-danny-anim.png`):** `0` bright confident smile, `1` warm squinting laugh/talk, `2` golden-sparkle heroic rock battle roar.
- **Corvid Awakened Visual:** Pulsing violet-gold rune ring under boots, 3 orbiting obsidian-violet/gold feathers, radiant violet-cyan surge on finishers/specials.

### 2. Ninja Brian (`hero-brian`)
- **Role:** Silent Ph.D. Assassin (Speed / Technique / Death Glare)
- **Size Class & Height:** `standard` (`120×120`, `footAnchorY: 114`), Target Idle Height **`86 px`** (`strideCyclePx: 84`)
- **Palette:** Matte Obsidian `#1A1D29`, Charcoal Slate `#343A4E`, Crimson Neck Scarf `#E63946`, Steel Kunai `#CBD5E1`, Cold Stare White `#F8FAFC`, Sel-Out Slate Navy `#181C2E`
- **Canonical Visual Brief:** Sleek ninja draped head-to-toe in matte dark-charcoal cloth hood, mask, and gi with crisp cool-slate fold highlights so silhouettes pop against dark Glasgow/Berlin alleys; crimson red neck scarf with two fluttering rear tails; dark waist belt, wrapped forearms/shins, dark tabi shoes with red sole trim; ONLY his unblinking, intensely glaring eyes are visible. Deadpan posture, zero grin.
- **Prompt Anchor:** `"Modern-retro 32-bit arcade pixel art sprite, sleek matte-charcoal hooded ninja assassin with crimson neck scarf and fluttering tails, dark wrapped forearms and shins, tabi shoes with red trim, face completely masked except intense unblinking glaring eyes, crisp slate highlights, dark slate-indigo outline, zero text"`
- **Animated Portrait (`portrait-brian-anim.png`):** `0` cold unblinking stare, `1` narrowed judgmental brow, `2` glowing crimson Death Glare eyes with red rim light.
- **Corvid Awakened Visual:** Violet-gold ring beneath feet; his silent stare harmonizes directly with the Elder Corvid.

### 3. Arin Hanson (`hero-arin`)
- **Role:** Heavyweight Grump (Heavy Power / Grump Rage / Chin Shockwave)
- **Size Class & Height:** `standard` (`120×120`, `footAnchorY: 114`), Target Idle Height **`91 px`** (`strideCyclePx: 70`)
- **Palette:** Burgundy/Maroon Hoodie `#8E2434` / `#5C1420`, Black Tee `#1C1D24`, Blue Denim `#2D4A78`, Brown Hair `#523420`, Signature Blonde Streak `#FDE047`, Red-White Sneakers `#DC2626` / `#F8FAFC`, Sel-Out Deep Wine `#33101E`
- **Canonical Visual Brief *(December 2026: way more muscle)*:** Enormously muscular heavyweight, neck as wide as his head and massive bare arms, with messy dark-brown hair sporting his iconic bright blonde front highlight streak, scruffy dark beard & goatee, intense furrowed grumpy brow and determined chin-forward stance, **burgundy/maroon hoodie with the sleeves torn off, worn open over a tight black t-shirt**, dark blue jeans, and red-and-white low-top canvas sneakers.
- **Prompt Anchor:** `"Modern-retro 32-bit arcade pixel art sprite, enormously muscular arcade heavyweight with messy dark-brown hair and bright blonde front highlight streak, scruffy dark beard and goatee, sleeveless torn burgundy hoodie over tight black t-shirt, massive bare arms, dark blue jeans, red-and-white canvas sneakers, furrowed grumpy brow, crisp hue-tinted dark outlines, zero text"`
- **Animated Portrait (`portrait-arin-anim.png`):** `0` closed-mouth grumpy scowl, `1` mid-rant grumbling talk, `2` furious flame roar.
- **Corvid Awakened Visual:** Violet-gold rune ring + orbiting feathers amplifying Grump Rage and Chin Shockwave.

### 4. Jimothy (`hero-jimothy`)
- **Role:** Just a raccoon (sturdy, strong, short reach / Bin Lid / Bowling Ball / The Big Roll)
- **Size Class & Height:** `standard` cell (`120×120`, `footAnchorY: 114`), Target Height **`57 px`** (`strideCyclePx: 45`): his back reaches the waist of the men
- **Canonical Visual Brief:** The real raccoon from Seattle with a very short spine. Always on four legs, round high back, ringed tail, dark mask. A weapon goes into one front paw. The shape of his body never changes. Rolled up as a ball is the only exception. No clothes, no party hat, no human gestures.
- **How he is made:** `tools/build_jimothy.py` builds every frame from one body and four legs. Never redraw him standing up or as a person.
- **Voice:** none. His lines are short actions between asterisks. The joke is what he eats, steals and ignores, never how he is built.

### 5–6. Future Character Slots (`slot5`, `slot6`): Drop-In Template
1. Generate canonical `portrait_<id>` (`1:1`), `portrait_<id>_anim` (`16:9` 3×1), `sprite_<id>_a` & `sprite_<id>_b` (`16:9` 4×2), `sprite_<id>_actions` (`16:9` 4×2), plus `sprite_<id>_walk_a` & `sprite_<id>_walk_b` (`16:9` 1×4 using `pose_guide_walk_{a,b}.png`).
2. Add 1 line to `HERO_SPECS` in `tools/extract_ai_sprites.py` and run `python3 tools/extract_ai_sprites.py` (automatically extracts `960×480` sheet, `96×96`/`36×36`/`288×96` portraits, and auto-measures `WEAPON_SOCKETS`!).
3. Register the hero in `ROSTER_SLOTS` (`src/data/characters.ts`) and a brief in `src/studio/cast.ts`. Tag-swap, Weapon Combat 2.0, Corvid Awakening aura, and `CorvidRitualScene` positioning work automatically!

---

## Corvid Sanctuary Council (Berlin Arc Allies)

### Elder Corvid — The Raven Oracle (`portrait-corvid_elder`, `portrait-corvid-elder-anim`, `corvid.png`, `corvid-fx.png`)
- **Role:** Spiritual-yet-cheesy guardian of the Berlin Corvid Sanctuary
- **Assets:** `portrait-corvid_elder.png` (`96×96`), `portrait-corvid-elder-anim.png` (`288×96`, `3×1`: `0` stoic oracle, `1` speaking beak, `2` glowing golden-violet prophecy eyes), `hud-corvid_elder.png` (`36×36`), `corvid.png` (`48×36` × 4), `corvid-fx.png` (`36×36` × 4)
- **Palette:** Midnight Black `#0E111D`, Iridescent Indigo `#312E81`, Violet Sheen `#A855F7`, Golden Eye/Charm `#FACC15`, Silver Crescent `#CBD5E1`
- **Canonical Visual Brief:** Majestic oversized European raven with glossy midnight-black plumage shimmering iridescent violet-blue under moonlight, sharp slate-charcoal beak, wise glowing golden eyes, and a delicate silver crescent charm at its breast.

---

## World 1: Berlin Antagonists (EMPHASIZED BAKI ART STYLE)

### Baki Hanma (`boss-baki`)
- **Role:** Unwinnable U8 fight (`w1-3`) and rematch at Kottbusser Tor (`w1-4`)
- **Size Class & Sheet:** `heavy` (`144×144`, `4×4` 16-frame `576×576`, `footAnchorY: 136`), Target Idle Height **`102 px`** (compact hyper-shredded powerhouse — noticeably broader & denser than heroes while still dwarfed by his father Yujiro!); `8..13` 6f athletic walk, `14` tight peek-a-boo boxing Guard, `15` Demon-Brain crouching battle flex Roar; `portrait-boss-baki-anim.png` (`288×96`).
- **Palette:** Sun-tanned Muscle Skin `#D99164` / `#9E5636`, Chestnut Spiky Hair `#5B321C`, Crimson Trunks `#DC2626`, White Wrist/Ankle Tape `#F1F5F9`, Ink Hatch `#180E10`
- **Canonical Visual Brief (Baki Manga Style!):** Compact, insanely shredded martial-arts prodigy rendered with unmistakable *Baki the Grappler* aesthetic: heavy black ink crosshatching, exaggerated striated muscle bundles and subtle vascular veins across shoulders/abs/quads, spiky chestnut-brown hair swept forward slightly, intense almond eyes and fearless cocky grin, bright crimson fighting trunks, white athletic tape on wrists and ankles, barefoot low-gravity Cockroach Dash stance.

### Yujiro Hanma — "The Ogre" (`boss-yujiro`)
- **Role:** Arrives at Kottbusser Tor (`w1-4`) when Baki hits ~40% HP. His jacket tears off for good when he powers up (`boss-yujiro-bare`)
- **Size Class & Sheet:** `large_boss` (`160×160`, `4×4` 16-frame `640×640`, `footAnchorY: 152`), Target Idle Height **`136 px`** (**1.55× hero height** — visibly towering monster!); `8..13` 6f towering Ogre stride, `14` arrogant hand-in-pocket one-hand palm Deflect, `15` shirtless Demon-Back flex Roar; `portrait-boss-yujiro-anim.png` (`288×96`).
- **Palette:** Bronze-Red Ogre Skin `#CE7B54` / `#8A3D24`, Wild Crimson Hair `#B91C1C` / `#EF4444`, Black Martial Gi `#14141C`, Gold Belt `#EAB308`, Demon Crimson Aura `#991B1B`
- **Canonical Visual Brief (Baki Manga Style!):** Monstrously towering pinnacle-of-strength silhouette drawn with raw *Baki the Grappler* intensity: absurdly wide V-tapered torso, bulging crosshatched traps/pecs/forearms covered in vascular ridges, wild flowing crimson-red mane sweeping dramatically backward, open torn black kung-fu shirt revealing his sculpted chest & Demon Back contours, loose black trousers with dark slippers, deeply shadowed sinister brows and mocking aristocratic sneer.

### Sven Gatekeeper (`boss-sven`)
- **Role:** Door of the club (`w1-2`). German only
- **Size Class & Sheet:** `large_boss` (`160×160`, `4×4` 16-frame `640×640`, `footAnchorY: 152`), Target Idle Height **`120 px`** (imposing wall-of-muscle club bouncer!); `8..13` 6f heavy bouncer stomp, `14` crossed tattooed-forearm immovable Block, `15` menacing velvet-rope accusing Point; `portrait-boss-sven-anim.png` (`288×96`).
- **Canonical Visual Brief:** Stoic heavily tattooed Berlin techno bouncer in black tactical jacket, silver facial piercings, stern beard, deadpan arms-crossed refusal (*"Heute leider nicht."*).

---

## Other Bosses, Enemies & Future Giant Boss Templates

- **Large Bosses (`large_boss`, `160×160`, `4×4` 16-frame `640×640`, `footAnchorY: 152`):**
  - **The Duke (`boss-duke-horse`, then `boss-duke`, `118 px`):** a living 19th century bronze statue with sabre and medals, serious in every pose, an ordinary orange-and-white traffic cone on his head. The cone is never mentioned in text.
  - **J.K. Rowling (`boss-jk`, `122 px`):** a normal-looking woman in a tailored navy coat with a purple quill. Mutates into **Rowling Uncut** (`boss-jk-beast`, `colossus`): a many-headed mass, still wearing the coat. Last form **The Epilogue** (`boss-jk-head`, `colossus`): one giant head in a hole in the deck, brick-square chin that stretches on a bellows of manuscript pages (`chin-parts`). Keep the chin angular.
- **Heavy Bruisers & Mini-Bosses (`heavy`, `144×144`, `footAnchorY: 136`):**
  - **Auld Jock (`miniboss-jock`, `106 px`, `4×2` 8-pose):** Burly Barras market bruiser in flat cap and heavy vintage jacket.
  - **Rupee Darknut (`enemy-darknut`, `100 px`, `4×2` 8-pose):** Armored emerald-and-steel temple guardian with shield block.
  - **Govan Docker (`enemy-docker`, `98 px`, `4×2` 8-pose):** Broad-shouldered Clyde shipyard bruiser.
- **Standard Grunts (`standard`, `120×120`, `footAnchorY: 114`, 8 poses):**
  - `enemy-corner` (`86 px`), `enemy-subcrawl` (`85 px`), `enemy-artgoth` (`87 px`), `enemy-spati` (`86 px`), `enemy-raver` (`86 px`), `enemy-blackmage` (`82 px`).
- **Mounted Rushers (`biker`, `144×120`, `footAnchorY: 114`, 4 poses):**
  - `biker-glasgow` (`88 px`, e-bike delivery rider), `biker-berlin` (`88 px`, Vespa scooter rider), `biker-fantasy` (`92 px`, armored war-boar charger).
- **Future Giant / Colossus Boss Template (`colossus`, `208×208`, `footAnchorY: 198`, `160–186 px`):**
  - Generate an 8-pose `4×2` `#FF00FF` sheet (`sprite_boss_<id>`) — or extend to `4×4` 16 frames (`832×832`) via `tools/extract_boss_walks.py` — plus `portrait_boss_<id>` (`1:1`) and optional `portrait-boss-<id>-anim.png` (`288×96`).
  - Add 1 entry to `ENEMY_SPECS` in `tools/extract_ai_sprites.py` with `size_class="colossus"` and target height `160–186`.
  - Add 1 entry to `ENEMY_DEFS` (`src/data/enemies.ts`) with `sizeClass: 'colossus'` (and `guardFrame: 14` if `4×4`). `BootScene`, `EnemyEntity`, `CombatSystem`, shadows, super-armor, hurtboxes, and slam shockwaves automatically scale with zero engine code edits!
