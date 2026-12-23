/**
 * Questions that only the owner of the game can answer. Dev Studio shows them under DECISIONS.
 * Once a card is answered and built, delete it here. The answer then lives in the code and in the commit.
 */
import ditherPic from './pics/dither.webp';
import endingPic from './pics/ending.webp';
import grillPic from './pics/grill.webp';
import pickupsPic from './pics/pickups.webp';

export interface DecisionOption {
  id: string;
  label: string;
  /** What this choice changes, in one or two sentences. */
  text: string;
  /** Exactly one per card. */
  recommended?: boolean;
}

export interface Decision {
  id: string;
  group: DecisionGroup;
  title: string;
  /** How it is today. */
  now: string;
  /** Why the recommended choice is recommended. */
  why: string;
  options: readonly DecisionOption[];
  /** S: a few lines. M: one feature across several files. L: more than that. */
  size: 'S' | 'M' | 'L';
  files: string;
  /** Query that opens the game at the right place. */
  tryIt?: string;
  /** `crisp` keeps small pixel pictures at their own size. */
  picture?: { src: string; alt: string; caption: string; crisp?: boolean };
}

export const DECISION_GROUPS = {
  races: 'Races',
  fights: 'Fights',
  screen: 'What players see during play',
  look: 'Look',
  sound: 'Sound',
  words: 'Words and ending',
  site: 'The public site',
  later: 'Bigger ideas'
} as const;

export type DecisionGroup = keyof typeof DECISION_GROUPS;

export const DECISIONS: readonly Decision[] = [
  // ---------------------------------------------------------------- races
  {
    id: 'race-steering',
    group: 'races',
    title: 'Both races can be won without touching the controls',
    now: 'With no input at all, the tunnel race clears after 62 seconds and 17 hits, the flying car after 55 seconds and 15 hits. On 20 December you agreed that both races must need steering. How is still open.',
    why: 'Gates teach the lanes before the boss needs them, and a repeated section costs nobody a life.',
    options: [
      { id: 'gates', label: 'Gates', text: 'Two sections before the boss, each with two marked gates. Miss both and only that section repeats.', recommended: true },
      { id: 'damage', label: 'More damage', text: 'Obstacles hurt more, so a parked car breaks down before the boss. Fewer changes, but also harder for beginners.' },
      { id: 'keep', label: 'Leave it', text: 'The races stay a break between the fights.' }
    ],
    size: 'L',
    files: 'BaseRaceScene.ts, HorizontalRaceScene.ts, VerticalRaceScene.ts, docs/archive/IMPROVEMENT_PLAN.md (R1 to R3)',
    tryIt: '?stage=w2-r'
  },
  {
    id: 'race-boss-health',
    group: 'races',
    title: 'Race bosses fall in seconds',
    now: 'Parking in front of the boss and holding fire takes the Laser Dinosaur from 384 to 195 health in two seconds. He is gone after about six, the Kraken after about eight.',
    why: 'Each boss has three attacks. In six seconds nobody sees all of them.',
    options: [
      { id: 'third', label: 'Weaker shots', text: 'Vehicle shots do a third of their damage to bosses. The fight lasts 20 to 30 seconds.', recommended: true },
      { id: 'dodge', label: 'Boss changes lanes', text: 'The boss leaves the line of fire between attacks, so players must follow him.' },
      { id: 'keep', label: 'Leave it', text: 'Short boss fights stay.' }
    ],
    size: 'S',
    files: 'VerticalRaceScene.ts, HorizontalRaceScene.ts',
    tryIt: '?stage=w3-r&boss=1'
  },
  {
    id: 'race-hard',
    group: 'races',
    title: 'Hard hardly changes the races',
    now: 'Only the boss has more health on Hard. Obstacles and damage are the same as on Normal.',
    why: 'Hard should be felt in all 18 stages.',
    options: [
      { id: 'harder', label: 'Harder races', text: 'A quarter more damage, and obstacles stand closer together. Only on Hard.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'Races are equal on both levels.' }
    ],
    size: 'S',
    files: 'HorizontalRaceScene.ts, VerticalRaceScene.ts'
  },

  // ---------------------------------------------------------------- fights
  {
    id: 'danny-super',
    group: 'fights',
    title: 'Danny has the strongest super by far',
    now: 'Damage of a full meter to one street enemy: Danny 168, the other three 62. Arin and Jimothy had 19 and 22 until now and can reach 124 against a boss, Danny reaches 189.',
    why: 'He stays first, but the choice of hero no longer decides the boss fight.',
    options: [
      { id: 'lower', label: 'Lower to 110', text: 'Danny keeps the best super, with less distance to the others.', recommended: true },
      { id: 'same', label: 'All the same', text: 'All four do about 62 to one enemy.' },
      { id: 'keep', label: 'Leave it', text: 'Danny is the star of the show.' }
    ],
    size: 'S',
    files: 'characters.ts, FighterController.ts',
    tryIt: '?stage=w1-2&boss=1&hero=danny'
  },
  {
    id: 'hard-mashing',
    group: 'fights',
    title: 'On Hard, one button is enough for most bosses',
    now: 'Standing close and tapping attack beats Sven in about 13 seconds for 31 health. That suits Normal, which should be easy to finish.',
    why: 'It changes nothing on Normal and gives Hard a reason.',
    options: [
      { id: 'answer', label: 'Bosses answer', text: 'On Hard a boss hits back after a few blows in a row, where he now only roars.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'Hard keeps more health and more damage as its only difference.' }
    ],
    size: 'S',
    files: 'Enemy.ts',
    tryIt: '?stage=w1-2&boss=1'
  },
  {
    id: 'windup-art',
    group: 'fights',
    title: 'Seven enemies need a real wind-up pose',
    now: 'The regular, the raver, the corner punk, the art goth, the subway crawler, the docker and the black mage now lean back before a blow. Their sheets have no strong pose for it, so the sign is small.',
    why: 'A clear pose is the fairest warning, and it needs no extra signs on the screen.',
    options: [
      { id: 'draw', label: 'Draw one pose each', text: 'Seven new frames through the sprite pipeline.', recommended: true },
      { id: 'keep', label: 'The lean is enough', text: 'No new art.' }
    ],
    size: 'M',
    files: 'AssetRegistry.ts (ENEMY_WINDUP_FRAMES), assets-src/sprites/cast',
    tryIt: '?stage=w1-1'
  },
  {
    id: 'tumble',
    group: 'fights',
    title: 'Many thrown enemies fly in one stiff pose',
    now: 'About 35 sheets have 16 frames and no pose for flying. Those enemies show the hurt pose in the air.',
    why: 'It needs no new art, and throws get more weight.',
    options: [
      { id: 'turn', label: 'Turn the frame', text: 'The hurt pose turns in quarter steps while it flies.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'The pose stays upright.' }
    ],
    size: 'M',
    files: 'Enemy.ts'
  },

  // ---------------------------------------------------------------- screen
  {
    id: 'super-hint',
    group: 'screen',
    title: 'Nobody is told how to use the super',
    now: 'The bar shows SUPER! when it is full. That the button must be held is written only in MOVES and in the pause menu. You removed key hints from play on purpose, so I left it.',
    why: 'Once per player is not clutter, and the super is the best toy in the game.',
    options: [
      { id: 'once', label: 'One line, once', text: 'The first full meter shows HOLD C: SUPER with the real key. Then never again.', recommended: true },
      { id: 'keep', label: 'No hints', text: 'Players find it or read MOVES.' }
    ],
    size: 'S',
    files: 'HudScene.ts, BrawlerHud.ts'
  },
  {
    id: 'coop-join',
    group: 'screen',
    title: 'The co-op screen does not say how to join',
    now: 'It shows PLAYER SELECT and the heroes. Which key locks a hero is only in MOVES and in the README.',
    why: 'Two friends on one keyboard cannot guess that player 1 locks with F.',
    options: [
      { id: 'late', label: 'After five seconds', text: 'F OR PAD appears under a hero only while that player does nothing.', recommended: true },
      { id: 'always', label: 'Always', text: 'The line stands there until the player is ready.' },
      { id: 'keep', label: 'No hints', text: 'The screen stays as clean as it is.' }
    ],
    size: 'S',
    files: 'CharacterSelectScene.ts'
  },
  {
    id: 'brawl-clock',
    group: 'screen',
    title: 'The clock gives an alarm and then nothing happens',
    now: 'In fights the number turns red at 15 and stops at 00 without a result. It does decide the grade: S needs 38 seconds left. Nobody is told.',
    why: 'An alarm without a danger teaches players to ignore the clock.',
    options: [
      { id: 'calm', label: 'No alarm, show the goal', text: 'The number stays yellow. The clear screen shows the time needed for S.', recommended: true },
      { id: 'hide', label: 'No clock in fights', text: 'It leaves the bar. The time still counts for the grade and shows on the clear screen.' },
      { id: 'keep', label: 'Leave it', text: 'Red numbers are part of the arcade look.' }
    ],
    size: 'S',
    files: 'HudScene.ts, StageClearScene.ts'
  },
  {
    id: 'pickup-rim',
    group: 'screen',
    title: 'Things on the floor are hard to see on a bright street',
    now: 'In W1-1 the cassette, the Club-Mate and the doner have a thin yellow or green ring and a tiny arrow. Both nearly vanish on the light paving. All pickups of the game share this look.',
    why: 'A dark rim works on bright and dark floors, and nothing new moves or shines.',
    options: [
      { id: 'rim', label: 'Dark rim', text: 'Ring and arrow get a thin dark outline, and the arrow points down at the item.', recommended: true },
      { id: 'bigger', label: 'Bigger items', text: 'Everything on the floor is drawn a fifth larger. The pixels get a little uneven.' },
      { id: 'keep', label: 'Leave it', text: 'Finding things stays part of the fun.' }
    ],
    size: 'S',
    files: 'Pickup.ts',
    tryIt: '?stage=w1-1',
    picture: { src: pickupsPic, alt: 'Cassette, bottle and doner on the street three times: as today, with a dark rim, and larger', caption: 'Today, dark rim, bigger', crisp: true }
  },
  {
    id: 'continue-point',
    group: 'screen',
    title: 'A continue puts a 1 at the end of the score',
    now: 'Old arcade machines counted the continues in the last digit. Here it becomes 1 with the first continue and stays 1.',
    why: 'If it is a tribute, it should count.',
    options: [
      { id: 'count', label: 'Count up', text: 'One continue ends in 1, two in 2, up to 9.', recommended: true },
      { id: 'remove', label: 'Remove it', text: 'A continue leaves the score alone.' },
      { id: 'keep', label: 'Leave it', text: 'A 1 means that somebody continued.' }
    ],
    size: 'S',
    files: 'SessionStore.ts'
  },

  // ---------------------------------------------------------------- look
  {
    id: 'dither',
    group: 'look',
    title: 'A checker pattern lies over the whole picture',
    now: 'The 9-bit colour filter is on by default and mixes colours with a fine pattern, also on faces and small text. AGENTS.md asks for flat, crisp pixels.',
    why: 'Without the pattern the 9-bit colours make pink and green patches on grey stone, see the middle picture. So the clean version is the picture without the filter.',
    options: [
      { id: 'off', label: 'Filter off', text: 'New players start with the art as it was drawn. 9-BIT VDP stays in the options.', recommended: true },
      { id: 'flat', label: '9-bit, no pattern', text: 'Fewer colours without the pattern, with colour patches on grey areas.' },
      { id: 'keep', label: 'Leave it', text: 'The pattern belongs to the Mega Drive look.' }
    ],
    size: 'S',
    files: 'GameSettings.ts, CameraEffects.ts',
    picture: { src: ditherPic, alt: 'The same street and Danny three times: fine checker pattern, colour patches, clean', caption: 'Now, 9-bit without pattern, filter off', crisp: true }
  },
  {
    id: 'w3-4-background',
    group: 'look',
    title: 'W3-3 and W3-4 look like the same stage',
    now: 'The same grill, palms and hot dog cart in the same order. Only the light differs, although W3-4 is announced as a checkerboard at sunset.',
    why: 'The picture before Ugly Sonic already shows how it should look.',
    options: [
      { id: 'paint', label: 'Paint its own', text: 'Three new layers for W3-4 in the style of that picture.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'One zone, two times of day.' }
    ],
    size: 'M',
    files: 'stageTemplates.ts, tools/build_stage_layers.py',
    tryIt: '?stage=w3-4',
    picture: { src: grillPic, alt: 'Stage W3-3 and stage W3-4 next to each other with the same grill and palms', caption: 'W3-3 and W3-4 today' }
  },
  {
    id: 'umlauts',
    group: 'look',
    title: 'The pixel font has no umlauts',
    now: 'ZURUECKBLEIBEN is correct and easy to read. Real umlauts would look more natural to German readers.',
    why: 'Sven and the U8 are the only ones who need them, and capital letters with UE are common on old arcade screens.',
    options: [
      { id: 'keep', label: 'Leave it', text: 'AE, OE, UE and SS stay.', recommended: true },
      { id: 'draw', label: 'Draw them', text: 'Seven new letters in both font sizes. The text check has to allow them.' }
    ],
    size: 'M',
    files: 'tools/build_fonts.py, tools/qa_asset_harness.py'
  },
  {
    id: 'fps',
    group: 'look',
    title: 'The picture stops at 60 frames a second',
    now: 'Game speed does not depend on the frame rate, so a 120 Hz screen could show smoother movement.',
    why: 'The sprites themselves change 10 to 24 times a second, so only the scrolling would gain.',
    options: [
      { id: 'keep', label: 'Stay at 60', text: 'Equal on every computer.', recommended: true },
      { id: 'try', label: 'Allow 120', text: 'First one fight and one race as a test.' }
    ],
    size: 'S',
    files: 'main.ts'
  },

  // ---------------------------------------------------------------- sound
  {
    id: 'boss-music',
    group: 'sound',
    title: 'Most bosses share one track',
    now: 'The same 20 second loop plays for Sven, Auld Jock, the Duke, Leeroy, Ugly Sonic, the owl and the Samurai pair. Baki, the Necromancer and the finale have their own.',
    why: 'Three more tracks give each world a voice of its own.',
    options: [
      { id: 'three', label: 'Three new tracks', text: 'One for Glasgow, one for the game worlds, one for the Samurai pair.', recommended: true },
      { id: 'one', label: 'One new track', text: 'For the four bosses of the game worlds.' },
      { id: 'keep', label: 'Leave it', text: 'One boss theme that everybody knows by the end.' }
    ],
    size: 'M',
    files: 'assets-src/music/briefs.json, worlds.ts'
  },
  {
    id: 'u8-music',
    group: 'sound',
    title: 'The Berlin U8 plays the Glasgow subway track',
    now: 'It fits a train, so it may be on purpose.',
    why: 'It works. If new music is made anyway, this is a good candidate.',
    options: [
      { id: 'keep', label: 'Leave it', text: 'A train is a train.', recommended: true },
      { id: 'own', label: 'Own track', text: 'Something colder and more electronic for Berlin.' }
    ],
    size: 'M',
    files: 'worlds.ts, assets-src/music/briefs.json',
    tryIt: '?stage=w1-3'
  },
  {
    id: 'state-sounds',
    group: 'sound',
    title: 'No sound for low health, a coin sound for a full super',
    now: 'Low health only pulses red at the edge. The full meter uses the sound of a pickup.',
    why: 'In the middle of a fight the eyes are on the enemies.',
    options: [
      { id: 'both', label: 'Both', text: 'A soft heartbeat, at most once a second, and a short rising sound for the super.', recommended: true },
      { id: 'super', label: 'Only the super', text: 'No heartbeat, it can become tiring.' },
      { id: 'keep', label: 'Leave it', text: 'There is enough to hear.' }
    ],
    size: 'S',
    files: 'sfx.ts, HudScene.ts, StageScene.ts'
  },

  // ---------------------------------------------------------------- words
  {
    id: 'birthday-headline',
    group: 'words',
    title: 'HAPPY BIRTHDAY is the smallest text on the last screen',
    now: 'The headline is TO BE CONTINUED. The wish is the last of four small lines that take turns at the bottom.',
    why: 'It is a birthday game. The joke about the sequel still works one line lower.',
    options: [
      { id: 'wish', label: 'The wish on top', text: 'HAPPY BIRTHDAY! as the headline, TO BE CONTINUED below it.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'The joke stays on top.' }
    ],
    size: 'S',
    files: 'EndingScene.ts',
    picture: { src: endingPic, alt: 'The ending with TO BE CONTINUED as headline, and the same picture with HAPPY BIRTHDAY as headline', caption: 'Today and proposed' }
  },
  {
    id: 'birthday-name',
    group: 'words',
    title: 'Her name could stand on the last screen',
    now: 'The wish has no name. The repository is public, so a name should not be written into it.',
    why: 'The name stays in the link that you send, and she stays unseen, as decided.',
    options: [
      { id: 'link', label: 'From the link', text: 'With ?for=NAME in the address the ending says HAPPY BIRTHDAY, NAME!', recommended: true },
      { id: 'keep', label: 'No name', text: 'The wish is for everybody.' }
    ],
    size: 'S',
    files: 'EndingScene.ts, BootScene.ts'
  },
  {
    id: 'double-lines',
    group: 'words',
    title: 'Two bosses say the same line twice in a row',
    now: 'Baki ends the cutscene with HOLD ON TO THE POLE and walks in with it again. The Duke does the same with YOU HAVE MY FULL ATTENTION.',
    why: 'The cutscene is the better place for both jokes.',
    options: [
      { id: 'entrance', label: 'New entrances', text: 'Baki: YOU ARE STILL ON MY TRAIN. The Duke: I HAVE WAITED LONGER FOR WORSE.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'Repeating it is part of the joke.' }
    ],
    size: 'S',
    files: 'bossEntrances.ts, cutscenes.ts',
    tryIt: '?stage=w1-3&boss=1'
  },
  {
    id: 'abs-boy',
    group: 'words',
    title: 'Arin asks for somebody nobody has met',
    now: 'W1-4 starts with ROUND TWO! WHERE IS ABS-BOY? The name appears nowhere before.',
    why: 'The new line explains itself.',
    options: [
      { id: 'new', label: 'New line', text: 'ROUND TWO! WHERE IS THE BOY WITH THE ABS?', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'It is Arin. He makes up names.' }
    ],
    size: 'S',
    files: 'banter.ts'
  },

  {
    id: 'grumps-banter',
    group: 'words',
    title: 'Give Dan and Arin time to make each other laugh',
    now: 'Only one of the 24 cutscenes gives them three turns in a row. At Green Grill, Arin sits down, Dan asks about the road and Brian sends a fax.',
    why: 'The picture already has a fax machine. Arin wants proof that the game is unfair, and Brian can supply 847 pages of it.',
    options: [
      { id: 'riff', label: 'Let them riff', text: 'Arin asks Dan to leave the walkthrough alone. Dan agrees. Arin adds "Just look up if other people are mad." Brian gets page 1 of 847. Give the prams and the U8 the same back and forth.', recommended: true },
      { id: 'fax', label: 'Just the fax', text: 'Try the exchange in Green Grill and leave Berlin alone.' },
      { id: 'keep', label: 'Keep the one-liners', text: 'Each fighter gets a separate joke.' }
    ],
    size: 'S',
    files: 'cutscenes.ts, banter.ts',
    tryIt: '?cutscene=sonic_level'
  },
  {
    id: 'combat-chatter',
    group: 'words',
    title: 'How often should the team celebrate a combo or a clear?',
    now: 'In one automated co-op run with Arin and Jimothy, four lines filled 62 of 91 banter boxes. EVERY DAY IS CHEST DAY! came up 18 times.',
    why: 'A trial of the quieter setting brought those 62 boxes down to 13. The hits, score and combo sounds still celebrate every fight.',
    options: [
      { id: 'sparse', label: 'One per stage', text: 'Allow one generic combo or wave cheer per stage. Retire each line for the rest of that world. Keep reactions to specific events.', recommended: true },
      { id: 'variety', label: 'More variety', text: 'Keep the frequency, rotate a larger set of lines and let a teammate react.' },
      { id: 'events', label: 'Events only', text: 'Drop generic cheers. Save the box for stage jokes, assists, pickups and bosses.' }
    ],
    size: 'M',
    files: 'banter.ts, BanterOverlay.ts, StageScene.ts, HudScene.ts',
    tryIt: '?stage=w1-1&hero=arin'
  },
  {
    id: 'dinosaur-credit',
    group: 'words',
    title: 'Arin drew the dinosaur that is trying to kill him',
    now: 'Lucia tells the crew to shoot. Arin recognises his drawing, but Jason can take his place if the sharks arrive early.',
    why: 'Arin just gave Danny grief for releasing the Kraken. Now Danny gets a turn. Both lines fit the two existing race cues.',
    options: [
      { id: 'pair', label: 'Let Danny ask', text: '"Arin, why\'d you draw him with lasers?" "I didn\'t know I\'d be down here!" Give them both slots and let the sharks arrive quietly.', recommended: true },
      { id: 'credit', label: 'Keep the year', text: 'Keep Lucia and the 2011 animation credit. Let Jason speak only if there is time afterwards.' }
    ],
    size: 'S',
    files: 'banter.ts, VerticalRaceScene.ts',
    tryIt: '?stage=w3-r&boss=1'
  },
  {
    id: 'brian-best-friend',
    group: 'words',
    title: 'Why does Brian pick Danny up by the ankles?',
    now: 'Brian has a better idea than the power of love. The picture already shows Danny upside down before he asks why.',
    why: 'Brian can tell Danny he loves him with one nod. Danny can still be delighted about it while getting hit in the face.',
    options: [
      { id: 'love', label: 'The power of love works', text: 'Danny says "I said hit him with the thing you love most." Brian nods. When the Necromancer yells "Stop hitting me with your friend!", Danny yells "Best friend!" on the last hit.', recommended: true },
      { id: 'keep', label: 'One more for the choir', text: 'Keep Brian solving the problem with brute force and getting the last hit to himself.' }
    ],
    size: 'S',
    files: 'cutscenes.ts',
    tryIt: '?cutscene=necro_rises'
  },
  {
    id: 'comedy-tone',
    group: 'words',
    title: 'How blue should the birthday jokes get?',
    now: 'The fighting is outrageous, but the dialogue is very polite. When Arin meets Arin Neverbone he asks why they have the same face.',
    why: 'A little innuendo gives the band its swagger. A rare swear lands harder when Danny has just been very sweet.',
    options: [
      { id: 'selective', label: 'A couple of big swings', text: 'Neverbone says "I\'m you without the impure thoughts." Arin says "I\'m having one about us right now." Save the strongest language for the cathedral.', recommended: true },
      { id: 'innuendo', label: 'Innuendo only', text: 'Keep the flirting. Let Danny yell "OW! MY TEETH!" without swearing.' },
      { id: 'clean', label: 'Keep it clean', text: 'Stay with slapstick, the nine o\'clock bedtime and increasingly personal arguments with the controls.' }
    ],
    size: 'S',
    files: 'bossEntrances.ts, cutscenes.ts',
    tryIt: '?stage=w4-1&boss=1'
  },
  {
    id: 'second-solo',
    group: 'words',
    title: 'Who gets the second solo in Happy Birthday?',
    now: 'The birthday girl goes for drinks and comes back with a joke about the queue. The eyes behind her belong to the sequel.',
    why: 'An absurdly long birthday song gives the band a reason to be here. The last joke belongs to the guest of honour.',
    options: [
      { id: 'solo', label: 'Save her solo', text: 'She left during the guitar solo. Danny asks "Which one?" Rowling cuts the second solo, the one the birthday girl plays. Back in the doorway she introduces the eyes as her drummer.', recommended: true },
      { id: 'queue', label: 'Keep the queue', text: 'Keep the Berlin bar callback and let her introduce the eyes as her plus one.' },
      { id: 'keep', label: 'Keep the sequel tease', text: 'Leave her three lines and the song as they are.' }
    ],
    size: 'M',
    files: 'cutscenes.ts, EndingScene.ts, bossEntrances.ts',
    tryIt: '?cutscene=grand_ending'
  },

  // ---------------------------------------------------------------- site
  {
    id: 'parody-note',
    group: 'site',
    title: 'The game does not say that it is a fan game',
    now: 'The title screen reads (C) 199X GRUMP & NSP ARCADE. The README now says that this is an unofficial fan parody, the game itself does not.',
    why: 'Real people and well-known characters appear in it, and the site is public. This is a precaution, not legal advice.',
    options: [
      { id: 'title', label: 'Title and ending', text: 'UNOFFICIAL FAN GAME in place of the copyright line, and one line in the ending.', recommended: true },
      { id: 'ending', label: 'Only the ending', text: 'The joke copyright on the title stays.' },
      { id: 'keep', label: 'README is enough', text: 'Nothing in the game.' }
    ],
    size: 'S',
    files: 'TitleScene.ts, EndingScene.ts'
  },
  {
    id: 'code-licence',
    group: 'site',
    title: 'The repository has no licence',
    now: 'Without one, others may look at the code but not use it.',
    why: 'Nothing has to change unless you want others to build on it.',
    options: [
      { id: 'none', label: 'No licence', text: 'All rights stay with you.', recommended: true },
      { id: 'mit', label: 'MIT for the code', text: 'Others may use the code. Art, music and names are excluded.' }
    ],
    size: 'S',
    files: 'LICENSE'
  },
  {
    id: 'public-studio',
    group: 'site',
    title: 'Studio and Music Lab are on the public site',
    now: 'Players do not see a link to them, but the README has one, and anybody with the address can read the story notes here.',
    why: 'You use this page online, and it holds nothing private. Only spoilers.',
    options: [
      { id: 'keep', label: 'Keep them online', text: 'Nothing changes.', recommended: true },
      { id: 'unlist', label: 'Remove the README links', text: 'Online, but only for people who know the address.' },
      { id: 'local', label: 'Only on your computer', text: 'The public build leaves them out. You open them with npm run dev.' }
    ],
    size: 'S',
    files: 'README.md, deploy-pages.yml, package.json'
  },
  {
    id: 'webp',
    group: 'site',
    title: 'The first load is 14 MB',
    now: 'About 11 seconds on a slow home line. The loading screen now shows a percentage and offers a retry.',
    why: 'Two megabytes less are hard to notice, and every tool here writes PNG.',
    options: [
      { id: 'keep', label: 'Leave it', text: 'PNG everywhere.', recommended: true },
      { id: 'webp', label: 'WebP', text: 'The build converts all art without loss and saves about 16 percent.' }
    ],
    size: 'M',
    files: 'vite.config.ts, AssetRegistry.ts'
  },

  // ---------------------------------------------------------------- later
  {
    id: 'attract-mode',
    group: 'later',
    title: 'The title screen waits in silence',
    now: 'On a television at a party nothing invites anybody to pick up the pad.',
    why: 'Small, and made for exactly that evening.',
    options: [
      { id: 'pose', label: 'Poses', text: 'After 20 seconds the four heroes pose and PRESS ANY BUTTON blinks.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'The rain is mood enough.' }
    ],
    size: 'S',
    files: 'TitleScene.ts'
  },
  {
    id: 'initials',
    group: 'later',
    title: 'Winners cannot enter three letters',
    now: 'Every record is called DAN, BRI, ARI or JIM, so nobody can see who set it.',
    why: 'At a party the list is only fun with real initials.',
    options: [
      { id: 'enter', label: 'Three letters', text: 'The ending asks for them when a run reaches the top five.', recommended: true },
      { id: 'keep', label: 'Leave it', text: 'The hero is the name.' }
    ],
    size: 'M',
    files: 'RunResults.ts, EndingScene.ts'
  },
  {
    id: 'late-join',
    group: 'later',
    title: 'A guest cannot step in during a run',
    now: 'A second pad does nothing in a one-player run.',
    why: 'Large, and CONTINUE makes a new start cheap.',
    options: [
      { id: 'keep', label: 'Not now', text: 'Start a co-op run instead.', recommended: true },
      { id: 'stage', label: 'At the next stage', text: 'A press on the second pad joins when the next stage starts.' }
    ],
    size: 'L',
    files: 'SessionStore.ts, StageScene.ts, HudScene.ts'
  },
  {
    id: 'roaming-boss',
    group: 'later',
    title: 'Code for a boss who chases the crew through a whole level',
    now: 'A camera class and several types were prepared for such a stage. Nothing uses them.',
    why: 'Git remembers them. Unused code has to be read and updated by everybody.',
    options: [
      { id: 'delete', label: 'Delete it', text: 'About 300 lines go. The idea stays in the refactor document.', recommended: true },
      { id: 'keep', label: 'Keep it', text: 'The stage will be built one day.' }
    ],
    size: 'S',
    files: 'CameraDirector2D.ts, types/game.ts, StageRouter.ts'
  }
];
