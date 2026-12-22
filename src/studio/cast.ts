import { ENEMY_DEFS } from '../data/enemies';
import type { StoryPhaseId } from '../data/storyArc';
import { ALL_STAGES } from '../data/worlds';
import type { EnemyType, EntitySizeClass } from '../types/game';

/** The campaign as the Story tab shows it. Stage data itself lives in src/data/worlds.ts. */
export interface StoryNodeDef {
  id: string;
  stageId?: string;
  order: number;
  title: string;
  subtitle: string;
  antagonist: string;
  summary: string;
  unlocksPhase?: StoryPhaseId;
  gameplayImpact: string;
  accentColor: string;
  studioLaunchQuery?: string;
  status: 'implemented' | 'planned';
}

export interface CharacterBrief {
  id: string;
  name: string;
  category: 'hero' | 'boss' | 'enemy' | 'biker' | 'npc';
  roleLabel: string;
  worldTag: string;
  textureKey: string;
  sizeClass?: EntitySizeClass;
  targetHeightPx: number;
  paletteHex: string[];
  appearanceBrief: string;
  promptAnchor: string;
  artStyleNote?: string;
  enemyType?: EnemyType;
}

export const STORY_NODES: StoryNodeDef[] = [
  {
    id: 'prologue_party',
    stageId: 'w1-1',
    order: 1,
    title: 'Prologue: Tipsy Bear',
    subtitle: 'The birthday girl vanishes in a puff of smoke',
    antagonist: 'J.K. Rowling',
    summary: 'A drag show, a cake, a blackout. Rowling has written the birthday girl out of the chapter.',
    unlocksPhase: 'bound_by_force',
    gameplayImpact: 'Tag-swap across all four heroes from the start.',
    accentColor: '#ff66cc',
    studioLaunchQuery: '?cutscene=prologue_party',
    status: 'implemented'
  },
  {
    id: 'berlin_prenzlberg',
    stageId: 'w1-1',
    order: 2,
    title: 'W1-1: Prenzlauer Berg',
    subtitle: 'Prams, oat milk and quiet hours',
    antagonist: 'Bugaboo Boris',
    summary: 'The search starts in the most dangerous family district in Europe.',
    gameplayImpact: 'Teaches grabs, crates and the pram charge.',
    accentColor: '#f59e0b',
    studioLaunchQuery: '?stage=w1-1',
    status: 'implemented'
  },
  {
    id: 'berlin_sven',
    stageId: 'w1-2',
    order: 3,
    title: 'W1-2: Heute leider nicht',
    subtitle: 'The club and its door',
    antagonist: 'Sven',
    summary: 'Sven speaks German only. Arin translates, wrongly.',
    gameplayImpact: 'First boss: guard, chain grab, coat-hanger thrower on the floor.',
    accentColor: '#f59e0b',
    studioLaunchQuery: '?stage=w1-2&boss=1',
    status: 'implemented'
  },
  {
    id: 'berlin_u8_ambush',
    stageId: 'w1-3',
    order: 4,
    title: 'W1-3: The U8',
    subtitle: 'A fight nobody can win',
    antagonist: 'Baki Hanma',
    summary: 'Baki is looking for strong people on the U8 and does not find any.',
    gameplayImpact: 'Scripted defeat: the hero drops to 1 HP and no life is lost.',
    accentColor: '#ef4444',
    studioLaunchQuery: '?stage=w1-3&boss=1',
    status: 'implemented'
  },
  {
    id: 'berlin_corvid_ritual',
    order: 5,
    title: 'Alexanderplatz: crow ceremony',
    subtitle: 'The World Clock at sunrise',
    antagonist: 'Nobody (ally: the Elder Corvid)',
    summary: 'The city crows saw everything. They are here for the currywurst, and to lend the crew their wings.',
    unlocksPhase: 'corvid_awakening',
    gameplayImpact: 'Permanent team buff: +15% damage, +12% speed, -25% special cost, faster swaps.',
    accentColor: '#a855f7',
    studioLaunchQuery: '?scene=CorvidRitualScene',
    status: 'implemented'
  },
  {
    id: 'berlin_kotti_hanmas',
    stageId: 'w1-4',
    order: 6,
    title: 'W1-4: Kottbusser Tor',
    subtitle: 'Rematch, then his father arrives',
    antagonist: 'Baki and Yujiro Hanma',
    summary: 'Baki fights fair. Then Yujiro walks out of the kebab shop.',
    unlocksPhase: 'hanma_respect',
    gameplayImpact: 'Two-boss fight; ends over a plate of spaghetti.',
    accentColor: '#ef4444',
    studioLaunchQuery: '?stage=w1-4&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'glasgow_street',
    stageId: 'w2-1',
    order: 7,
    title: 'W2-1: Rain on the high street',
    subtitle: 'Wee Malky and the frozen haddock',
    antagonist: 'Auld Jock',
    summary: 'Rowling was last seen going north. So was everybody\'s mood.',
    gameplayImpact: 'Fast small enemies mixed with slow heavy ones.',
    accentColor: '#3fa9f5',
    studioLaunchQuery: '?stage=w2-1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'glasgow_duke',
    stageId: 'w2-2',
    order: 8,
    title: 'W2-2: The Duke',
    subtitle: 'A bronze statue with excellent posture',
    antagonist: 'The Duke',
    summary: 'The statue climbs down, mounts his horse and never mentions what is on his head.',
    gameplayImpact: 'Two forms: mounted charge, then sabre duel.',
    accentColor: '#3fa9f5',
    studioLaunchQuery: '?stage=w2-2&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'brexit_tunnel',
    stageId: 'w2-r',
    order: 9,
    title: 'W2-R: The Brexit',
    subtitle: 'Turbo race through the tunnel',
    antagonist: 'Red tape and a pursuit drone',
    summary: 'The fastest way out of Britain is the Brexit. It is not fast.',
    gameplayImpact: 'Horizontal race and shooter.',
    accentColor: '#38bdf8',
    studioLaunchQuery: '?stage=w2-r&corvid=1',
    status: 'implemented'
  },
  {
    id: 'jk_ritual',
    stageId: 'w2-3',
    order: 10,
    title: 'W2-3: The clifftop ritual',
    subtitle: 'She looks completely normal',
    antagonist: 'J.K. Rowling',
    summary: 'A short fight against a woman in a navy coat. She leaves the page, and drops the crew into other people\'s games.',
    gameplayImpact: 'Ends when she escapes at half health.',
    accentColor: '#c084fc',
    studioLaunchQuery: '?stage=w2-3&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'realm_orcrimmar',
    stageId: 'w3-1',
    order: 11,
    title: 'W3-1/2: Orcrimmar',
    subtitle: 'Everybody waits for the plan',
    antagonist: 'Leeroy',
    summary: 'A raid party has been planning for six hours. Leeroy has chicken.',
    gameplayImpact: 'Leeroy charges first and thinks never.',
    accentColor: '#4ade80',
    studioLaunchQuery: '?stage=w3-2&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'realm_greengrill',
    stageId: 'w3-3',
    order: 12,
    title: 'W3-3/4: Green Grill Zone',
    subtitle: 'Something is wrong with the hedgehog',
    antagonist: 'Ugly Sonic',
    summary: 'Robots with error screens, and a hedgehog with human teeth.',
    gameplayImpact: 'Rolling-ball pinball boss.',
    accentColor: '#4ade80',
    studioLaunchQuery: '?stage=w3-4&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'realm_crystals',
    stageId: 'w3-5',
    order: 13,
    title: 'W3-5/6: The Crystal Temple',
    subtitle: 'A different kidnapping',
    antagonist: 'The Tutorial, The Necromancer',
    summary: 'Do not hit the chickens. The girl in the crystal is somebody else.',
    gameplayImpact: 'An owl that cannot be interrupted, a stuck scythe and a skeleton horse.',
    accentColor: '#4ade80',
    studioLaunchQuery: '?stage=w3-6&boss=1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'realm_vicebeach',
    stageId: 'w3-7',
    order: 14,
    title: 'W3-7: Vice-ish City',
    subtitle: 'Lucia, Jason and a pink convertible',
    antagonist: 'Officer Segwey',
    summary: 'Two locals need a distraction. The crew is one.',
    gameplayImpact: 'Leads into the convertible getaway.',
    accentColor: '#4ade80',
    studioLaunchQuery: '?stage=w3-7&corvid=1',
    status: 'implemented'
  },
  {
    id: 'gta_getaway',
    stageId: 'w3-r',
    order: 15,
    title: 'W3-R: The getaway',
    subtitle: 'Up the ramp and into the sky',
    antagonist: 'Police helicopters and an airship',
    summary: 'The car does not fly. It only has to do it once.',
    gameplayImpact: 'Vertical race and shooter.',
    accentColor: '#ff66cc',
    studioLaunchQuery: '?stage=w3-r&corvid=1',
    status: 'implemented'
  },
  {
    id: 'airships',
    stageId: 'w4-1',
    order: 16,
    title: 'W4-1: Fleet Street',
    subtitle: 'Boarding the fleet',
    antagonist: 'Samurai Abstinence Patrol',
    summary: 'Two samurai want everybody in bed by nine.',
    gameplayImpact: 'Airship deck gauntlet, then two bosses at once.',
    accentColor: '#c084fc',
    studioLaunchQuery: '?stage=w4-1&corvid=1',
    status: 'implemented'
  },
  {
    id: 'final_draft',
    stageId: 'w4-2',
    order: 17,
    title: 'W4-2: The Final Draft',
    subtitle: 'Rowling, then ROWLING UNCUT',
    antagonist: 'J.K. Rowling',
    summary: 'She fights as herself, then turns into the longest book ever written.',
    gameplayImpact: 'Two-level final boss, then the party and the outline in the doorway.',
    accentColor: '#c084fc',
    studioLaunchQuery: '?stage=w4-2&boss=1&corvid=1',
    status: 'implemented'
  }
];

/** What each character looks like: the brief their sheet was drawn from. */
const LOOKS: Record<EnemyType, string> = {
  corner: 'Night-out street brawler in track jacket and trainers.',
  subcrawl: 'Orange-clad subway pub-crawler who sprints between stops.',
  artgoth: 'Art-school goth in a long black coat throwing cursed zines.',
  docker: 'Stocky hi-vis shipyard docker able to block frontal jabs.',
  jock: 'Burly market bruiser in a flat cap and heavy overcoat.',
  spati: 'Late-night Berlin Spaeti regular in a puffer vest and beanie.',
  raver: 'All-black, neon-trimmed club raver dashing at 140 BPM.',
  pramdad: 'A hipster dad with beard, man bun, green jacket and backpack who pushes an armoured black luxury pram; the pram is always in front of him.',
  inspector: 'A plain-clothes Berlin ticket inspector: flat cap, moustache, beige jacket, brown trousers, shoulder bag, ticket badge in hand.',
  ruhezeit: 'A stern elderly lady with grey bun, purple flowered dress, brown cardigan and sandals, holding a straw broom.',
  barista: 'A smug Berlin barista with round glasses, wool beanie, tattooed arms, denim apron, holding a chrome espresso steam wand connected to a small milk can on the back.',
  garderobe: 'A tough club coat-check woman: platinum buzz cut, black sleeveless dress, heavy boots, arms full of black coats, wire coat hangers in one hand.',
  scooterkid: 'A teenager in a silver puffer jacket, bucket hat and headphones riding a yellow electric kick scooter; rider and scooter together in every standing pose.',
  manspreader: 'A very wide heavy commuter in a tight grey tracksuit with a sports bag and a doner kebab in one hand, extremely wide stance.',
  kalle: 'A shifty street dealer with an open brown trench coat lined with stolen gadgets, gold tooth, bucket hat and fingerless gloves.',
  sven: 'Stoic tattooed club bouncer in a black jacket, silver piercings, arms crossed. Speaks only German.',
  baki: 'Compact, extremely muscular martial-arts teenager: spiky chestnut hair, tan skin, crimson shorts, white wrist and ankle tape.',
  yujiro: 'Towering ogre of a father: sweeping crimson hair, open black kung-fu shirt, mocking sneer.',
  malky: 'A tiny furious bald man with ginger eyebrows in an oversized shiny purple tracksuit with white stripes; short, with a big head.',
  senga: 'A huge grey-haired granny in a purple cardigan and red tartan skirt, holding a big frozen haddock by the tail like a bat.',
  tam: 'A red-bearded brawler with tam o\'shanter cap, white shirt and red tartan kilt, playing bagpipes.',
  glencoma: 'A sleepy drunk man in a crumpled brown suit with loosened tie, green-free outfit, half-closed eyes, a traffic light bruise on the nose, holding a paper bag.',
  barrylands: 'A massive ballroom bouncer with slicked black hair, burgundy velvet dinner jacket, bow tie and polished shoes.',
  duke_horse: 'A living 19th century bronze statue of a noble duke: green-brown weathered bronze skin, sideburns, military uniform with cape and medals, curved sabre, and an ordinary orange-and-white plastic traffic cone sitting on the head like a hat. The duke RIDES a living bronze horse of the same metal, both together in every pose.',
  duke: 'A living 19th century bronze statue of a noble duke: green-brown weathered bronze skin, sideburns, military uniform with cape and medals, curved sabre, and an ordinary orange-and-white plastic traffic cone sitting on the head like a hat.',
  murloc: 'A small gurgling blue fish-man with red fins, bulging yellow eyes and a purple bumbag, holding a crude spear.',
  grok: 'A huge green orc warrior with a black topknot, tusks and gigantic red spiked shoulder pads far wider than the body, holding a small shopping list.',
  gnome: 'A small white-bearded gnome miner with goggles, holding a pickaxe, carrying an enormous patched sack overflowing with gold coins on the back.',
  sirafk: 'A tall blond paladin in silver and gold full plate with a blue tabard, asleep on his feet with eyes closed and mouth open, dragging a big warhammer.',
  whelp: 'A cute aggressive baby black dragon with orange belly, small wings and big head, walking on two legs.',
  leeroy: 'A huge heroic paladin in gleaming golden full plate armour with oversized shoulder pads, wild blond mullet and moustache, screaming, a huge golden sword and a lion shield, a half-eaten fried chicken drumstick tucked in the belt.',
  motobug: 'A red ladybird robot fused with a motorcycle, one big front wheel, chrome arms, a cracked blue error-screen for a face.',
  buzzkill: 'A yellow and black robotic wasp standing on two legs, clear wings, party blower in the mouth, sharp stinger.',
  crab: 'A red crab robot in a tall white chef hat, apron and moustache, with two big meatballs for claws.',
  knuckle: 'A muscular bouncer with long red dreadlocks, spiked white gloves, black vest and red and white boots, holding a gigantic sandwich.',
  uglysonic: 'A parody of a badly designed movie hedgehog mascot: tall skinny humanoid body covered in blue fur, disturbingly human face with tiny separate eyes and full human teeth, blue spikes, bare human-like hands, worn-out red sneakers.',
  chicken: 'A big enraged white chicken with red comb and glowing red eyes, wings spread like fists.',
  tonberry: 'A small green lizard creature in a dark green hooded robe with a white apron, a lantern in one hand and a chef\'s knife in the other.',
  cactus: 'A living green cactus person with two black dot eyes and an oval mouth, stiff running limbs and yellow spines on the head.',
  darknut: 'Armoured knight behind a heavy tower shield that can be guard-broken.',
  blackmage: 'Pointed-hat mage with glowing yellow eyes throwing retcon bolts.',
  owl: 'A great horned owl as tall as a man, with a mortarboard, small round glasses and a scroll. Explains everything twice.',
  necromancer: 'Short messy dark hair, stubble and black war paint across the eyes. Plum cloak, silver medallion, a white crystal in one hand and a bone scythe in the other. His skeleton horse works alone.',
  floridaman: 'A shirtless sunburnt man with blond mullet, trucker cap, sunglasses, turquoise flamingo shorts, socks and clogs, a live alligator under one arm.',
  streamer: 'A blonde vlogger in a pink jacket over a white sports top, pink leggings, white boots and heart sunglasses, holding a selfie stick with a glowing ring light.',
  rolex: 'A grinning hustler with dreadlocks, purple Hawaiian shirt, white track trousers, gold chain, six gold watches on the arms and purple roller skates.',
  segwey: 'A pot-bellied police officer with moustache, sunglasses, cap and navy uniform, standing on a glowing hoverboard, a donut in one hand and a truncheon in the other; hoverboard included in every standing pose.',
  ghostwriter: 'A pale translucent-looking exhausted ghost in a crumpled grey cardigan with round glasses and ink-stained fingers, lower body fading into a smoky tail, carrying a stack of manuscript pages.',
  neverbone: 'The strict double of Arin: same giant frame, long dark hair with one blonde streak, red headband, all in pink with purple shoes. Open palm, never draws his sword.',
  samuraibarry: 'A very proper samurai: black helmet with golden horns and a padlock, short beard, red and black armour, long katana.',
  jk_draft: 'Ordinary-looking woman in a navy coat with a handbag and a very long quill. Leaves before the fight is over.',
  jk: 'Same navy coat, now serious: quill strikes, meteors and teleports. Turns into ROWLING UNCUT.',
  jk_beast: 'Fleshy many-headed abomination with book pages for skin and quills for ribs.',
  jk_head: 'One giant head in a hole in the deck, brick-square chin on a bellows of manuscript pages. The chin move cannot be avoided, but it never kills.'
};

function stagesWith(type: EnemyType): string {
  const ids = ALL_STAGES.filter((stage) =>
    stage.waves.some((wave) => (wave.dadArrives && type === 'yujiro') || wave.spawns.some((spawn) => spawn.type === type))
  ).map((stage) => stage.id.toUpperCase());
  return ids.join(', ') || 'Boss form';
}

const CAST_BRIEFS: CharacterBrief[] = (Object.keys(LOOKS) as EnemyType[]).map((type) => {
  const def = ENEMY_DEFS[type];
  return {
    id: type,
    name: def.displayName,
    category: def.isBoss ? 'boss' : 'enemy',
    roleLabel: def.isBoss ? 'Boss' : def.role,
    worldTag: stagesWith(type),
    textureKey: def.textureKey,
    sizeClass: def.sizeClass,
    targetHeightPx: def.sizeOverride?.targetHeightPx ?? 88,
    paletteHex: [],
    appearanceBrief: LOOKS[type],
    promptAnchor: LOOKS[type],
    enemyType: type
  };
});

export const CHARACTER_BRIEFS: CharacterBrief[] = [
  {
    id: 'danny',
    name: 'DANNY SEXBANG',
    category: 'hero',
    roleLabel: 'Glam Rock Brawler',
    worldTag: 'Playable Hero #1',
    textureKey: 'hero-danny',
    sizeClass: 'standard',
    targetHeightPx: 88,
    paletteHex: ['#2563eb', '#3fa9f5', '#facc15', '#dc2626', '#4a2b18'],
    appearanceBrief:
      'Tall lanky glam-rock hero with big curly dark-brown hair, bright grin, royal-blue spandex jumpsuit with gold Star of David chest emblem, flowing crimson cape, bare hands with gold wrist cuffs & gold boots.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art sprite, tall glamorous rock hero with curly dark-brown hair, royal-blue spandex jumpsuit with gold six-pointed star chest emblem, flowing crimson cape, gold wrist cuffs',
  },
  {
    id: 'brian',
    name: 'NINJA BRIAN',
    category: 'hero',
    roleLabel: 'Silent Ph.D Assassin',
    worldTag: 'Playable Hero #2',
    textureKey: 'hero-brian',
    sizeClass: 'standard',
    targetHeightPx: 86,
    paletteHex: ['#1a1d29', '#343a4e', '#e63946', '#cbd5e1', '#f8fafc'],
    appearanceBrief:
      'Sleek matte-charcoal hooded ninja gi with subtle slate fold highlights, crimson neck scarf with fluttering tails, dark leg wraps, face fully masked except intense unblinking glaring eyes.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art sprite, sleek matte-charcoal hooded ninja assassin with crimson scarf tails, masked except intense glaring white eyes, hue-tinted dark slate outline',
  },
  {
    id: 'arin',
    name: 'ARIN HANSON',
    category: 'hero',
    roleLabel: 'Heavyweight Grump',
    worldTag: 'Playable Hero #3',
    textureKey: 'hero-arin',
    sizeClass: 'standard',
    targetHeightPx: 91,
    paletteHex: ['#7c1d34', '#18181f', '#3b5b8c', '#fde047', '#dc2626'],
    appearanceBrief:
      'Enormously muscular heavyweight with messy brown hair and bright blonde front highlight streak, scruffy goatee, burgundy hoodie with torn-off sleeves over a tight black tee, massive bare arms, blue jeans, red-and-white sneakers, chin-forward stance.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art sprite, enormously muscular heavyweight brawler with messy brown hair and bright blonde front streak, scruffy goatee, sleeveless torn burgundy hoodie over tight black t-shirt, massive bare arms, blue jeans, red-and-white sneakers',
  },
  {
    id: 'jimothy',
    name: 'JIMOTHY',
    category: 'hero',
    roleLabel: 'Just a Raccoon',
    worldTag: 'Playable Hero #4',
    textureKey: 'hero-jimothy',
    sizeClass: 'standard',
    targetHeightPx: 57,
    paletteHex: ['#2b2523', '#5d544f', '#b9ada1', '#ece4d8', '#17131a'],
    appearanceBrief:
      'The famous Seattle raccoon with the very short spine, waist-high beside the others: a tall hunched block of dark fur, high rounded back, no visible neck, head carried low at the front, long straight legs and a short ringed tail set high. Always on four legs. A weapon goes in one front paw, and the shape of his body never changes.',
    promptAnchor:
      'Modern-retro 32-bit arcade pixel art sprite, real raccoon with an extremely short spine, high rounded back, compact block body, long dark legs, head low in front, on all fours',
  },
  ...CAST_BRIEFS,
  {
    id: 'corvid_elder',
    name: 'CORVID FLOCK',
    category: 'npc',
    roleLabel: 'Ceremony Council',
    worldTag: 'Alexanderplatz',
    textureKey: 'corvid',
    targetHeightPx: 30,
    paletteHex: ['#0e111d', '#312e81', '#a855f7', '#facc15', '#cbd5e1'],
    appearanceBrief: 'Glossy black city crows with an indigo-violet wing sheen, charcoal beaks and golden eyes.',
    promptAnchor: 'Modern-retro arcade pixel art majestic obsidian raven with violet wing sheen and golden eyes'
  },
  {
    id: 'biker-berlin',
    name: 'U8 SCOOTER',
    category: 'biker',
    roleLabel: 'Mounted Rusher',
    worldTag: 'Berlin',
    textureKey: 'biker-berlin',
    targetHeightPx: 88,
    paletteHex: ['#ef4444', '#f8fafc', '#18181b'],
    appearanceBrief: 'Kreuzberg rider on a red vintage scooter, crossing the street without looking.',
    promptAnchor: 'Modern-retro rider on red vintage scooter moving sideways'
  },
  {
    id: 'biker-glasgow',
    name: 'GLASGOW E-BIKER',
    category: 'biker',
    roleLabel: 'Mounted Rusher',
    worldTag: 'Glasgow',
    textureKey: 'biker-glasgow',
    targetHeightPx: 88,
    paletteHex: ['#06b6d4', '#f97316', '#1e293b'],
    appearanceBrief: 'Neon-striped delivery courier speeding across lanes on an e-bike.',
    promptAnchor: 'Modern-retro delivery courier riding electric bike sideways'
  },
  {
    id: 'biker-fantasy',
    name: 'WAR-BOAR RIDER',
    category: 'biker',
    roleLabel: 'Mounted Rusher',
    worldTag: 'Retcon Realms',
    textureKey: 'biker-fantasy',
    targetHeightPx: 92,
    paletteHex: ['#78350f', '#10b981', '#eab308'],
    appearanceBrief: 'Armoured knight charging aboard a tusked war-boar.',
    promptAnchor: 'Modern-retro armored knight riding charging war-boar sideways'
  }
];
