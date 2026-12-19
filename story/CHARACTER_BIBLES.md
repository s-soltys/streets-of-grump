# Streets of Grump — Character Design & Consistency Bibles

This document locks the canonical visual briefings, color palettes, target sprite heights, and sheet layouts for every hero, boss, NPC, enemy, and biker in **Streets of Grump: Rage of the Realms**. Always anchor future art and sprite generations to these exact descriptions so characters remain consistent across iterations.

## Sheet & Frame Contracts

| Category | Cell Size | Layout | Foot Anchor Y | Target Idle Height | Background Key |
|---|---|---|---|---|---|
| Playable Hero | `80×80` | `8×2` (16 poses: Sheet A rows 0–7, Sheet B rows 8–15) | `76` | `57–60 px` | `#FF00FF` flat magenta |
| Standard Enemy | `80×80` | `4×2` (8 poses) | `76` | `54–62 px` | `#FF00FF` flat magenta |
| Boss / Mini-Boss | `96×96` | `4×2` (8 poses) | `92` | `68–82 px` | `#FF00FF` flat magenta |
| Biker / Mount | `96×80` | `4×1` (4 poses from `2×2` grid) | `76` | `58–60 px` | `#FF00FF` flat magenta |
| Portrait | `48×48` | Single bevel-framed bust (`hud-*` at `24×24`) | — | — | Stage/accent backdrop |

**Hero 16-Pose Index Contract:** `0` idle, `1` walk1, `2` walk2, `3` walk3, `4` jump, `5` jump_kick, `6` hurt, `7` knockdown, `8` jab1, `9` jab2, `10` finisher, `11` blitz, `12` special_def, `13` special_off, `14` throw, `15` victory.

**Enemy/Boss 8-Pose Index Contract:** `0` idle, `1` walk1, `2` walk2, `3` walk3, `4` attack1, `5` attack2/guard, `6` hurt, `7` knockdown.

---

## Playable Heroes (Bound by the Strange Force)

### 1. Danny Sexbang (`hero-danny`)
- **Role:** Glam Rock Brawler (Balanced / Starlight specials)
- **Target Height:** `58 px` (`80×80`, `footAnchorY: 76`)
- **Palette:** Royal Blue `#2563EB` / `#3FA9F5`, Gold `#FACC15`, Crimson `#DC2626`, Hair `#4A2B18`, Skin `#F2BE96`
- **Canonical Visual Brief:** Tall, lanky glam-rock hero with big curly dark-brown hair, bright confident smile, royal-blue spandex jumpsuit featuring a bold gold six-pointed Star of David chest emblem, crimson scarf/cape fluttering behind, red fingerless gloves and matching headband/belt, energetic heroic pose.
- **Prompt Anchor:** `"16-bit Sega Genesis arcade pixel art sprite, tall charismatic glam-rock hero with big curly dark-brown hair, royal-blue spandex bodysuit with gold six-pointed star chest emblem, flowing crimson cape, red gloves and belt, crisp dark indigo outline, zero text"`
- **Corvid Awakened Visual:** Pulsing violet-gold rune ring under boots, 3 orbiting obsidian-violet/gold feathers, radiant violet-cyan surge on finishers/specials.

### 2. Ninja Brian (`hero-brian`)
- **Role:** Silent Ph.D Assassin (Speed / Technique / Death Glare)
- **Target Height:** `57 px` (`80×80`, `footAnchorY: 76`)
- **Palette:** Matte Obsidian `#1A1D29`, Charcoal Slate `#343A4E`, Crimson Sash `#E63946`, Steel Kunai `#CBD5E1`, Cold Stare White `#F8FAFC`
- **Canonical Visual Brief:** Sleek ninja draped head-to-toe in matte-black cloth hood, mask, and gi with subtle slate highlights so folds read clearly against dark alleys; bright crimson waist sash and forearm wraps; ONLY his unblinking, intensely glaring eyes are visible. Deadpan posture, zero grin.
- **Prompt Anchor:** `"16-bit Sega Genesis arcade pixel art sprite, sleek matte-black hooded ninja assassin with crimson waist sash and forearm wraps, face completely masked except intense unblinking glaring white eyes, crisp slate highlights, dark outline, zero text"`
- **Corvid Awakened Visual:** Violet-gold ring beneath feet; his silent stare harmonizes directly with the Elder Corvid.

### 3. Arin Hanson (`hero-arin`)
- **Role:** Video Game Boy (Heavy Power / Grump Rage / Chin Shockwave)
- **Target Height:** `60 px` (`80×80`, `footAnchorY: 76`)
- **Palette:** Dark Charcoal Hoodie `#2B2D3A`, Grump Amber `#F59E0B`, Brown Hair `#523420`, Iconic Blonde Streak `#FDE047`, Denim `#364B6B`
- **Canonical Visual Brief:** Stocky determined brawler with long messy dark-brown hair sporting his signature bright blonde streak on the front side lock, scruffy goatee, intense slightly grumpy furrowed brow and determined chin-forward stance, dark hoodie/jacket with amber Grump trim, rolled cuffs, sturdy boots.
- **Prompt Anchor:** `"16-bit Sega Genesis arcade pixel art sprite, stocky determined arcade brawler with long messy brown hair and bright blonde front highlight streak, scruffy goatee, dark charcoal hoodie with amber accents, dark jeans and boots, fierce chin-forward grin, zero text"`
- **Corvid Awakened Visual:** Violet-gold rune ring + orbiting feathers amplifying Grump Rage and Chin Shockwave.

### 4–6. Future Character Slots (`slot4`, `slot5`, `slot6`)
- Reserved for future birthday-pack additions. Drop each new hero directly into `ROSTER_SLOTS` using the `80×80` 16-frame sheet contract, `portrait-<id>.png`, `hud-<id>.png`, and `WEAPON_SOCKETS`. All future heroes **automatically** inherit the `corvid_awakening` visual aura and dynamic `CorvidRitualScene` rescue/ritual positioning.

---

## Corvid Sanctuary Council (Berlin Arc Allies)

### Elder Corvid — The Raven Oracle (`portrait-corvid_elder`, `corvid.png`, `corvid-fx.png`)
- **Role:** Spiritual-yet-cheesy guardian of the Berlin Corvid Sanctuary
- **Palette:** Midnight Black `#0E111D`, Iridescent Indigo `#312E81`, Violet Sheen `#A855F7`, Golden Eye/Charm `#FACC15`, Silver Crescent `#CBD5E1`
- **Canonical Visual Brief:** Majestic oversized European raven with glossy midnight-black plumage shimmering iridescent violet-blue under moonlight, sharp slate-charcoal beak, wise glowing golden eyes, and a delicate silver crescent charm at its breast. Surrounded by Berlin crows, hooded crows, and ravens perched on brick archways and an ancient oak.
- **Prompt Anchor:** `"16-bit Sega Genesis pixel art majestic raven oracle, glossy black feathers with iridescent violet-blue wing sheen, wise glowing golden eyes, ornate silver crescent charm at throat, moonlit violet twilight glow, zero text"`

---

## World 2: Berlin Antagonists (EMPHASIZED BAKI ART STYLE)

### Baki Hanma (`boss-baki`)
- **Role:** World 2 Mid-Arc Rigged Ambush (`w2-2`) & World 2 Primary Boss (`w2-3` Underground Dome)
- **Target Height:** `74 px` (`96×96`, `footAnchorY: 92`)
- **Palette:** Sun-tanned Muscle Skin `#D99164` / `#9E5636`, Chestnut Spiky Hair `#5B321C`, Crimson Trunks `#DC2626`, White Wrist/Ankle Tape `#F1F5F9`, Ink Hatch `#180E10`
- **Canonical Visual Brief (Baki Manga Style!):** Compact, insanely shredded martial-arts prodigy rendered with unmistakable *Baki the Grappler* aesthetic: heavy black ink crosshatching, exaggerated striated muscle bundles and subtle vascular veins across shoulders/abs/quads, spiky chestnut-brown hair swept forward slightly, intense almond eyes and fearless cocky grin, bright crimson fighting trunks, white athletic tape on wrists and ankles, barefoot low-gravity Cockroach Dash stance.
- **Prompt Anchor:** `"16-bit Sega Mega Drive arcade pixel art strongly inspired by Baki the Grappler manga art style, ultra-shredded muscular young martial artist with heavy black ink crosshatching and visible veins, spiky chestnut-brown hair, crimson fighting shorts, white wrist and ankle tape, cocky fearless grin, zero text"`

### Yujiro Hanma — "The Ogre" (`boss-yujiro`)
- **Role:** Surprise Mid-Boss Jump-In Partner (`w2-3`, enters when Baki hits ~38% HP)
- **Target Height:** `82 px` (`96×96`, `footAnchorY: 92`) — towering over heroes and Baki!
- **Palette:** Bronze-Red Ogre Skin `#CE7B54` / `#8A3D24`, Wild Crimson Hair `#B91C1C` / `#EF4444`, Black Martial Gi `#14141C`, Gold Belt `#EAB308`, Demon Crimson Aura `#991B1B`
- **Canonical Visual Brief (Baki Manga Style!):** Monstrously towering pinnacle-of-strength silhouette drawn with raw *Baki the Grappler* intensity: absurdly wide V-tapered torso, bulging crosshatched traps/pecs/forearms covered in vascular ridges, wild flowing crimson-red mane sweeping dramatically backward, open torn black kung-fu shirt revealing his sculpted chest & Demon Back contours, loose black trousers with dark slippers, deeply shadowed sinister brows and mocking aristocratic sneer.
- **Prompt Anchor:** `"16-bit Sega Mega Drive arcade pixel art strongly inspired by Baki the Grappler manga art style, towering monstrously muscular martial arts master with wild flowing crimson-red hair, extreme ink crosshatching and bulging veins, torn open black kung-fu shirt showing sculpted torso, loose black pants, sinister mocking sneer, zero text"`

### Sven Gatekeeper (`boss-sven`)
- **Role:** World 2 Stage 1 Mini-Boss (`w2-1` Kotti & Späti Night, guarding access to the U8 line)
- **Target Height:** `74 px` (`96×96`, `footAnchorY: 92`)
- **Canonical Visual Brief:** Stoic heavily tattooed Berlin techno bouncer in black tactical jacket, silver facial piercings, stern beard, deadpan arms-crossed refusal (*"Heute leider nicht."*).

---

## World 1 (Glasgow) & World 3 (Fantasy Realm) Antagonists

- **Auld Jock (`miniboss-jock`, `68 px` in `96×96`):** Burly Barras market bruiser in flat cap and heavy vintage jacket.
- **Lord Conehead McGrump (`boss-conehead`, `78 px` in `96×96`):** Enchanted Glasgow Duke of Wellington-inspired armored colossus crowned with an iconic orange-and-white traffic cone.
- **Empress J.K. Scowling (`boss-jk`, `74 px` in `96×96`):** Final villain of World 3; ornate violet-black robes, dramatic scowl, levitating cursed quill firing Retcon Bolts and summoning Retcon Meteors in Phase 2.
- **Standard Grunts (`80×80`, 8 poses):** `enemy-corner` (`57 px`), `enemy-subcrawl` (`56 px`), `enemy-artgoth` (`58 px`), `enemy-docker` (`62 px`), `enemy-spati` (`57 px`), `enemy-raver` (`57 px`), `enemy-darknut` (`62 px`), `enemy-blackmage` (`54 px`).
- **Mounted Rushers (`96×80`, 4 poses):** `biker-glasgow` (e-bike delivery rider, `58 px`), `biker-berlin` (Vespa scooter rider, `58 px`), `biker-fantasy` (armored war-boar charger, `60 px`).
