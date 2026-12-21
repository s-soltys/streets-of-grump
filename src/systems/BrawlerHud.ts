import type { EnemyEntity } from '../entities/Enemy';
import type { FighterEntity } from '../entities/Fighter';
import type { HudEnemySnapshot, HudSnapshot } from '../types/game';
import type { BossEventDirector } from './BossEventDirector';
import type { CameraDirector } from './CameraDirector';
import { sessionStore } from './SessionStore';
import type { SuperMeterSystem } from './SuperMeterSystem';
import { ASSIST_COOLDOWN_MS } from './TeamAssistSystem';

// Own the reusable snapshot buffers for a single scene lifetime. HudScene
// consumes the snapshot synchronously and never mutates simulation objects.
export class BrawlerHud {
  private readonly hudEnemyScratch: HudEnemySnapshot = {
    name: '',
    hp: 0,
    maxHp: 1,
    bars: 1,
    isBoss: false,
    hudKey: undefined,
    superArmor: 0,
    maxSuperArmor: 0,
    armorActive: false
  };
  private readonly hudSnapScratch: HudSnapshot = {
    stageNumber: 'W1-1',
    timeLeft: 99,
    showGo: false,
    bossBanner: null,
    bossTagline: undefined,
    bossHudKey: undefined,
    p1SwapReady: 1,
    p2SwapReady: 1,
    p1AssistReady: 1,
    p2AssistReady: 1,
    p1SuperMeter: 1,
    p2SuperMeter: 1,
    p1SuperChargeRatio: 0,
    p2SuperChargeRatio: 0,
    p1EncoreRatio: 0,
    p2EncoreRatio: 0,
    p1SuperActive: false,
    p2SuperActive: false,
    p1NeedStarPulse: false,
    p2NeedStarPulse: false,
    p1Weapon: null,
    p2Weapon: null,
    p1PortraitMood: 0,
    p2PortraitMood: 0,
    comboCount: 0,
    comboTimerMs: 0,
    comboRankLabel: undefined,
    comboTimerRatio: 0,
    banterDimAlpha: false,
    lastEnemy: null
  };

  constructor(
    private readonly stageNumber: string,
    private readonly fighters: readonly FighterEntity[],
    private readonly playerDownWaiting: readonly boolean[],
    private readonly cameraDirector: CameraDirector,
    private readonly bossDirector: BossEventDirector,
    private readonly superMeter: SuperMeterSystem,
    private readonly needStarPulseMs: readonly number[]
  ) {}

  public snapshot(
    timeLeft: number, comboCount: number, comboTimerMs: number, comboRankLabel: string, enemy: EnemyEntity | null
  ): HudSnapshot {
    const p1F = this.fighters[0];
    const p2F = this.fighters[1];
    const swapCd = Math.max(1, sessionStore.getTeamModifiers().swapCooldownMs);
    const camScrollX = this.cameraDirector.scrollX;
    let banterDimAlpha = false;
    for (let i = 0; i < this.fighters.length; i++) {
      const f = this.fighters[i];
      if (!this.playerDownWaiting[f.playerIndex] && f.worldX - camScrollX > 268 && f.groundY > 294) {
        banterDimAlpha = true;
        break;
      }
    }

    const snap = this.hudSnapScratch;
    snap.stageNumber = this.stageNumber;
    snap.timeLeft = timeLeft;
    snap.showGo = this.cameraDirector.showGoArrow;
    snap.bossBanner = this.bossDirector.bossBanner;
    snap.bossTagline = this.bossDirector.bossBanner ? this.bossDirector.bossTagline : undefined;
    snap.bossHudKey = this.bossDirector.bossBanner ? this.bossDirector.bossHudKey : undefined;
    snap.p1SwapReady = p1F ? Math.max(0, Math.min(1, 1 - p1F.swapCooldownMs / swapCd)) : 1;
    snap.p2SwapReady = p2F ? Math.max(0, Math.min(1, 1 - p2F.swapCooldownMs / swapCd)) : 1;
    snap.p1AssistReady = p1F ? Math.max(0, Math.min(1, 1 - p1F.assistCooldownMs / ASSIST_COOLDOWN_MS)) : 1;
    snap.p2AssistReady = p2F ? Math.max(0, Math.min(1, 1 - p2F.assistCooldownMs / ASSIST_COOLDOWN_MS)) : 1;
    snap.p1SuperMeter = this.superMeter.getRatio(0);
    snap.p2SuperMeter = this.superMeter.getRatio(1);
    snap.p1SuperChargeRatio =
      p1F && p1F.specialHoldMs >= 40 && !p1F.specialChargeTriggered
        ? Math.min(1, (p1F.specialHoldMs - 40) / 440)
        : 0;
    snap.p2SuperChargeRatio =
      p2F && p2F.specialHoldMs >= 40 && !p2F.specialChargeTriggered
        ? Math.min(1, (p2F.specialHoldMs - 40) / 440)
        : 0;
    snap.p1EncoreRatio = p1F ? Math.min(1, p1F.encoreBuffMs / 10000) : 0;
    snap.p2EncoreRatio = p2F ? Math.min(1, p2F.encoreBuffMs / 10000) : 0;
    snap.p1SuperActive = Boolean(p1F && p1F.state === 'super_special');
    snap.p2SuperActive = Boolean(p2F && p2F.state === 'super_special');
    snap.p1NeedStarPulse = this.needStarPulseMs[0] > 0;
    snap.p2NeedStarPulse = this.needStarPulseMs[1] > 0;
    snap.p1Weapon = p1F ? p1F.getWeaponHudSnapshot() : null;
    snap.p2Weapon = p2F ? p2F.getWeaponHudSnapshot() : null;
    snap.p1PortraitMood = p1F ? p1F.getPortraitMood() : 0;
    snap.p2PortraitMood = p2F ? p2F.getPortraitMood() : 0;
    snap.comboCount = comboCount;
    snap.comboTimerMs = comboTimerMs;
    snap.comboRankLabel = comboRankLabel || undefined;
    snap.comboTimerRatio = comboTimerMs > 0 ? Math.max(0, Math.min(1, comboTimerMs / 2400)) : 0;
    snap.banterDimAlpha = banterDimAlpha;

    if (enemy && !enemy.dead && (enemy.hp > 0 || (enemy.def.isBoss && enemy.state === 'dying'))) {
      const es = this.hudEnemyScratch;
      es.name = enemy.displayName;
      es.hp = Math.max(0, enemy.hp);
      es.maxHp = enemy.maxHp;
      es.bars = enemy.def.bars;
      es.isBoss = enemy.def.isBoss;
      es.hudKey = enemy.def.hudKey;
      es.superArmor = enemy.superArmor;
      es.maxSuperArmor = enemy.getMaxSuperArmor();
      es.armorActive = enemy.isSuperArmorActive();
      snap.lastEnemy = es;
    } else {
      snap.lastEnemy = null;
    }
    return snap;
  }
}
