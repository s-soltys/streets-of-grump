# How the characters look

Visual briefs and palettes for heroes, bosses and enemies. Use them for every new picture. What the owner has said about them is in [`docs/TASTE.md`](../docs/TASTE.md), the story rules are in [`STORY_ARC.md`](STORY_ARC.md), and sheet sizes and frame layouts are in [`docs/TEMPLATES.md`](../docs/TEMPLATES.md) and `src/data/spriteFrames.ts`.

## Style of every picture

- Crisp modern-retro 32-bit arcade pixel art, like *Streets of Rage 4*, *Metal Slug* or Capcom's CPS-3 games: four or five shades per colour, expressive faces, worn materials.
- Outlines are dark and tinted with the colour next to them. No flat black outlines and no flat, simple shapes.
- Sources are drawn on one flat key colour, magenta or green, whichever the character does not wear.
- For a new pose, give the model one single idle picture and the portrait. A whole sheet as reference is copied as it is.

## Heroes

### 1. Danny Sexbang (`hero-danny`)
- **Role:** Glam rock brawler, balanced
- **Height:** about 88 px
- **Palette:** Royal Blue `#2563EB` / `#3FA9F5`, Gold `#FACC15`, Crimson `#DC2626`, Hair `#4A2B18`, Skin `#F2BE96`, Sel-Out Midnight Cobalt `#14244C`
- **Canonical Visual Brief:** Tall, lanky glam-rock hero with big curly dark-brown afro hair, bright confident grin, royal-blue spandex bodysuit with bold gold six-pointed Star of David chest emblem, crimson briefs & flowing crimson cape, gold belt, gold wrist cuffs, and gold boots.
- **Prompt Anchor:** `"Modern-retro 32-bit arcade pixel art sprite, tall lanky glam-rock hero with big curly dark-brown afro hair, bright confident smile, royal-blue spandex bodysuit with gold six-pointed star chest emblem, red briefs, gold belt, gold wrist cuffs and gold boots, flowing crimson cape, crisp hue-tinted dark outlines, zero text"`

### 2. Ninja Brian (`hero-brian`)
- **Role:** Silent Ph.D. Assassin (Speed / Technique / Death Glare)
- **Height:** about 86 px
- **Palette:** Matte Obsidian `#1A1D29`, Charcoal Slate `#343A4E`, Crimson Neck Scarf `#E63946`, Steel Kunai `#CBD5E1`, Cold Stare White `#F8FAFC`, Sel-Out Slate Navy `#181C2E`
- **Canonical Visual Brief:** Sleek ninja draped head-to-toe in matte dark-charcoal cloth hood, mask, and gi with crisp cool-slate fold highlights so silhouettes pop against dark Glasgow/Berlin alleys; crimson red neck scarf with two fluttering rear tails; dark waist belt, wrapped forearms/shins, dark tabi shoes with red sole trim; ONLY his unblinking, intensely glaring eyes are visible. Deadpan posture, zero grin.
- **Prompt Anchor:** `"Modern-retro 32-bit arcade pixel art sprite, sleek matte-charcoal hooded ninja assassin with crimson neck scarf and fluttering tails, dark wrapped forearms and shins, tabi shoes with red trim, face completely masked except intense unblinking glaring eyes, crisp slate highlights, dark slate-indigo outline, zero text"`

### 3. Arin Hanson (`hero-arin`)
- **Role:** Heavyweight Grump (Heavy Power / Grump Rage / Chin Shockwave)
- **Height:** about 91 px
- **Palette:** Burgundy/Maroon Hoodie `#8E2434` / `#5C1420`, Black Tee `#1C1D24`, Blue Denim `#2D4A78`, Brown Hair `#523420`, Signature Blonde Streak `#FDE047`, Red-White Sneakers `#DC2626` / `#F8FAFC`, Sel-Out Deep Wine `#33101E`
- **Canonical Visual Brief:** Enormously muscular heavyweight, neck as wide as his head and massive bare arms, with messy dark-brown hair sporting his iconic bright blonde front highlight streak, scruffy dark beard & goatee, intense furrowed grumpy brow and determined chin-forward stance, **burgundy/maroon hoodie with the sleeves torn off, worn open over a tight black t-shirt**, dark blue jeans, and red-and-white low-top canvas sneakers.
- **Prompt Anchor:** `"Modern-retro 32-bit arcade pixel art sprite, enormously muscular arcade heavyweight with messy dark-brown hair and bright blonde front highlight streak, scruffy dark beard and goatee, sleeveless torn burgundy hoodie over tight black t-shirt, massive bare arms, dark blue jeans, red-and-white canvas sneakers, furrowed grumpy brow, crisp hue-tinted dark outlines, zero text"`

### 4. Jimothy (`hero-jimothy`)
- **Role:** Just a raccoon (sturdy, strong, short reach / Bin Lid / Bowling Ball / The Big Roll)
- **Height:** about 57 px, his back reaches the waist of the men
- **Canonical Visual Brief:** The real raccoon from Seattle with a very short spine. Always on four legs, round high back, ringed tail, dark mask. A weapon goes into one front paw. The shape of his body never changes. Rolled up as a ball is the only exception. No clothes, no party hat, no human gestures.
- **How he is made:** `tools/build_jimothy.py` builds every frame from one body and four legs. Never redraw him standing up or as a person.
- **Voice:** none. His lines are short actions between asterisks. The joke is what he eats, steals and ignores, never how he is built.

## The crows

### Elder Corvid — The Raven Oracle
- **Role:** Spiritual-yet-cheesy guardian of the Berlin Corvid Sanctuary
- **Palette:** Midnight Black `#0E111D`, Iridescent Indigo `#312E81`, Violet Sheen `#A855F7`, Golden Eye/Charm `#FACC15`, Silver Crescent `#CBD5E1`
- **Canonical Visual Brief:** Majestic oversized European raven with glossy midnight-black plumage shimmering iridescent violet-blue under moonlight, sharp slate-charcoal beak, wise glowing golden eyes, and a delicate silver crescent charm at its breast.

## Berlin bosses

### Baki Hanma (`boss-baki`)
- **Role:** Unwinnable U8 fight (`w1-3`) and rematch at Kottbusser Tor (`w1-4`)
- **Height:** about 102 px, broader and denser than the heroes, still dwarfed by his father
- **Palette:** Sun-tanned Muscle Skin `#D99164` / `#9E5636`, Chestnut Spiky Hair `#5B321C`, Crimson Trunks `#DC2626`, White Wrist/Ankle Tape `#F1F5F9`, Ink Hatch `#180E10`
- **Canonical Visual Brief (Baki Manga Style!):** Compact, insanely shredded martial-arts prodigy rendered with unmistakable *Baki the Grappler* aesthetic: heavy black ink crosshatching, exaggerated striated muscle bundles and subtle vascular veins across shoulders/abs/quads, spiky chestnut-brown hair swept forward slightly, intense almond eyes and fearless cocky grin, bright crimson fighting trunks, white athletic tape on wrists and ankles, barefoot low-gravity Cockroach Dash stance.

### Yujiro Hanma — "The Ogre" (`boss-yujiro`)
- **Role:** Arrives at Kottbusser Tor (`w1-4`) when Baki hits ~40% HP. His jacket tears off for good when he powers up (`boss-yujiro-bare`)
- **Height:** about 136 px, one and a half times as tall as a hero
- **Palette:** Bronze-Red Ogre Skin `#CE7B54` / `#8A3D24`, Wild Crimson Hair `#B91C1C` / `#EF4444`, Black Martial Gi `#14141C`, Gold Belt `#EAB308`, Demon Crimson Aura `#991B1B`
- **Canonical Visual Brief (Baki Manga Style!):** Monstrously towering pinnacle-of-strength silhouette drawn with raw *Baki the Grappler* intensity: absurdly wide V-tapered torso, bulging crosshatched traps/pecs/forearms covered in vascular ridges, wild flowing crimson-red mane sweeping dramatically backward, open torn black kung-fu shirt revealing his sculpted chest & Demon Back contours, loose black trousers with dark slippers, deeply shadowed sinister brows and mocking aristocratic sneer.

### Sven Gatekeeper (`boss-sven`)
- **Role:** Door of the club (`w1-2`). German only
- **Height:** about 120 px, a wall of muscle
- **Canonical Visual Brief:** Stoic heavily tattooed Berlin techno bouncer in black tactical jacket, silver facial piercings, stern beard, deadpan arms-crossed refusal (*"Heute leider nicht."*).

## Other bosses

- **The Duke (`boss-duke-horse`, then `boss-duke`):** a living 19th century bronze statue with sabre and medals, serious in every pose, an ordinary orange-and-white traffic cone on his head. The cone is never mentioned in text.
- **J.K. Rowling (`boss-jk`):** a normal-looking woman in a tailored navy coat with a purple quill, no taller than a person. She turns into **Rowling Uncut** (`boss-jk-beast`), a many-headed mass still wearing the coat. Her last form is **The Epilogue** (`boss-jk-head`): one giant head in a hole in the deck, with a brick-square chin that stretches on a bellows of manuscript pages (`chin-parts`). Keep the chin angular.
- **Auld Jock (`miniboss-jock`):** burly Barras market bruiser in flat cap and heavy vintage jacket.
- **Leeroy Jenkins, Ugly Sonic, The Tutorial, the Necromancer, the Samurai Abstinence Patrol, the Kraken and the Laser Dinosaur:** the exact descriptions they were drawn from are in `assets-src/sprites/cast/prompts.json`. What must not change about them is in the rules of [`STORY_ARC.md`](STORY_ARC.md).

## Enemies

Every enemy drawn for the Birthday Heist has its description in `assets-src/sprites/cast/prompts.json`. The older ones:

- `enemy-docker`: broad-shouldered Clyde shipyard bruiser.
- `enemy-darknut`: armoured emerald-and-steel temple guardian with a shield.
- `biker-glasgow`: e-bike delivery rider. `biker-berlin`: Vespa rider. `biker-fantasy`: armoured war-boar charger.
- `enemy-corner`, `enemy-subcrawl`, `enemy-artgoth`, `enemy-spati`, `enemy-raver` and `enemy-blackmage` have no written brief. Use their sheets as reference.
