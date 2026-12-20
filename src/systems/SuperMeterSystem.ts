import { featureFlags } from './FeatureFlags';
import { sessionStore } from './SessionStore';

/**
 * Pure TypeScript Star Super Meter System (v2.0 — gated by `superMeterMode`).
 *
 * - Per-player 0..100 charge (starts each stage at 100 = 1 Star ready).
 * - Fills on combat hits, heavy cleaves, wall juggles, armor breaks, just-evades,
 *   combo tier-ups, score pickups, and taking light damage.
 * - When `superMeterMode` is ON, Specials spend meter (100, or 75 with `corvid_awakening`)
 *   instead of draining HP (and work cleanly even at 1 HP!).
 * - When `superMeterMode` is OFF, classic SoR2 HP-cost Specials remain active.
 */

export const SUPER_METER_MAX = 100;
export const SUPER_COST_BASE = 100;
export const SUPER_COST_CORVID = 75;

export const SUPER_GAIN = {
  lightHit: 5,
  heavyHit: 9,
  specialEvent: 15, // wall juggle, dismount, armor break, just-evade
  damageTaken: 10,
  comboTier: 12,
  scorePickup: 20
} as const;

export type SuperGainKind = keyof typeof SUPER_GAIN;

export class SuperMeterSystem {
  private readonly meters: [number, number] = [SUPER_METER_MAX, SUPER_METER_MAX];

  public reset(initial = SUPER_METER_MAX): void {
    const clamped = Math.max(0, Math.min(SUPER_METER_MAX, Math.round(initial)));
    this.meters[0] = clamped;
    this.meters[1] = clamped;
  }

  public refill(playerIndex: 0 | 1, value = SUPER_METER_MAX): void {
    this.meters[playerIndex] = Math.max(0, Math.min(SUPER_METER_MAX, Math.round(value)));
  }

  public isModeEnabled(): boolean {
    return featureFlags.isEnabled('superMeterMode');
  }

  public getCost(): number {
    return sessionStore.hasPhase('corvid_awakening') ? SUPER_COST_CORVID : SUPER_COST_BASE;
  }

  public getValue(playerIndex: 0 | 1): number {
    return this.meters[playerIndex];
  }

  public getRatio(playerIndex: 0 | 1): number {
    return Math.max(0, Math.min(1, this.meters[playerIndex] / SUPER_METER_MAX));
  }

  public canSpend(playerIndex: 0 | 1): boolean {
    return this.meters[playerIndex] >= this.getCost();
  }

  public didCrossReadyThreshold(prevValue: number, nextValue: number): boolean {
    const cost = this.getCost();
    return prevValue < cost && nextValue >= cost;
  }

  public add(playerIndex: 0 | 1, amountOrKind: number | SuperGainKind): number {
    const delta = typeof amountOrKind === 'number' ? amountOrKind : SUPER_GAIN[amountOrKind];
    if (delta <= 0) return this.meters[playerIndex];
    this.meters[playerIndex] = Math.min(SUPER_METER_MAX, this.meters[playerIndex] + delta);
    return this.meters[playerIndex];
  }

  public spend(playerIndex: 0 | 1): boolean {
    const cost = this.getCost();
    if (this.meters[playerIndex] < cost) return false;
    this.meters[playerIndex] = Math.max(0, this.meters[playerIndex] - cost);
    return true;
  }
}
