export type StoryPhaseId = 'bound_by_force' | 'corvid_awakening' | 'hanma_respect';

export interface StoryPhaseModifier {
  id: StoryPhaseId;
  name: string;
  shortBadge: string;
  accentHex: string;
  description: string;
  damageMultiplier: number;
  speedMultiplier: number;
  specialHpCostMultiplier: number;
  swapCooldownMs: number;
  corvidAura: boolean;
  corvidSurgeFinisher: boolean;
}

export interface ComputedTeamModifiers {
  damageMultiplier: number;
  speedMultiplier: number;
  specialHpCostMultiplier: number;
  swapCooldownMs: number;
  corvidAura: boolean;
  corvidSurgeFinisher: boolean;
}

export const STORY_PHASES: Record<StoryPhaseId, StoryPhaseModifier> = {
  bound_by_force: {
    id: 'bound_by_force',
    name: 'Bound by Strange Force',
    shortBadge: 'BOND',
    accentHex: '#3fa9f5',
    description:
      'Danny, Ninja Brian, and Arin share one tag-swappable fighting bond; benched allies recover slowly.',
    damageMultiplier: 1.0,
    speedMultiplier: 1.0,
    specialHpCostMultiplier: 1.0,
    swapCooldownMs: 1500,
    corvidAura: false,
    corvidSurgeFinisher: false
  },
  corvid_awakening: {
    id: 'corvid_awakening',
    name: 'Corvid Awakening',
    shortBadge: 'CORVID',
    accentHex: '#a855f7',
    description:
      'Blessed by the crows of Alexanderplatz: +15% damage, +12% speed, -25% special cost and faster tag swaps.',
    damageMultiplier: 1.15,
    speedMultiplier: 1.12,
    specialHpCostMultiplier: 0.75,
    swapCooldownMs: 1100,
    corvidAura: false,
    corvidSurgeFinisher: false
  },
  hanma_respect: {
    id: 'hanma_respect',
    name: "Hanmas' \"Just Training\" Pass",
    shortBadge: 'HANMA',
    accentHex: '#ef4444',
    description:
      'Survived dinner with Baki and Yujiro Hanma at Kottbusser Tor.',
    damageMultiplier: 1.05,
    speedMultiplier: 1.0,
    specialHpCostMultiplier: 1.0,
    swapCooldownMs: 1100,
    corvidAura: false,
    corvidSurgeFinisher: false
  }
};

export function getTeamModifiers(activePhases: StoryPhaseId[]): ComputedTeamModifiers {
  let damageMultiplier = 1.0;
  let speedMultiplier = 1.0;
  let specialHpCostMultiplier = 1.0;
  let swapCooldownMs = 1500;
  let corvidAura = false;
  let corvidSurgeFinisher = false;

  for (const id of activePhases) {
    const mod = STORY_PHASES[id];
    if (!mod) continue;
    damageMultiplier *= mod.damageMultiplier;
    speedMultiplier *= mod.speedMultiplier;
    specialHpCostMultiplier *= mod.specialHpCostMultiplier;
    swapCooldownMs = Math.min(swapCooldownMs, mod.swapCooldownMs);
    if (mod.corvidAura) corvidAura = true;
    if (mod.corvidSurgeFinisher) corvidSurgeFinisher = true;
  }

  return {
    damageMultiplier,
    speedMultiplier,
    specialHpCostMultiplier,
    swapCooldownMs,
    corvidAura,
    corvidSurgeFinisher
  };
}
