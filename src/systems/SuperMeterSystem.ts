import { sessionStore } from './SessionStore';

/**
 * Pure TypeScript 3-Segment Star Super Meter System.
 *
 * - Per-player 0..120 charge (3 equal pips of 40; starts each stage at 0 so
 *   specials and supers are hard-earned through combat).
 * - Quick Special costs 1 pip (40) for frequent crowd control and combo cancels.
 * - Super Special costs 3 pips (120, or 90 with `corvid_awakening`) for a unique
 *   invulnerable showstopper per hero.
 * - Fills on combat hits, heavy cleaves, wall juggles, armor breaks, just-evades,
 *   combo tier-ups, score pickups, and taking light damage.
 */

export const SUPER_METER_MAX = 120;
export const QUICK_SPECIAL_COST = 40;
export const SUPER_COST_BASE = 120;
export const SUPER_COST_CORVID = 90;

export const SUPER_GAIN = {
  lightHit: 8,
  heavyHit: 14,
  specialEvent: 20, // wall juggle, dismount, armor break, just-evade
  damageTaken: 12,
  comboTier: 18,
  scorePickup: 24
} as const;

export type SuperGainKind = keyof typeof SUPER_GAIN;

export class SuperMeterSystem {
  private readonly meters: [number, number] = [0, 0];

  public reset(initial = 0): void {
    const clamped = Math.max(0, Math.min(SUPER_METER_MAX, Math.round(initial)));
    this.meters[0] = clamped;
    this.meters[1] = clamped;
  }

  public refill(playerIndex: 0 | 1, value = SUPER_METER_MAX): void {
    this.meters[playerIndex] = Math.max(0, Math.min(SUPER_METER_MAX, Math.round(value)));
  }

  public refund(playerIndex: 0 | 1, amount: number): void {
    if (amount <= 0) return;
    this.meters[playerIndex] = Math.min(SUPER_METER_MAX, this.meters[playerIndex] + Math.round(amount));
  }

  public isModeEnabled(): boolean {
    return true;
  }

  public getQuickCost(): number {
    return QUICK_SPECIAL_COST;
  }

  public getSuperCost(): number {
    return sessionStore.hasPhase('corvid_awakening') ? SUPER_COST_CORVID : SUPER_COST_BASE;
  }

  public getCost(): number {
    return this.getSuperCost();
  }

  public getPips(playerIndex: 0 | 1): number {
    return Math.floor(this.meters[playerIndex] / QUICK_SPECIAL_COST);
  }

  public getValue(playerIndex: 0 | 1): number {
    return this.meters[playerIndex];
  }

  public getRatio(playerIndex: 0 | 1): number {
    return Math.max(0, Math.min(1, this.meters[playerIndex] / SUPER_METER_MAX));
  }

  public canSpendQuick(playerIndex: 0 | 1): boolean {
    return this.meters[playerIndex] >= this.getQuickCost();
  }

  public canSpendSuper(playerIndex: 0 | 1): boolean {
    return this.meters[playerIndex] >= this.getSuperCost();
  }

  public canSpend(playerIndex: 0 | 1): boolean {
    return this.canSpendSuper(playerIndex);
  }

  public didCrossQuickReady(prevValue: number, nextValue: number): boolean {
    const quick = this.getQuickCost();
    return prevValue < quick && nextValue >= quick;
  }

  public didCrossReadyThreshold(prevValue: number, nextValue: number): boolean {
    const cost = this.getSuperCost();
    return prevValue < cost && nextValue >= cost;
  }

  public add(playerIndex: 0 | 1, amountOrKind: number | SuperGainKind): number {
    const delta = typeof amountOrKind === 'number' ? amountOrKind : SUPER_GAIN[amountOrKind];
    if (delta <= 0) return this.meters[playerIndex];
    this.meters[playerIndex] = Math.min(SUPER_METER_MAX, this.meters[playerIndex] + delta);
    return this.meters[playerIndex];
  }

  public spendQuick(playerIndex: 0 | 1): boolean {
    const cost = this.getQuickCost();
    if (this.meters[playerIndex] < cost) return false;
    this.meters[playerIndex] = Math.max(0, this.meters[playerIndex] - cost);
    return true;
  }

  public spendSuper(playerIndex: 0 | 1): boolean {
    const cost = this.getSuperCost();
    if (this.meters[playerIndex] < cost) return false;
    this.meters[playerIndex] = Math.max(0, this.meters[playerIndex] - cost);
    return true;
  }

  public spend(playerIndex: 0 | 1): boolean {
    return this.spendSuper(playerIndex);
  }
}
