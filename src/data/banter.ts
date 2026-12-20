import type { FighterId, HudBanterPayload } from '../types/game';

/**
 * In-Stage Mid-Combat & Race Comic Banter Quips (v2.0 — gated by `inStageBanter`).
 *
 * All 52 lines are strictly printable ASCII (32..126), ALL CAPS, <= 46 chars so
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
  /** Optional match key: stageId, FighterId, WeaponType, boss EnemyType, or 'turret'/'golem'. */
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

export const IN_STAGE_BANTER: readonly BanterEntry[] = [
  // ---- stage_start (11) ----
  { id: 'start_w1_1', trigger: 'stage_start', key: 'w1-1', ...DANNY, text: 'GLASGOW RAIN! MY HAIR IS GAINING VOLUME!', mood: 1 },
  { id: 'start_w1_2', trigger: 'stage_start', key: 'w1-2', ...ARIN, text: 'WATCH YOUR FOOD! SEAGULL RADAR ENGAGED!', mood: 2 },
  { id: 'start_w1_3', trigger: 'stage_start', key: 'w1-3', ...BRIAN, text: '... (GLARES AT THE VIOLET CLYDE RIFT.)', mood: 0 },
  { id: 'start_w2_1', trigger: 'stage_start', key: 'w2-1', ...ARIN, text: 'KREUZBERG! SMELLS LIKE DONER AND TECHNO!', mood: 1 },
  { id: 'start_w2_2', trigger: 'stage_start', key: 'w2-2', ...DANNY, text: 'WHOA, THE U8 EXPRESS IS HAULING SERIOUS BUTT!', mood: 1 },
  { id: 'start_w2_3', trigger: 'stage_start', key: 'w2-3', ...ARIN, text: 'CORVID POWER! NOW WERE READY FOR ABS-BOY!', mood: 2 },
  { id: 'start_w2_r', trigger: 'stage_start', key: 'w2-r', ...DANNY, text: 'ENGINES HOT! JUMP THE BARRIERS AND BLAST EM!', mood: 2, priority: true },
  { id: 'start_w3_1', trigger: 'stage_start', key: 'w3-1', ...ARIN, text: 'CLAY POTS EVERYWHERE! SMASH THEM ALL!', mood: 2 },
  { id: 'start_w3_2', trigger: 'stage_start', key: 'w3-2', ...DANNY, text: 'AIRSHIP DECK! THIS GUITAR SOLO WRITES ITSELF!', mood: 1 },
  { id: 'start_w3_r', trigger: 'stage_start', key: 'w3-r', ...DANNY, text: 'STRAIGHT UP THE SPIRE! BLAST THOSE GARGOYLES!', mood: 2, priority: true },
  { id: 'start_w3_3', trigger: 'stage_start', key: 'w3-3', ...BRIAN, text: '... (LOCKS EYES WITH THE CURSED QUILL.)', mood: 2 },

  // ---- wave_clear (7) ----
  { id: 'wc_danny_1', trigger: 'wave_clear', ...DANNY, text: 'NAILED IT! HIGH FIVES ALL AROUND!', mood: 1, priority: true },
  { id: 'wc_danny_2', trigger: 'wave_clear', ...DANNY, text: 'THAT WAS SO ROCK N ROLL MY CAPE SHIVERED!', mood: 1, priority: true },
  { id: 'wc_arin_1', trigger: 'wave_clear', ...ARIN, text: 'WHO IS THE VIDEO GAME BOY?! I AM!', mood: 2, priority: true },
  { id: 'wc_arin_2', trigger: 'wave_clear', ...ARIN, text: 'BOOM! GET OUTTA MY FRAME, BOZOS!', mood: 2, priority: true },
  { id: 'wc_brian_1', trigger: 'wave_clear', ...BRIAN, text: '... (WIPES ONE SPECK OFF HIS SCARF.)', mood: 0, priority: true },
  { id: 'wc_brian_2', trigger: 'wave_clear', ...BRIAN, text: '... (CASUALLY COUNTS SURVIVORS: ZERO.)', mood: 0, priority: true },
  { id: 'vr_clear_danny', trigger: 'wave_clear', key: 'w3-r', ...DANNY, text: 'SUMMIT REACHED! READY FOR THE FINAL SHOWDOWN!', mood: 2, priority: true },

  // ---- hero_swap (7) ----
  { id: 'swap_danny_1', trigger: 'hero_swap', key: 'danny', ...DANNY, text: 'MY TURN! TIME FOR MAXIMUM GLAM!', mood: 1 },
  { id: 'swap_danny_2', trigger: 'hero_swap', key: 'danny', ...DANNY, text: 'TAG ME IN! LETS HARMONIZE SOME FACES!', mood: 2 },
  { id: 'swap_brian_1', trigger: 'hero_swap', key: 'brian', ...BRIAN, text: '... (APPEARS WITHOUT MAKING A SOUND.)', mood: 0 },
  { id: 'swap_brian_2', trigger: 'hero_swap', key: 'brian', ...BRIAN, text: '... (STARE INTENSIFIES BY 400 PERCENT.)', mood: 2 },
  { id: 'swap_arin_1', trigger: 'hero_swap', key: 'arin', ...ARIN, text: 'MOVE OVER! CHIN PHYSICS INCOMING!', mood: 2 },
  { id: 'swap_arin_2', trigger: 'hero_swap', key: 'arin', ...ARIN, text: 'OH ITS ON NOW! WATCH THIS COMBO!', mood: 2 },
  { id: 'vr_swap_arin', trigger: 'hero_swap', key: 'w3-r_arin', ...ARIN, text: 'MY TURN TO PILOT! MAXIMUM FIREBALL SPREAD!', mood: 2 },

  // ---- assist_call (3) ----
  { id: 'assist_danny', trigger: 'assist_call', key: 'danny', ...DANNY, text: 'DRIVE-BY STARLIGHT! YOU GOT THIS, PAL!', mood: 2 },
  { id: 'assist_brian', trigger: 'assist_call', key: 'brian', ...BRIAN, text: '... (BLINKS BEHIND THEM. STRIKES. GONE.)', mood: 2 },
  { id: 'assist_arin', trigger: 'assist_call', key: 'arin', ...ARIN, text: 'GRUMP DROP! YOU OWED ME ONE FOR THAT!', mood: 2 },

  // ---- weapon_pickup (11) ----
  { id: 'wpn_cone_bat', trigger: 'weapon_pickup', key: 'cone_bat', ...DANNY, text: 'DUKE STREET JUSTICE! NICE SWING!', mood: 1 },
  { id: 'wpn_lead_pipe', trigger: 'weapon_pickup', key: 'lead_pipe', ...ARIN, text: 'CLASSIC BEAT EM UP PIPE! NEVER FAILS!', mood: 1 },
  { id: 'wpn_kunai', trigger: 'weapon_pickup', key: 'kunai', ...BRIAN, text: '... (APPROVES OF SHARP METAL.)', mood: 0 },
  { id: 'wpn_club_mate', trigger: 'weapon_pickup', key: 'club_mate', ...ARIN, text: 'CAFFEINE BOTTLE! SMASH IT ON EM!', mood: 2 },
  { id: 'wpn_ubahn_baton', trigger: 'weapon_pickup', key: 'ubahn_baton', ...DANNY, text: 'NEON STROBE BATON! PURE BERLIN DISCO!', mood: 1 },
  { id: 'wpn_hero_sword', trigger: 'weapon_pickup', key: 'hero_sword', ...ARIN, text: 'HYAAAH! NOW WATCH ME CUT SOME GRASS!', mood: 2 },
  { id: 'wpn_buster_blade', trigger: 'weapon_pickup', key: 'buster_blade', ...DANNY, text: 'WHOA! THAT SWORD IS BIGGER THAN ARIN!', mood: 1 },
  { id: 'vr_spread_danny', trigger: 'weapon_pickup', key: 'vr_spread', ...DANNY, text: 'SPREAD SHOT ORB! NOW WERE PLAYING WITH POWER!', mood: 2 },
  { id: 'vr_spread_arin', trigger: 'weapon_pickup', key: 'vr_spread', ...ARIN, text: 'TRIPLE-WIDE LASERS! EAT THIS, FLOATING PAGES!', mood: 2 },
  { id: 'vr_shield_brian', trigger: 'weapon_pickup', key: 'vr_shield', ...BRIAN, text: '... (ACTIVATES GOLDEN AEGIS. FEELS NOTHING.)', mood: 0 },
  { id: 'vr_shield_danny', trigger: 'weapon_pickup', key: 'vr_shield', ...DANNY, text: 'SHIELD BUBBLE UP! MY HAIR IS NOW INVINCIBLE!', mood: 1 },

  // ---- boss_phase (8) ----
  { id: 'boss_conehead', trigger: 'boss_phase', key: 'conehead', ...DANNY, text: 'HE HAS A CONE HELM?! AIM FOR THE STRIPES!', mood: 2, priority: true },
  { id: 'boss_sven', trigger: 'boss_phase', key: 'sven', ...ARIN, text: 'FINE, WE DIDNT WANNA ENTER YOUR CLUB ANYWAY!', mood: 2, priority: true },
  { id: 'boss_baki', trigger: 'boss_phase', key: 'baki', ...DANNY, text: 'WAIT, WHY IS HE DODGING MY PUNCHES SO FAST?!', mood: 1, priority: true },
  { id: 'boss_yujiro', trigger: 'boss_phase', key: 'yujiro', ...ARIN, text: 'UH DANNY?! THAT GUY HAS A DEMON ON HIS BACK!', mood: 2, priority: true },
  { id: 'boss_jk', trigger: 'boss_phase', key: 'jk', ...DANNY, text: 'PHASE TWO?! DODGE THOSE RETCON METEORS!', mood: 2, priority: true },
  { id: 'boss_turret', trigger: 'boss_phase', key: 'turret', ...ARIN, text: 'SHOOT THAT FLYING QUILL-TURRET OUTTA THE SKY!', mood: 2, priority: true },
  { id: 'boss_golem', trigger: 'boss_phase', key: 'golem', ...ARIN, text: 'GIANT STONE GOLEM! AIM RIGHT FOR ITS CORE!', mood: 2, priority: true },
  { id: 'vr_golem_p2', trigger: 'boss_phase', key: 'golem_p2', ...BRIAN, text: '... (DODGES EVERY LASER WITHOUT BLINKING.)', mood: 2, priority: true },

  // ---- high_combo (5) ----
  { id: 'combo_danny_1', trigger: 'high_combo', ...DANNY, text: 'TEN-HIT SYMPHONY! PURE SPANDEX MAGIC!', mood: 2 },
  { id: 'combo_arin_1', trigger: 'high_combo', ...ARIN, text: 'UNSTOPPABLE! CLIP THAT! CLIP THAT NOW!', mood: 2 },
  { id: 'combo_brian_1', trigger: 'high_combo', ...BRIAN, text: '... (NODS ONCE. HIGHEST POSSIBLE PRAISE.)', mood: 0 },
  { id: 'combo_danny_2', trigger: 'high_combo', ...DANNY, text: 'OUTRAGEOUS COMBO! THE CROWD GOES WILD!', mood: 2 },
  { id: 'vr_wind_arin', trigger: 'high_combo', key: 'w3-r', ...ARIN, text: 'WIND BOOST! WERE BREAKING THE SOUND BARRIER!', mood: 2 }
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
