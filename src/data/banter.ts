import type { FighterId, HudBanterPayload } from '../types/game';

/**
 * In-Stage Mid-Combat & Race Comic Banter Quips (v2.0 — gated by `inStageBanter`).
 *
 * All lines are strictly printable ASCII (32..126), ALL CAPS, <= 46 chars so
 * they wrap cleanly inside the 192x50 bottom-right BanterOverlay with zero overflow.
 */

export type BanterTrigger =
  | 'stage_start'
  | 'wave_clear'
  | 'hero_swap'
  | 'assist_call'
  | 'weapon_pickup'
  | 'boss_phase'
  | 'high_combo';

export interface BanterEntry {
  id: string;
  trigger: BanterTrigger;
  /** Optional match key: stageId, FighterId, WeaponType, boss EnemyType, or a race boss. */
  key?: string;
  speaker: string;
  speakerHeroId?: FighterId;
  portraitKey: string;
  accentColor: number;
  text: string;
  mood?: 0 | 1 | 2;
  priority?: boolean;
}

const DANNY = { speaker: 'DANNY', speakerHeroId: 'danny' as FighterId, portraitKey: 'portrait-danny', accentColor: 0x3fa9f5 };
const BRIAN = { speaker: 'BRIAN', speakerHeroId: 'brian' as FighterId, portraitKey: 'portrait-brian', accentColor: 0xe63946 };
const ARIN = { speaker: 'ARIN', speakerHeroId: 'arin' as FighterId, portraitKey: 'portrait-arin', accentColor: 0xf59e0b };
const JIMOTHY = { speaker: 'JIMOTHY', speakerHeroId: 'jimothy' as FighterId, portraitKey: 'portrait-jimothy', accentColor: 0x9bd36a };

export const IN_STAGE_BANTER: readonly BanterEntry[] = [
  // ---- stage_start ----
  { id: 'start_w1_1', trigger: 'stage_start', key: 'w1-1', ...ARIN, text: 'I ORDERED A COFFEE AND GOT A LECTURE!', mood: 1 },
  { id: 'start_w1_2', trigger: 'stage_start', key: 'w1-2', ...DANNY, text: 'THIS QUEUE HAS ITS OWN POSTCODE!', mood: 1 },
  { id: 'start_w1_3', trigger: 'stage_start', key: 'w1-3', ...ARIN, text: 'DOES ANYBODY HERE HAVE A TICKET? WE DO!', mood: 1 },
  { id: 'start_w1_4', trigger: 'stage_start', key: 'w1-4', ...ARIN, text: 'ROUND TWO! WHERE IS ABS-BOY?', mood: 2 },
  { id: 'start_w2_1', trigger: 'stage_start', key: 'w2-1', ...DANNY, text: 'GLASGOW RAIN! MY HAIR IS GAINING VOLUME!', mood: 1 },
  { id: 'start_w2_2', trigger: 'stage_start', key: 'w2-2', ...BRIAN, text: '... (LOOKS AT THE EMPTY PLINTH.)', mood: 0 },
  { id: 'start_w2_r', trigger: 'stage_start', key: 'w2-r', ...DANNY, text: 'EXIT MEANS EXIT! HOLD ON!', mood: 2, priority: true },
  { id: 'start_w2_3', trigger: 'stage_start', key: 'w2-3', ...ARIN, text: 'THE TUNNEL ENDS IN A CLIFF. WHO KNEW?', mood: 1 },
  { id: 'start_w3_1', trigger: 'stage_start', key: 'w3-1', ...DANNY, text: 'WHY IS EVERYONE SHOUTING LFG AT ME?', mood: 1 },
  { id: 'start_w3_2', trigger: 'stage_start', key: 'w3-2', ...ARIN, text: 'MANY WHELPS! HANDLE IT!', mood: 2 },
  { id: 'start_w3_3', trigger: 'stage_start', key: 'w3-3', ...ARIN, text: 'I WAS BORN FOR THIS! ...I HAVE A STITCH.', mood: 1 },
  { id: 'start_w3_4', trigger: 'stage_start', key: 'w3-4', ...DANNY, text: 'NICE SUNSET. WHY DO I FEEL WATCHED?', mood: 0 },
  { id: 'start_w3_5', trigger: 'stage_start', key: 'w3-5', ...ARIN, text: 'CLAY POTS! SMASH THEM ALL! NOT THE CHICKEN!', mood: 2 },
  { id: 'start_w3_6', trigger: 'stage_start', key: 'w3-6', ...DANNY, text: 'IS THERE A CHOIR SINGING IN LATIN?', mood: 1 },
  { id: 'start_w3_7', trigger: 'stage_start', key: 'w3-7', ...DANNY, text: 'SUN! BEACH! THAT MAN HAS AN ALLIGATOR!', mood: 2 },
  { id: 'start_w3_r', trigger: 'stage_start', key: 'w3-r', ...DANNY, text: 'I AM DRIVING! I DO NOT KNOW HOW I AM DRIVING!', mood: 2, priority: true },
  { id: 'start_w4_1', trigger: 'stage_start', key: 'w4-1', ...ARIN, text: 'A WHOLE FLEET, AND NOT ONE EDITOR!', mood: 2 },
  { id: 'start_w4_2', trigger: 'stage_start', key: 'w4-2', ...BRIAN, text: '... (LOCKS EYES WITH THE QUILL.)', mood: 2 },

  // ---- wave_clear (7) ----
  { id: 'wc_danny_1', trigger: 'wave_clear', ...DANNY, text: 'NAILED IT! HIGH FIVES ALL AROUND!', mood: 1, priority: true },
  { id: 'wc_danny_2', trigger: 'wave_clear', ...DANNY, text: 'THAT WAS SO ROCK N ROLL MY CAPE SHIVERED!', mood: 1, priority: true },
  { id: 'wc_arin_1', trigger: 'wave_clear', ...ARIN, text: 'EVERY DAY IS CHEST DAY!', mood: 2, priority: true },
  { id: 'wc_arin_2', trigger: 'wave_clear', ...ARIN, text: 'BOOM! GET OUTTA MY FRAME, BOZOS!', mood: 2, priority: true },
  { id: 'wc_brian_1', trigger: 'wave_clear', ...BRIAN, text: '... (WIPES ONE SPECK OFF HIS SCARF.)', mood: 0, priority: true },
  { id: 'wc_brian_2', trigger: 'wave_clear', ...BRIAN, text: '... (CASUALLY COUNTS SURVIVORS: ZERO.)', mood: 0, priority: true },
  { id: 'wc_jimothy_1', trigger: 'wave_clear', ...JIMOTHY, text: '*CHECKS THEIR POCKETS FOR SNACKS*', mood: 0, priority: true },
  { id: 'wc_jimothy_2', trigger: 'wave_clear', ...JIMOTHY, text: '*WASHES PAWS IN A PUDDLE*', mood: 0, priority: true },
  { id: 'vr_clear_danny', trigger: 'wave_clear', key: 'w3-r', ...DANNY, text: 'WE LANDED! NOBODY ASK HOW! WE LANDED!', mood: 2, priority: true },

  // ---- hero_swap (7) ----
  { id: 'swap_danny_1', trigger: 'hero_swap', key: 'danny', ...DANNY, text: 'MY TURN! TIME FOR MAXIMUM GLAM!', mood: 1 },
  { id: 'swap_danny_2', trigger: 'hero_swap', key: 'danny', ...DANNY, text: "TAG ME IN! LET'S HARMONIZE SOME FACES!", mood: 2 },
  { id: 'swap_brian_1', trigger: 'hero_swap', key: 'brian', ...BRIAN, text: '... (APPEARS WITHOUT MAKING A SOUND.)', mood: 0 },
  { id: 'swap_brian_2', trigger: 'hero_swap', key: 'brian', ...BRIAN, text: '... (STARE INTENSIFIES BY 400 PERCENT.)', mood: 2 },
  { id: 'swap_arin_1', trigger: 'hero_swap', key: 'arin', ...ARIN, text: 'MOVE OVER! CHIN PHYSICS INCOMING!', mood: 2 },
  { id: 'swap_arin_2', trigger: 'hero_swap', key: 'arin', ...ARIN, text: "OH, IT'S ON NOW! WATCH THIS COMBO!", mood: 2 },
  { id: 'swap_jimothy_1', trigger: 'hero_swap', key: 'jimothy', ...JIMOTHY, text: '*TROTS IN AS IF HE OWNS THE STREET*', mood: 1 },
  { id: 'swap_jimothy_2', trigger: 'hero_swap', key: 'jimothy', ...JIMOTHY, text: '*PUTS DOWN THE SANDWICH. SLOWLY.*', mood: 2 },
  { id: 'vr_swap_arin', trigger: 'hero_swap', key: 'w3-r_arin', ...ARIN, text: 'MY TURN TO DRIVE! SEAT IS STILL WARM!', mood: 2 },

  // ---- assist_call (3) ----
  { id: 'assist_danny', trigger: 'assist_call', key: 'danny', ...DANNY, text: 'DRIVE-BY STARLIGHT! YOU GOT THIS, PAL!', mood: 2 },
  { id: 'assist_brian', trigger: 'assist_call', key: 'brian', ...BRIAN, text: '... (BLINKS BEHIND THEM. STRIKES. GONE.)', mood: 2 },
  { id: 'assist_arin', trigger: 'assist_call', key: 'arin', ...ARIN, text: 'GRUMP DROP! YOU OWED ME ONE FOR THAT!', mood: 2 },
  { id: 'assist_jimothy', trigger: 'assist_call', key: 'jimothy', ...JIMOTHY, text: '*LEAVES HIS SNACK. THIS IS PERSONAL.*', mood: 2 },

  // ---- weapon_pickup (11) ----
  { id: 'wpn_cone_bat', trigger: 'weapon_pickup', key: 'cone_bat', ...DANNY, text: 'TRAFFIC MANAGEMENT! NICE SWING!', mood: 1 },
  { id: 'wpn_lead_pipe', trigger: 'weapon_pickup', key: 'lead_pipe', ...ARIN, text: 'CLASSIC BEAT EM UP PIPE! NEVER FAILS!', mood: 1 },
  { id: 'wpn_kunai', trigger: 'weapon_pickup', key: 'kunai', ...BRIAN, text: '... (APPROVES OF SHARP METAL.)', mood: 0 },
  { id: 'wpn_club_mate', trigger: 'weapon_pickup', key: 'club_mate', ...ARIN, text: 'CAFFEINE BOTTLE! SMASH IT ON EM!', mood: 2 },
  { id: 'wpn_ubahn_baton', trigger: 'weapon_pickup', key: 'ubahn_baton', ...DANNY, text: 'NEON STROBE BATON! PURE BERLIN DISCO!', mood: 1 },
  { id: 'wpn_hero_sword', trigger: 'weapon_pickup', key: 'hero_sword', ...ARIN, text: 'HYAAAH! NOW WATCH ME CUT SOME GRASS!', mood: 2 },
  { id: 'wpn_buster_blade', trigger: 'weapon_pickup', key: 'buster_blade', ...DANNY, text: 'WHOA! THAT SWORD IS BIGGER THAN ARIN!', mood: 1 },
  { id: 'vr_spread_danny', trigger: 'weapon_pickup', key: 'vr_spread', ...DANNY, text: 'SPREAD SHOT ORB! NOW WE HAVE POWER!', mood: 2 },
  { id: 'vr_spread_arin', trigger: 'weapon_pickup', key: 'vr_spread', ...ARIN, text: 'TRIPLE-WIDE LASERS! EAT THIS, HELICOPTERS!', mood: 2 },
  { id: 'vr_shield_brian', trigger: 'weapon_pickup', key: 'vr_shield', ...BRIAN, text: '... (ACTIVATES GOLDEN AEGIS. FEELS NOTHING.)', mood: 0 },
  { id: 'vr_shield_danny', trigger: 'weapon_pickup', key: 'vr_shield', ...DANNY, text: 'SHIELD BUBBLE UP! MY HAIR IS NOW INVINCIBLE!', mood: 1 },

  // ---- boss_phase (5) ----
  { id: 'boss_jk_mutate', trigger: 'boss_phase', key: 'jk_mutate', speaker: 'J.K. ROWLING', portraitKey: 'portrait-jk', accentColor: 0xc084fc, text: 'THEN I SHALL CHANGE THE GENRE.', mood: 2, priority: true },
  { id: 'boss_jk_beast', trigger: 'boss_phase', key: 'jk_beast', ...ARIN, text: 'WHICH HEAD DO I PUNCH?! WHICH HEAD?!', mood: 2, priority: true },
  { id: 'boss_escape', trigger: 'boss_phase', key: 'escape', ...DANNY, text: 'SHE IS DOWN! TO THE CAR! RUN!', mood: 2, priority: true },
  { id: 'boss_necro_love', trigger: 'boss_phase', key: 'necro_love', ...DANNY, text: 'SERIOUSLY. TRY LOVE. JUST ONCE.', mood: 1, priority: true },
  { id: 'boss_epilogue_chin', trigger: 'boss_phase', key: 'epilogue_chin', ...ARIN, text: 'YOU CANNOT DODGE IT! IT IS UNAVOIDABLE!', mood: 2, priority: true },
  { id: 'boss_duke', trigger: 'boss_phase', key: 'duke', ...DANNY, text: 'HE IS OFF THE HORSE! STILL DO NOT MENTION IT!', mood: 2, priority: true },
  { id: 'boss_kraken_arin', trigger: 'boss_phase', key: 'kraken', ...ARIN, text: 'WHO RELEASED THE KRAKEN?!', mood: 2, priority: true },
  { id: 'boss_kraken_danny', trigger: 'boss_phase', key: 'kraken_guilt', ...DANNY, text: 'I DID. ONCE. HE ATE MY KINGDOM.', mood: 1, priority: true },
  { id: 'boss_golem', trigger: 'boss_phase', key: 'golem', speaker: 'LUCIA', portraitKey: 'portrait-lucia', accentColor: 0xfb7185, text: 'THERE IS A DINOSAUR ON THAT SHIP. SHOOT IT.', mood: 1, priority: true },
  { id: 'boss_dino_arin', trigger: 'boss_phase', key: 'dino_artist', ...ARIN, text: 'I KNOW HIM! I DREW HIM IN 2011!', mood: 2, priority: true },
  { id: 'vr_golem_p2', trigger: 'boss_phase', key: 'golem_p2', speaker: 'JASON', portraitKey: 'portrait-jason', accentColor: 0x2dd4bf, text: 'FLYING SHARKS. FINE. WE HAVE THOSE HERE.', mood: 1, priority: true },

  // ---- high_combo (5) ----
  { id: 'combo_danny_1', trigger: 'high_combo', ...DANNY, text: 'TEN-HIT SYMPHONY! PURE SPANDEX MAGIC!', mood: 2 },
  { id: 'combo_arin_1', trigger: 'high_combo', ...ARIN, text: 'UNSTOPPABLE! CLIP THAT! CLIP THAT NOW!', mood: 2 },
  { id: 'combo_brian_1', trigger: 'high_combo', ...BRIAN, text: '... (NODS ONCE. HIGHEST POSSIBLE PRAISE.)', mood: 0 },
  { id: 'combo_jimothy_1', trigger: 'high_combo', ...JIMOTHY, text: '*PROUD CHITTERING*', mood: 2 },
  { id: 'combo_danny_2', trigger: 'high_combo', ...DANNY, text: 'OUTRAGEOUS COMBO! THE CROWD GOES WILD!', mood: 2 },
  { id: 'vr_wind_arin', trigger: 'high_combo', key: 'w3-r', ...ARIN, text: 'BOOST! THE CAR IS SCREAMING! SO AM I!', mood: 2 }
];

let pickCursor = 0;

/**
 * Picks a matching in-stage banter line and formats it as a `HudBanterPayload`
 * ready to emit via `scene.events.emit('hud:banter', payload)`.
 */
export function pickBanterPayload(
  trigger: BanterTrigger,
  key?: string,
  preferHeroId?: FighterId
): HudBanterPayload | null {
  const exact = key
    ? IN_STAGE_BANTER.filter((e) => e.trigger === trigger && e.key === key)
    : [];
  let pool = exact.length > 0 ? exact : IN_STAGE_BANTER.filter((e) => e.trigger === trigger && !e.key);
  if (pool.length === 0) return null;

  if (preferHeroId && pool.length > 1) {
    const heroMatches = pool.filter((e) => e.speakerHeroId === preferHeroId);
    if (heroMatches.length > 0) pool = heroMatches;
  }

  const chosen = pool[pickCursor++ % pool.length];
  return {
    id: chosen.id,
    speaker: chosen.speaker,
    portraitKey: chosen.portraitKey,
    accentColor: chosen.accentColor,
    text: chosen.text,
    mood: chosen.mood ?? 1,
    priority: chosen.priority
  };
}
