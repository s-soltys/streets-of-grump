/**
 * Story Pitch v4 "The Birthday Heist" (Studio-only, excluded from standalone builds).
 *
 * Proposed scene-by-scene story. Nothing here is wired into the runtime: approve scenes in
 * Dev Studio -> STORY PITCH, export the decisions, then productize act by act.
 * Dialogue is ASCII so approved lines can move into src/data/cutscenes.ts unchanged.
 */

export type StoryActId = 'prologue' | 'berlin' | 'glasgow' | 'realms' | 'finale';
export type StorySceneKind = 'cutscene' | 'stage' | 'boss' | 'race' | 'open';
export type StorySpeakerId =
  | 'danny' | 'brian' | 'arin' | 'jk' | 'sven' | 'baki' | 'yujiro' | 'crow'
  | 'duke' | 'queen' | 'leeroy' | 'sonic' | 'dorf' | 'lucia' | 'jason' | 'girl' | 'sign';

export interface StoryLine {
  who: StorySpeakerId;
  text: string;
}

export interface StoryFoe {
  name: string;
  gag: string;
  move: string;
}

export interface StoryChoice {
  id: string;
  label: string;
  detail: string;
  recommended?: boolean;
}

export interface StoryQuestion {
  ask: string;
  /** Id of the choice that settled the question. The tab then shows only that choice. */
  decided?: string;
  choices: readonly StoryChoice[];
}

export interface StoryScene {
  id: string;
  code: string;
  act: StoryActId;
  kind: StorySceneKind;
  title: string;
  place: string;
  summary: string;
  beats: readonly string[];
  lines: readonly StoryLine[];
  foes?: readonly StoryFoe[];
  lineup?: string;
  hook: string;
  jokes: readonly string[];
  reuse: string;
  scale: 'S' | 'M' | 'L';
  question?: StoryQuestion;
}

export const STORY_ACTS: readonly { id: StoryActId; label: string; note: string }[] = [
  { id: 'prologue', label: 'PROLOGUE', note: 'Tipsy Bear, Berlin' },
  { id: 'berlin', label: 'ACT 1: BERLIN', note: 'Down the U8, one bruise at a time' },
  { id: 'glasgow', label: 'ACT 2: GLASGOW', note: 'Rain, chips and the way out' },
  { id: 'realms', label: 'ACT 3: RETCON REALMS', note: 'Five games, zero licences' },
  { id: 'finale', label: 'ACT 4: OPEN', note: 'Ending decided, the act is not' }
];

export const STORY_SPEAKERS: Readonly<Record<StorySpeakerId, { name: string; color: string; portrait?: string }>> = {
  danny: { name: 'DANNY SEXBANG', color: '#3fa9f5', portrait: 'portrait-danny' },
  brian: { name: 'NINJA BRIAN', color: '#e63946', portrait: 'portrait-brian' },
  arin: { name: 'ARIN HANSON', color: '#f59e0b', portrait: 'portrait-arin' },
  jk: { name: 'J.K. ROWLING', color: '#c084fc' },
  sven: { name: 'SVEN', color: '#38bdf8', portrait: 'portrait-boss_sven' },
  baki: { name: 'BAKI HANMA', color: '#ef4444', portrait: 'portrait-boss_baki' },
  yujiro: { name: 'YUJIRO HANMA', color: '#dc2626', portrait: 'portrait-boss_yujiro' },
  duke: { name: 'THE DUKE', color: '#5fb39c' },
  crow: { name: 'ELDER CORVID', color: '#a855f7', portrait: 'portrait-corvid_elder' },
  queen: { name: 'ANITA PILSNER', color: '#f472b6' },
  leeroy: { name: 'LEEROY JENKINS', color: '#facc15' },
  sonic: { name: 'UGLY SONIC', color: '#60a5fa' },
  dorf: { name: 'SEPHIGANON', color: '#4ade80' },
  lucia: { name: 'LUCIA', color: '#fb7185' },
  jason: { name: 'JASON', color: '#2dd4bf' },
  girl: { name: 'THE BIRTHDAY GIRL', color: '#ffe08a' },
  sign: { name: 'SIGN', color: '#4ade80' }
};

export const STORY_SCENES: readonly StoryScene[] = [
  // ---------------------------------------------------------------- PROLOGUE
  {
    id: 'prologue-party', code: '0-1', act: 'prologue', kind: 'cutscene',
    title: 'Last Orders at Tipsy Bear', place: 'Tipsy Bear, Eberswalder Strasse',
    summary: 'We cut in halfway through the birthday party. A drag show is on, the cake is lit, and everyone is waiting for the birthday girl to come back with the drinks.',
    beats: [
      'Open on the drag number. Host Anita Pilsner works the room while the crowd claps on the beat.',
      'Playable warm-up: walk the bar, clink glasses, pop balloons. It quietly teaches move, attack and grab.',
      'The empty birthday chair stays in frame the whole time. She has been at the bar "for two minutes" for half an hour.'
    ],
    lines: [
      { who: 'queen', text: 'GIVE IT UP FOR THE BIRTHDAY GIRL! ...WHERE IS THE BIRTHDAY GIRL?' },
      { who: 'danny', text: 'SHE WENT FOR DRINKS! ONE ROUND! THIRTY MINUTES AGO!' },
      { who: 'arin', text: 'SO SHE GOT SERVED FASTER THAN ANYONE IN BERLIN HISTORY.' },
      { who: 'brian', text: '... (HAS ALREADY EATEN THE CORNER PIECE.)' }
    ],
    hook: 'Interactive tutorial disguised as a party, with no enemies and no fail state.',
    jokes: ['Drag host: ANITA PILSNER', 'Set list on the wall: "Killer Kween, Dancing Queen, Quarantine"', 'Bar tab prop is a scroll that reaches the floor'],
    reuse: 'New interior backdrop, drag host, crowd strip. Heroes unchanged.', scale: 'M',
    question: {
      ask: 'How do we show the birthday girl?',
      decided: 'unseen',
      choices: [
        { id: 'unseen', label: 'Never visible', detail: 'We only ever see where she was. The last shot shows her outline and teases the sequel.', recommended: true },
        { id: 'portrait', label: 'Real portrait', detail: 'You give me a name and a look, and she gets a proper sprite.' },
        { id: 'playable', label: 'Unlocks as slot #4', detail: 'Unseen now, then joins as a playable hero after the rescue.' }
      ]
    }
  },
  {
    id: 'prologue-blackout', code: '0-2', act: 'prologue', kind: 'cutscene',
    title: 'The Plot Thickens (With Smoke)', place: 'Tipsy Bear, seconds later',
    summary: 'The lights die and violet smoke fills the room. When it clears she is gone, and J.K. Rowling is laughing at everyone from the stage curtain.',
    beats: [
      'The music drops out mid-chorus. Candles go out one by one, left to right.',
      'Smoke, one spilled drink, one drifting party hat.',
      'Rowling appears as a giant projection, takes the credit and mocks them. The heroes storm out into the night.'
    ],
    lines: [
      { who: 'jk', text: 'LOOKING FOR SOMEONE? I HAVE WRITTEN HER OUT OF THIS CHAPTER.' },
      { who: 'danny', text: 'GIVE HER BACK! IT IS HER BIRTHDAY!' },
      { who: 'jk', text: 'HA! YOU WILL NEVER WORK OUT MY PLAN. IT HAS A PROLOGUE, SEVEN PARTS AND AN APP.' },
      { who: 'arin', text: 'SHE KIDNAPPED HER AND SHE IS MONOLOGUING? DOUBLE CRIME!' }
    ],
    hook: 'Sets the goal and the villain in under 25 seconds, then hands over control outside the bar.',
    jokes: ['The smoke machine is the bar\'s own. It gets a credit.', 'Anita keeps singing through the blackout, unplugged'],
    reuse: 'Same backdrop, dark palette and a smoke pass. New human Rowling portrait.', scale: 'M'
  },
  // ---------------------------------------------------------------- BERLIN
  {
    id: 'berlin-prenzlberg', code: '1-1', act: 'berlin', kind: 'stage',
    title: 'Flat White District', place: 'Prenzlauer Berg, then the M10 party tram',
    summary: 'A gentle first stage: pretty facades, prams and extremely calm violence. It ends on the M10, the tram that really does run from Eberswalder Strasse to Warschauer Strasse.',
    beats: [
      'Eberswalder Strasse under the green U2 viaduct. Nothing fancy, just learning to fight.',
      'Mini-fight inside the moving M10 party tram, with standing passengers as bumpers.',
      'Club crawl montage: three doors, three rejections, each one shorter than the last.'
    ],
    lines: [
      { who: 'arin', text: 'WHY DOES EVERY PRAM HERE HAVE SUSPENSION?' },
      { who: 'danny', text: 'CHECK EVERY CLUB! SHE COULD BE ANYWHERE WITH A COAT CHECK!' }
    ],
    foes: [
      { name: 'BUGABOO BORIS', gag: 'Dad with an all-terrain pram', move: 'Slow ram that bowls over other enemies too' },
      { name: 'KONTROLLETTI KAI', gag: 'Plain-clothes ticket inspector', move: 'Grabs you and "fines" you 60 points' },
      { name: 'OAT MILK OTTO', gag: 'Barista with a steam wand', move: 'Short-range steam cone' },
      { name: 'FRAU RUHEZEIT', gag: 'Enforces quiet hours with a broom', move: 'Gets faster the higher your combo goes' }
    ],
    lineup: 'lineup-berlin',
    hook: 'First stage, so it stays readable. The pram doubles as a rolling weapon you can kick back.',
    jokes: ['Shop signs: "BROT & WUT", "SPAETI TO THE PARTY"', 'Deposit bottles as pickups: +25 PFAND each', 'Tram announcement: "Next stop: consequences"'],
    reuse: 'Spaeti Regular and scooter stay. New Altbau street layer and four enemies.', scale: 'L'
  },
  {
    id: 'berlin-sven', code: '1-2', act: 'berlin', kind: 'boss',
    title: 'Heute Leider Nicht', place: 'The concrete club near Warschauer Strasse',
    summary: 'Sven only speaks German and only says no. Every attack he makes is another way of refusing you entry.',
    beats: [
      'The queue scrolls past for a full screen before you reach him.',
      'Fight. At 50% he brings out the velvet rope and splits the arena in half.',
      'Beaten, he still does not let you in. He does let slip a lead: "Die Autorin? U8."'
    ],
    lines: [
      { who: 'sven', text: 'HEUTE LEIDER NICHT.' },
      { who: 'danny', text: 'WE ARE ON THE LIST! ...IS THERE A LIST?' },
      { who: 'sven', text: 'DU VIELLEICHT. DU NICHT. UND DER UMHANG? UM GOTTES WILLEN.' },
      { who: 'brian', text: '... (IS WAVED THROUGH. COMES BACK OUT OF LOYALTY.)' }
    ],
    foes: [
      { name: 'STROBE RAVER', gag: 'Has been in the queue since Friday', move: 'Dashes on the beat' },
      { name: 'GARDEROBEN-GABI', gag: 'Coat-check enforcer', move: 'Throws numbered coat hangers' }
    ],
    hook: 'Refusal moves: open palm (push back), arms folded (full block), "NAECHSTER!" (throws you to the back of the queue).',
    jokes: ['No subtitles. Arin guesses the translation, wrongly, every time', 'After the win, the door opens: it is the toilets', 'Phone-camera sticker works as a one-hit shield pickup'],
    reuse: 'Existing Sven sprite and portrait. All lines become German. New door set piece.', scale: 'M',
    question: {
      ask: 'What does Sven\'s German look like to players?',
      decided: 'arin',
      choices: [
        { id: 'arin', label: 'Arin mistranslates', detail: 'German line first, then Arin explains it completely wrong.', recommended: true },
        { id: 'none', label: 'No help at all', detail: 'German only. Funniest for Berliners.' },
        { id: 'subs', label: 'Deadpan subtitles', detail: 'Small, overly literal English under the line.' }
      ]
    }
  },
  {
    id: 'berlin-u8-baki', code: '1-3', act: 'berlin', kind: 'boss',
    title: 'Zurueckbleiben, Bitte', place: 'On board the U8',
    summary: 'The lead points down the U8. Between stations, Baki is waiting in the carriage. You cannot win this one, and the commuters do not look up.',
    beats: [
      'Two waves in a moving carriage. The doors open at each station and enemies change trains.',
      'Baki steps on. The lights flicker, everyone else moves one seat over.',
      'Scripted loss, as today. The last frame is the platform clock and a very quiet "Alexanderplatz".'
    ],
    lines: [
      { who: 'baki', text: 'THE AUTHOR SAID STRONG PEOPLE WOULD BE ON THIS TRAIN. I DO NOT SEE ANY YET.' },
      { who: 'arin', text: 'WE HAVE A VALID TICKET AND WE ARE NOT AFRAID TO USE IT!' },
      { who: 'baki', text: 'GOOD. HOLD ON TO THE POLE.' }
    ],
    foes: [
      { name: 'U8 SCOOTER', gag: 'Rides it inside the train', move: 'Lane charge down the aisle' },
      { name: 'MANSPREAD MANNI', gag: 'Takes up three seats', move: 'Blocks a whole lane until thrown' }
    ],
    hook: 'The carriage sways: every few seconds everyone, enemies included, slides a step sideways.',
    jokes: ['A commuter turns a newspaper page on every heavy hit', 'Baki offers his seat to an old lady before the fight'],
    reuse: 'Existing Baki ambush logic and U-Bahn train art. New carriage interior.', scale: 'M'
  },
  {
    id: 'berlin-alex-crows', code: '1-4', act: 'berlin', kind: 'cutscene',
    title: 'The Crow-nference', place: 'Alexanderplatz, under the World Clock',
    summary: 'The heroes are dragged out of the station and wake up at dawn below the Weltzeituhr. The crows of Alexanderplatz have called a meeting about them.',
    beats: [
      'The ritual keeps its current rhythm and rewards. It moves from the walled garden to Alexanderplatz.',
      'Crows land on the World Clock. The city ring turns and the circle lights up on the mosaic below, with the TV tower behind.',
      'Power-up, then straight into a short chase across the square as Baki strolls back to the U8.'
    ],
    lines: [
      { who: 'crow', text: 'YOU LOST TO A TEENAGER ON PUBLIC TRANSPORT. WE HAVE ALL SEEN IT.' },
      { who: 'danny', text: 'ARE YOU... THE SPIRITS OF THE CITY?' },
      { who: 'crow', text: 'WE ARE HERE FOR THE CURRYWURST. BUT YES. ALSO THAT.' }
    ],
    hook: 'Same permanent buff as today. New: rotate the clock ring to the right city to finish the ritual.',
    jokes: ['One crow walks off with a whole currywurst mid-prophecy', 'The clock has a slot labelled "GLASGOW: WET"'],
    reuse: 'CorvidRitualScene logic, crow sprites and Elder portrait. New Alexanderplatz backdrop.', scale: 'M'
  },
  {
    id: 'berlin-kotti-hanmas', code: '1-5', act: 'berlin', kind: 'boss',
    title: 'Family Meeting at Kotti', place: 'Kottbusser Tor, under the elevated U1',
    summary: 'You chase Baki six stops down the U8 and get your rematch in the open. At 40% his father arrives, because of course he does.',
    beats: [
      'Chase: Jannowitzbruecke, Heinrich-Heine-Strasse, Moritzplatz. One room each, station signs as progress.',
      'Baki rematch below the viaduct. The passing U1 shakes loose rubble and doner.',
      'Yujiro steps out of the kebab shop holding a full doner and finishes it before he attacks.'
    ],
    lines: [
      { who: 'baki', text: 'YOU CAME BACK. AND YOU SMELL OF CROW.' },
      { who: 'yujiro', text: 'SON. YOU ARE LOSING TO A MAN IN A CAPE. MOVE.' },
      { who: 'danny', text: 'YOUR DAD CAME TO THE FIGHT?! THAT IS SO SUPPORTIVE!' }
    ],
    foes: [
      { name: 'KOTTI KALLE', gag: 'Knows a guy', move: 'Sells the other enemies weapons mid-fight' },
      { name: 'SPAETI REGULAR', gag: 'Just wants his change', move: 'Existing brawler set' }
    ],
    hook: 'Existing Hanma duo fight, moved outdoors. A U1 overhead every 20 seconds staggers whoever stands still.',
    jokes: ['Yujiro\'s order: "MIT ALLES. MIT JEDEM."', 'The Fight Dome becomes a poster on the wall'],
    reuse: 'Both boss sprites and the duo AI. Kotti street layer exists but needs a Berlin repaint (see FIX LIST).', scale: 'M',
    question: {
      ask: 'What happens to the current Underground Fight Dome?',
      decided: 'move',
      choices: [
        { id: 'move', label: 'Move the fight to Kotti', detail: 'As you described. The dome is retired.', recommended: true },
        { id: 'secret', label: 'Keep the dome as a bonus', detail: 'Kotti is the main fight, the dome a harder optional rematch.' }
      ]
    }
  },
  {
    id: 'berlin-spaghetti', code: '1-6', act: 'berlin', kind: 'cutscene',
    title: 'Spaghetti Epilogue', place: 'A tiny trattoria in Kreuzberg',
    summary: 'Everybody is hungry, so the Hanmas come too. The clue to where Rowling went is in the pasta.',
    beats: [
      'Five fighters, one table for two, one mountain of spaghetti.',
      'Yujiro has flawless table manners and judges everyone else\'s. Baki eats an imaginary portion and is full.',
      'Arin twirls his fork. The noodles spin into a violet vortex with a rainy skyline inside. Smash cut to Glasgow.'
    ],
    lines: [
      { who: 'yujiro', text: 'ELBOWS. OFF. THE TABLE.' },
      { who: 'arin', text: 'GUYS, MY SPAGHETTI IS SHOWING ME SCOTLAND.' },
      { who: 'danny', text: 'THEN WE FOLLOW THE NOODLE.' },
      { who: 'brian', text: '... (ASKS FOR THE BILL. PAYS IN SHURIKENS.)' }
    ],
    hook: 'Playable for ten seconds: mash to twirl. The spin becomes the transition wipe.',
    jokes: ['Baki complains that his imaginary pasta is too salty', 'Menu special: "AGLIO E OGRE"'],
    reuse: 'Hanma exit cutscene is replaced by this. One new backdrop and a noodle wipe.', scale: 'S'
  },
  // ---------------------------------------------------------------- GLASGOW
  {
    id: 'glasgow-street', code: '2-1', act: 'glasgow', kind: 'stage',
    title: 'Pure Dead Brilliant', place: 'Hielanman\'s Umbrella to Sauchiehall Street',
    summary: 'Rain, chips and a street full of people whose names are better than their punches.',
    beats: [
      'Drop out of the noodle vortex under the Central Station bridge, the only dry spot in the city.',
      'Up to Sauchiehall Street past the chippy and the Barras stalls. The seagull returns.',
      'Mid-boss Auld Jock now minds a stall and sells you a health item after you beat him.'
    ],
    lines: [
      { who: 'arin', text: 'IS IT RAINING SIDEWAYS?' },
      { who: 'danny', text: 'NO, THAT IS JUST HOW THEY SAY HELLO!' }
    ],
    foes: [
      { name: 'WEE MALKY', gag: 'Tiny, furious, enormous shell suit', move: 'Headbutt, but it only reaches your knee' },
      { name: 'SENGA SLAPS', gag: 'Granny with a frozen haddock', move: 'Wide sweeping fish' },
      { name: 'TAM O\'SLAMMER', gag: 'Kilt, bagpipes, open flame', move: 'Fire cone with a long, loud wind-up' },
      { name: 'GLEN COMA', gag: 'Asleep against a lamppost', move: 'Harmless until someone hits him' },
      { name: 'BARRY LANDS', gag: 'Bouncer from the ballroom', move: 'Jumps, and yes, Barry lands' }
    ],
    lineup: 'lineup-glasgow',
    hook: 'Shelter mechanic: standing out in the rain slowly fills enemies\' rage, so fight under awnings.',
    jokes: ['Shop signs: "THE CODFATHER", "THE SAUCY HAUL", "TAN LINES (CLOSED UNTIL JULY)"', 'Street sign: "SAUCHIEHALL ST (NOBODY CAN SPELL IT EITHER)"', 'IRN-BRU style can gives super meter and orange teeth for 10 seconds'],
    reuse: 'All Glasgow layers, Four Corners, Goth, Docker, e-bike and seagull stay. Five new enemies.', scale: 'L'
  },
  {
    id: 'glasgow-duke', code: '2-2', act: 'glasgow', kind: 'boss',
    title: 'Nobody Mentions It', place: 'Royal Exchange Square, in front of an empty plinth',
    summary: 'The bronze Duke has climbed down from his plinth, and he is magnificent: noble, tragic, deadly serious. There is a traffic cone on his head. He does not know. Nobody tells him.',
    beats: [
      'An empty plinth, hoofbeats, and no cone joke at all until he turns to face you.',
      'Phase 1 on the living bronze horse, phase 2 on foot with a sabre.',
      'Knock the cone off and the next time he leaves the screen he comes back with another one. It is never explained.',
      'Beaten, he learns Rowling lied to him, salutes, and shows you the secret way out. The cone falls off. Off screen, someone puts it back.'
    ],
    lines: [
      { who: 'jk', text: 'THEY HAVE COME TO PUT YOU IN A MUSEUM, YOUR GRACE.' },
      { who: 'duke', text: 'I HAVE STOOD STILL SINCE 1844. YOU HAVE MY FULL ATTENTION.' },
      { who: 'danny', text: 'SIR, YOU HAVE A... DOES HE KNOW?' },
      { who: 'brian', text: '... (SHAKES HIS HEAD. SLOWLY.)' }
    ],
    hook: 'A proper sabre and cavalry duel played completely straight. Cones quietly multiply in the background and work as throwables, but the game never points at them.',
    jokes: ['No cone in his name, his title or his health bar', 'The horse gets one in phase 2', 'Count the cones at the end: the results screen lists "TRAFFIC MANAGEMENT" with no explanation'],
    reuse: 'Replaces Lord Conehead, his armour and his horned helmet. Same fight patterns, new bronze sprite and portrait.', scale: 'L'
  },
  {
    id: 'brexit-tunnel', code: '2-3', act: 'glasgow', kind: 'race',
    title: 'The Brexit', place: 'Secret transport tunnel, exit only',
    summary: 'The emergency exit sign in the Subway says BREXIT. It is the only way out, it takes far longer than promised, and nobody can explain where it goes.',
    beats: [
      'The Duke opens a hidden platform. The orange subway carriage becomes your race bike.',
      'Three lanes: GOODS, PEOPLE and VIBES. All three have a queue.',
      'The tunnel ends in mid-air above a cliff, where Rowling is waiting.'
    ],
    lines: [
      { who: 'sign', text: 'BREXIT ->  (NO RE-ENTRY)' },
      { who: 'danny', text: 'HOW LONG IS THIS TUNNEL?' },
      { who: 'arin', text: 'THE SIGN SAID TWO YEARS. THEN SOMEONE CROSSED IT OUT. FOUR TIMES.' }
    ],
    foes: [
      { name: 'CUSTOMS DRONE', gag: 'Bowler hat, umbrella, clipboard', move: 'Drops forms that slow you down' },
      { name: 'THE BIG RED BUS', gag: 'Makes large promises on its side', move: 'Lane blocker that changes its mind' },
      { name: 'RED TAPE', gag: 'Actual tape', move: 'Barrier you jump or ram' }
    ],
    hook: 'Existing Rift Highway race with new skin. "EXTENSION" pickups add time, and there are suspiciously many.',
    jokes: ['Boost pad: "TAKE BACK CONTROL". It reverses your steering for one second', 'Toll booth: "ANYTHING TO DECLARE?" / "REGRET"', 'A roaming-charges text arrives mid-jump'],
    reuse: 'HorizontalRaceScene, bikes and turret logic. New tunnel layers and hazards.', scale: 'M'
  },
  {
    id: 'jk-ritual', code: '2-4', act: 'glasgow', kind: 'boss',
    title: 'Rough Draft', place: 'The cliff at the end of the tunnel',
    summary: 'A short, real fight with Rowling. She loses, dislikes losing, and rewrites the genre of the entire game.',
    beats: [
      'One health bar. She fights with the quill and edits the arena: platforms are crossed out as you stand on them.',
      'At 30% she stops: "No. New draft." Time freezes and the page tears.',
      'Ritual: sentences circle the sky, the world rips into five panels, and you fall into the first.'
    ],
    lines: [
      { who: 'jk', text: 'YOU WERE MEANT TO GIVE UP IN CHAPTER TWO.' },
      { who: 'danny', text: 'WE DO NOT READ AHEAD!' },
      { who: 'jk', text: 'THEN I SHALL CHANGE THE GENRE.' }
    ],
    hook: 'First on-screen fight with her as a normal human. Seeds the later mutation: her shadow is a frame late.',
    jokes: ['Her hits show as red pen corrections: "WEAK VERB"', 'Her dodge is a footnote'],
    reuse: 'Quill bolt and meteor logic from the current final boss. New sprite and ritual effect.', scale: 'L',
    question: {
      ask: 'Which everyday look for Rowling?',
      decided: 'coat',
      choices: [
        { id: 'coat', label: 'Tailored navy coat', detail: 'Smart author at a press event. Reads well at sprite size.', recommended: true },
        { id: 'tweed', label: 'Tweed and takeaway coffee', detail: 'Writing-in-a-cafe look. Funnier, less imposing.' },
        { id: 'gown', label: 'Emerald premiere gown', detail: 'Red carpet villain. Best silhouette for the later mutation.' }
      ]
    }
  },
  // ---------------------------------------------------------------- REALMS
  {
    id: 'wow-level', code: '3-1', act: 'realms', kind: 'stage',
    title: 'World of Warcrafts', place: 'Orcrimmar Farmers Market',
    summary: 'Big shoulders, bigger exclamation marks. Every enemy here is clearly on a quest that has nothing to do with you.',
    beats: [
      'Land in a murloc pond. Mrglglgl.',
      'Fight up through the market to the fortress gate. Quest givers offer you nonsense mid-combat.',
      'A guild stands around a battle map outside the dungeon, planning. Someone is not listening.'
    ],
    lines: [
      { who: 'arin', text: 'BRING ME TEN BOAR LIVERS? IT HAS ONE LIVER! THE BOAR HAS ONE LIVER!' },
      { who: 'brian', text: '... (COMES BACK WITH TEN LIVERS.)' }
    ],
    foes: [
      { name: 'MRGLBERT', gag: 'Murloc with a bumbag', move: 'Always arrives with five friends' },
      { name: 'SHOULDERPAD GROK', gag: 'Pads wider than the lane', move: 'Cannot turn around quickly' },
      { name: 'GNOME CHOMSKY', gag: 'Gold farmer, open to debate', move: 'Steals your score and runs' },
      { name: 'SIR AFK', gag: 'Fell asleep in full plate', move: 'Wakes up at 50% and apologises to his guild' }
    ],
    lineup: 'lineup-wow',
    hook: 'Aggro: whoever dealt the last heavy hit gets chased, so swapping heroes works as tanking.',
    jokes: ['Loot drops: "GREY TROUSERS OF THE BEAR"', 'Loading tip: "THIS IS NOT A LOADING SCREEN"'],
    reuse: 'All new layers. War-boar rider recoloured as a mount.', scale: 'L'
  },
  {
    id: 'wow-leeroy', code: '3-2', act: 'realms', kind: 'boss',
    title: 'At Least He Has Chicken', place: 'The dungeon full of eggs',
    summary: 'He is not evil. He simply did not listen to the plan, and you are standing where he is running.',
    beats: [
      'The guild finishes its plan. He shouts his own name and ignores all of it.',
      'He sprints wall to wall, left to right and back, faster each pass. He cannot be stopped mid-run.',
      'Clip him as he passes. After a few hits he trips, slides and lands on his face: that is your window.'
    ],
    lines: [
      { who: 'leeroy', text: 'ALL RIGHT, TIME\'S UP! LET\'S DO THIS!' },
      { who: 'danny', text: 'WAIT, WHO IS THAT AND WHY IS HE ALREADY RUNNING?' },
      { who: 'leeroy', text: 'LEEEEEROOOOOY JENKINS!' }
    ],
    foes: [{ name: 'WHELPS', gag: 'Many. Handle it.', move: 'Hatch wherever he crashes' }],
    hook: 'Clear loop: dodge 3 dashes, 3 grazing hits, he falls, 2.5 seconds of full damage. Each phase adds a pass.',
    jokes: ['He drops a chicken: full heal', 'Defeat line: "AT LEAST I HAVE CHICKEN"', 'The guild gives a 32.33% (repeating) survival estimate'],
    reuse: 'Charge state from the current bosses. New sprite, dungeon and eggs.', scale: 'M'
  },
  {
    id: 'sonic-level', code: '3-3', act: 'realms', kind: 'stage',
    title: 'Green Grill Zone', place: 'Somewhere with a lot of loops',
    summary: 'Everything here is built for someone much faster than Danny. The heroes have to do the loops on foot.',
    beats: [
      'Springs launch you between two heights of the same street.',
      'Rings replace health: get hit and they scatter, so scramble to pick them back up.',
      'The loop. Arin runs it, stops at the top and falls out. Every time.'
    ],
    lines: [
      { who: 'arin', text: 'GOTTA GO FAST! ...GOTTA SIT DOWN.' },
      { who: 'danny', text: 'WHO BUILDS A ROAD UPSIDE DOWN?!' }
    ],
    foes: [
      { name: 'MOTOBUGGED', gag: 'Ladybird bot with a blue screen', move: 'Freezes, reboots, charges' },
      { name: 'BUZZKILL', gag: 'Wasp who hates parties', move: 'Air stinger, cancels your combo' },
      { name: 'CRABBY PATTISON', gag: 'Crab chef', move: 'Lobs meatballs left and right' },
      { name: 'KNUCKLE SANDWICH', gag: 'Holding one', move: 'Punches the floor to move the platforms' }
    ],
    lineup: 'lineup-sonic',
    hook: 'Sprint is always on and stopping takes a while, which changes how every hero fights.',
    jokes: ['Sign: "GOTTA GO FAX", with a working fax machine', 'Checkpoint is a chili dog stand', 'Freed animals come out of the robots and just stare at you'],
    reuse: 'New layers, new robots. Ring logic is new but small.', scale: 'L'
  },
  {
    id: 'sonic-boss', code: '3-4', act: 'realms', kind: 'boss',
    title: 'The First Trailer', place: 'Checkerboard arena at sunset',
    summary: 'The rejected movie version, human teeth and all. The internet retconned him, and Rowling promised to undo it. Of everyone she recruits, he has the best reason.',
    beats: [
      'He is filmed from behind, heroic. Then he turns around.',
      'Spin-dash pinball off the arena walls. The pauses in between are close-ups nobody asked for.',
      'Beaten, he gets a quiet moment. Danny tells him he looks great. He does not.'
    ],
    lines: [
      { who: 'sonic', text: 'THEY REDREW ME. OVER TEETH.' },
      { who: 'arin', text: 'WE ARE ALL VERY SORRY AND PLEASE DO NOT SMILE.' },
      { who: 'sonic', text: '(SMILES.)' },
      { who: 'brian', text: '... (LOOKS AWAY FOR THE FIRST TIME IN HIS LIFE.)' }
    ],
    hook: 'The smile is an attack: it freezes any hero facing him. Turn your back to dodge it.',
    jokes: ['Health bar has teeth', 'Second phase: "THE REDESIGN", he gets slightly worse'],
    reuse: 'Bounce logic from wall-bounce. New sprite and arena.', scale: 'M',
    question: {
      ask: 'Who is the Sonic boss?',
      decided: 'ugly',
      choices: [
        { id: 'ugly', label: 'Ugly Sonic', detail: 'A retcon victim, so he fits Rowling\'s theme. My favourite.', recommended: true },
        { id: 'egg', label: 'Dr. Eggs Benedict', detail: 'Classic doctor in a hovering brunch machine. Safe, readable, good fight.' },
        { id: 'both', label: 'Eggs mid-boss, Ugly Sonic final', detail: 'Most content. One extra sprite set.' }
      ]
    }
  },
  {
    id: 'ffzelda-level', code: '3-5', act: 'realms', kind: 'stage',
    title: 'The Legend of Final Fantasy', place: 'Half ruined temple, half crystal cave',
    summary: 'Two legendary series merged by an author who has played neither. Left half pots, right half existential dread.',
    beats: [
      'Emerald ruins first: smash pots, cut grass, hit a chicken once and regret it.',
      'Walk through a doorway and the screen swirls: random encounter, enemies line up and politely take turns.',
      'Arin holds a very small key above his head for a very long time.'
    ],
    lines: [
      { who: 'arin', text: 'YOU GOT A SMALL KEY! IT OPENS A SMALL DISAPPOINTMENT!' },
      { who: 'danny', text: 'WHY ARE THEY ALL WAITING IN A LINE?' },
      { who: 'arin', text: 'IT IS THEIR TURN, DANNY. HAVE SOME RESPECT.' }
    ],
    foes: [
      { name: 'CLUCKING FURY', gag: 'One chicken. Then all of them.', move: 'Invincible swarm if you hit the first one' },
      { name: 'TONBERRY SEINFELD', gag: 'What is the deal with this lantern?', move: 'Very slow walk, one enormous stab' },
      { name: 'CACTUS JACQUES', gag: 'Frozen mid-run', move: '1000 needles, each worth 1 damage' },
      { name: 'RUPEE DARKNUT', gag: 'Existing shield knight', move: 'Guard break pays out money' }
    ],
    lineup: 'lineup-ffzelda',
    hook: 'Random encounter: 10 seconds of combat where enemies attack strictly in order. Learn it, abuse it.',
    jokes: ['Pots contain smaller pots', 'Old man in cave: "IT IS DANGEROUS TO GO ALONE. TAKE A NUMBER"'],
    reuse: 'Emerald Ruins layers, Darknut, Retcon Mage, war-boar, Buster Blade and Hero\'s Sword all stay.', scale: 'M'
  },
  {
    id: 'ffzelda-boss', code: '3-6', act: 'realms', kind: 'boss',
    title: 'One-Winged Pig King', place: 'Burning crystal cathedral',
    summary: 'Rowling could not decide between two iconic villains and merged them. He has the hair, the triforce issues and a sword too long for the room.',
    beats: [
      'A choir sings his name for eight seconds. He waits for it to finish.',
      'His sword covers the whole lane but gets stuck in pillars. Bait it.',
      'At 30% his ultimate destroys the solar system in a cutscene and does 12 damage.'
    ],
    lines: [
      { who: 'dorf', text: 'I SHALL NEVER BE A MEMORY. ALSO I WOULD LIKE THAT TRIANGLE.' },
      { who: 'danny', text: 'YOUR HAIR IS INCREDIBLE. WHAT DO YOU USE?' },
      { who: 'dorf', text: '...DESPAIR. AND CONDITIONER.' }
    ],
    hook: 'Pillar baiting: every stuck sword is a damage window and removes a pillar for good.',
    jokes: ['Skip prompt on the ultimate: "SKIP? (NO)"', 'His health bar goes off the screen and back'],
    reuse: 'Slam and shockwave patterns. New sprite, cathedral uses throne layers recoloured.', scale: 'M'
  },
  {
    id: 'gta-level', code: '3-7', act: 'realms', kind: 'stage',
    title: 'Grand Theft Auto-Correct', place: 'Vice-ish City beachfront',
    summary: 'You drop into somebody else\'s heist. Lucia and Jason need a distraction, and three men in costumes are the best one they have ever had.',
    beats: [
      'Beach boulevard brawl. The stars in the sky fill up as you cause trouble.',
      'Lucia and Jason pull up. Short car chase with you fighting on the bonnet.',
      'They throw you the keys. You drive off a ramp, off the map, and up into the clouds.'
    ],
    lines: [
      { who: 'lucia', text: 'WHO ARE THESE CLOWNS?' },
      { who: 'jason', text: 'NO IDEA. BUT THE COPS HATE THEM MORE THAN US. KEEP THEM.' },
      { who: 'arin', text: 'WE WAITED THIRTEEN YEARS TO MEET YOU!' },
      { who: 'lucia', text: 'JASON, THE ONE IN THE CAPE IS DRIVING.' }
    ],
    foes: [
      { name: 'FLORIDA MAN', gag: 'Headline generator', move: 'Throws an alligator. It comes back.' },
      { name: 'STREAMER CHAD', gag: 'Smash that everything', move: 'Ring light blinds; chat heals him' },
      { name: 'ROLEX REUBEN', gag: 'Six watches, all wrong', move: 'Slows time for two seconds' },
      { name: 'OFFICER SEGWEY', gag: 'Protects and swerves', move: 'More of them with every star' }
    ],
    lineup: 'lineup-gta',
    hook: 'Wanted level: play flashy and stars rise, bringing tougher enemies and better drops.',
    jokes: ['Every enemy defeat gets a fake "FLORIDA MAN..." headline', 'Radio station: "NON-STOP POP-UPS"', 'Pay-and-spray turns Ninja Brian pink for the rest of the level'],
    reuse: 'Race scene for the chase. New layers, car and enemies.', scale: 'L',
    question: {
      ask: 'Who are the GTA leads?',
      decided: 'jason',
      choices: [
        { id: 'jason', label: 'Lucia and Jason', detail: 'Straight cameo, no Vincent gag.' }
      ]
    }
  },
  {
    id: 'airships', code: '3-8', act: 'realms', kind: 'boss',
    title: 'Fleet Street', place: 'Rowling\'s floating armada',
    summary: 'The pink convertible lands on the lead airship. Rowling is on deck with the birthday girl in a cage made of handwriting, and the story stops being funny for about six seconds.',
    beats: [
      'Hop between ships while the crew cuts the gangplanks behind you.',
      'Rowling fight, stage two: she writes copies of earlier bosses in ink, each a bit misremembered.',
      'She cracks the quill. Ink runs up her arm, her shadow grows extra limbs. Cut to black.'
    ],
    lines: [
      { who: 'jk', text: 'FIVE WORLDS! AND YOU STILL HAVE NOT READ THE TERMS!' },
      { who: 'danny', text: 'WE JUST WANT TO FINISH THE CAKE!' },
      { who: 'jk', text: 'THEN LET ME SHOW YOU THE FINAL DRAFT.' }
    ],
    foes: [
      { name: 'GHOST WRITER', gag: 'Does all the work, gets no credit', move: 'Phases through you, leaves a typo' },
      { name: 'PLOT HOLE', gag: 'A hole', move: 'Moves. Do not stand in it.' },
      { name: 'CAPTAIN CLIFFHANGER', gag: 'Replaces the Air Captain', move: 'Fights while hanging off the edge' }
    ],
    hook: 'Decks tilt with the weight on them, so where you fight decides who slides off.',
    jokes: ['Ship names: HMS SUBTEXT, HMS EPILOGUE, HMS EPILOGUE 2', 'The anchor is a very heavy hardback'],
    reuse: 'Crystal Airship layers, mages and Rowling fight logic.', scale: 'L',
    question: {
      ask: 'Where do the airships go in the order?',
      decided: 'last',
      choices: [
        { id: 'last', label: 'Last, after GTA', detail: 'WoW, Sonic, FF x Zelda, GTA, airships. Rowling\'s return closes the act.', recommended: true },
        { id: 'mid', label: 'Right after Sonic', detail: 'WoW, Sonic, airships, then FF x Zelda and GTA. She shows up mid-act.' }
      ]
    }
  },
  {
    id: 'act4-open', code: '4-X', act: 'finale', kind: 'open',
    title: 'The Final Draft', place: 'Ending decided, road there still open',
    summary: 'The last shot is settled: the party is back on, the door of Tipsy Bear opens, and the birthday girl stands there as an outline in the light. We never see her face. Then the sequel tease.',
    beats: [
      'Rowling mutates into the abomination. How that act plays is still to be written.',
      'The music picks up on the exact beat where it stopped in 0-1. The candles relight, right to left.',
      'The door opens. Only her outline, party hat on, glass raised. She speaks one line.',
      'Behind her a second portal opens. Cut to black: "THE BIRTHDAY GIRL WILL RETURN".'
    ],
    lines: [
      { who: 'girl', text: 'SORRY I AM LATE. YOU WILL NOT BELIEVE THE QUEUE.' },
      { who: 'danny', text: 'WAIT. WHAT IS THAT BEHIND YOU?' },
      { who: 'girl', text: 'OH. THAT IS FOR THE SEQUEL.' }
    ],
    hook: 'Until the last act is written, the current Spire race and final fight stay in place before this ending.',
    jokes: ['She did bring the drinks. One round, five worlds, not a drop spilled', 'Ninja Brian has saved her the last slice of cake'],
    reuse: 'Tipsy Bear backdrop from the prologue, throne layers, ending scene.', scale: 'M'
  }
];

// ------------------------------------------------------------------ BOSS ENTRANCES

export type EntranceStyleId = 'today' | 'walkon' | 'card' | 'signature';

export interface EntranceStyleDef {
  id: EntranceStyleId;
  label: string;
  detail: string;
  durationMs: number;
  recommended?: boolean;
}

export const ENTRANCE_STYLES: readonly EntranceStyleDef[] = [
  { id: 'today', label: 'TODAY', durationMs: 3600, detail: 'Siren, camera pan, name card and a second warning banner all start on the same frame. The banner unfolds from a thin strip and shows the name again; the only spoken line comes after 2.9 seconds, mid-fight.' },
  { id: 'walkon', label: 'A: WALK ON, TALK, FIGHT', durationMs: 5200, recommended: true, detail: 'One thing at a time. Lights dim, the boss walks in, one or two lines, the name lands once, fight. Skippable with any button.' },
  { id: 'card', label: 'B: ONE STRONG CARD', durationMs: 2600, detail: 'Keep the diagonal card, drop the second banner and put the line inside the card. Fastest option.' },
  { id: 'signature', label: 'C: SIGNATURE ENTRANCE', durationMs: 5200, detail: 'A, plus a unique gag for each boss: Sven opens a steel door, Baki cuts the lights, Yujiro cracks the floor, the Duke steps down from his plinth.' }
];

export type EntranceBossId = 'sven' | 'baki' | 'yujiro' | 'duke';

export const ENTRANCE_BOSSES: readonly {
  id: EntranceBossId; name: string; epithet: string; gag: string; lines: readonly [StoryLine, StoryLine];
}[] = [
  { id: 'sven', name: 'SVEN', epithet: 'GUARDIAN OF THE DOOR', gag: 'Steel door slides open, red strobe behind him', lines: [{ who: 'sven', text: 'HEUTE LEIDER NICHT.' }, { who: 'danny', text: 'WE ARE ON THE LIST!' }] },
  { id: 'baki', name: 'BAKI HANMA', epithet: 'SON OF OGRE', gag: 'Lights cut out, he is suddenly standing there', lines: [{ who: 'baki', text: 'HOLD ON TO THE POLE.' }, { who: 'arin', text: 'WE HAVE A VALID TICKET!' }] },
  { id: 'yujiro', name: 'YUJIRO HANMA', epithet: 'THE OGRE', gag: 'The floor cracks before he is even on screen', lines: [{ who: 'yujiro', text: 'SON. MOVE.' }, { who: 'danny', text: 'YOUR DAD CAME?!' }] },
  { id: 'duke', name: 'THE DUKE', epithet: 'STANDING STILL SINCE 1844', gag: 'He steps down from the plinth. Nobody mentions the cone', lines: [{ who: 'duke', text: 'YOU HAVE MY FULL ATTENTION.' }, { who: 'danny', text: 'SIR, YOU HAVE A... DOES HE KNOW?' }] }
];

// ------------------------------------------------------------------ ART FIX LIST

export interface ArtFix {
  id: string;
  title: string;
  issue: string;
  fix: string;
  images: readonly { path: string; crop?: readonly [number, number, number, number]; label: string }[];
  severity: 'high' | 'medium' | 'low';
}

const ART = '../assets/art/';
const SPR = '../assets/sprites/';

export const ART_FIXES: readonly ArtFix[] = [
  { id: 'F1', severity: 'high', title: 'The ending takes place in New York', issue: 'The birthday ending shows the Brooklyn Bridge and the Manhattan skyline. The story never goes there.', fix: 'Repaint as Tipsy Bear with the full cast, or a Berlin rooftop with the TV tower.', images: [{ path: `${ART}ending-birthday.png`, label: 'Ending' }] },
  { id: 'F2', severity: 'high', title: 'Berlin and Glasgow streets look American', issue: 'Red brick with iron fire escapes, both in Kreuzberg and on the title screen.', fix: 'Berlin: stucco Altbau and balconies. Glasgow: blond and red sandstone tenements, no fire escapes.', images: [{ path: `${ART}mid-berlin-street.png`, crop: [0, 0, 440, 166], label: 'Kotti' }, { path: `${ART}title-bg.png`, label: 'Title' }] },
  { id: 'F3', severity: 'high', title: 'Air Captain is Auld Jock again', issue: 'The airship mid-boss reuses the Glasgow market man, flat cap and all. Both show Lord Conehead\'s portrait on the HUD.', fix: 'Jock gets his own portrait. The captain becomes Captain Cliffhanger with a new sprite.', images: [{ path: `${SPR}miniboss-jock.png`, crop: [0, 0, 144, 144], label: 'Both bosses' }, { path: `${ART}portrait-boss_cone.png`, label: 'Portrait shown' }] },
  { id: 'F4', severity: 'medium', title: 'One picture for four Glasgow scenes', issue: 'The dockyard panel is right for the two pier scenes, but it also covers the prologue and Duke Street, where the characters discuss a statue that is not in the picture.', fix: 'One panel per location. The new prologue replaces the first.', images: [{ path: `${ART}cutscene-intro.png`, label: 'Used 4 times' }] },
  { id: 'F5', severity: 'medium', title: 'Danny changes gloves for the ending', issue: 'The ending gives him red gauntlets. In game he has bare hands and gold cuffs, which is also what the character bible says.', fix: 'Gold cuffs everywhere, fixed as part of the new ending art.', images: [{ path: `${ART}ending-birthday.png`, crop: [20, 60, 180, 240], label: 'Ending' }, { path: `${SPR}hero-danny.png`, crop: [0, 120, 120, 120], label: 'Sprite' }] },
  { id: 'F6', severity: 'medium', title: 'World map does not match the story', issue: 'Three islands, with Berlin floating in the sea. The new route needs eight or more stops.', fix: 'Redraw as a U-Bahn style line map, from Tipsy Bear to the airships.', images: [{ path: `${ART}world-map-bg.png`, label: 'Map' }] },
  { id: 'F7', severity: 'low', title: 'Elder Corvid loses his golden eyes', issue: 'Golden while talking, grey in the still portrait.', fix: 'Rebuild the still from frame 0 of the animated strip.', images: [{ path: `${ART}portrait-corvid_elder.png`, label: 'Still' }, { path: `${ART}portrait-corvid-elder-anim.png`, crop: [0, 0, 96, 96], label: 'Talking' }] },
  { id: 'F8', severity: 'low', title: 'Arin\'s blonde streak vanishes in game', issue: 'Bright in both portraits, almost invisible on the sprite.', fix: 'Widen the streak by two or three pixels across the sheet.', images: [{ path: `${ART}portrait-arin.png`, label: 'Portrait' }, { path: `${SPR}hero-arin.png`, crop: [0, 120, 120, 120], label: 'Sprite' }] },
  { id: 'F9', severity: 'low', title: 'Baki is redder than his portrait', issue: 'The sprite has crimson hair and pink skin. The portrait is chestnut and tan. It also makes him look too much like Yujiro.', fix: 'Shift hair and skin tones on the sheet to the portrait palette.', images: [{ path: `${ART}portrait-boss_baki.png`, label: 'Portrait' }, { path: `${SPR}boss-baki.png`, crop: [0, 0, 144, 144], label: 'Sprite' }] },
  { id: 'F10', severity: 'low', title: 'Berlin enemies miss their own brief', issue: 'The brief says red vintage scooter and cyan puffer vest. Both are plain black and get lost on the dark street.', fix: 'Recolour the scooter red and give the Spaeti Regular his vest.', images: [{ path: `${SPR}biker-berlin.png`, crop: [0, 0, 144, 120], label: 'Scooter' }, { path: `${SPR}enemy-spati.png`, crop: [0, 0, 120, 120], label: 'Regular' }] },
  { id: 'F11', severity: 'medium', title: 'Yujiro\'s shirt comes and goes', issue: 'He is bare-chested in one attack frame, then dressed again in the next. The roar is meant to be shirtless, the attack is not.', fix: 'Best option: his shirt tears off for good when he powers up. Otherwise repaint the attack frame.', images: [{ path: `${SPR}boss-yujiro.png`, crop: [0, 0, 160, 160], label: 'Idle' }, { path: `${SPR}boss-yujiro.png`, crop: [160, 160, 160, 160], label: 'Attack' }] },
  { id: 'F12', severity: 'medium', title: 'Baki moves three times smoother than the rest', issue: 'Baki has 48 animation frames. Sven, Yujiro, Conehead and Rowling have 16, which is noticeable when Baki and Yujiro share a screen.', fix: 'Bring the others up to 48 frames, starting with Yujiro. Rowling gets hers with the redesign.', images: [{ path: `${SPR}boss-baki.png`, label: 'Baki: 48' }, { path: `${SPR}boss-yujiro.png`, label: 'Yujiro: 16' }] }
];
