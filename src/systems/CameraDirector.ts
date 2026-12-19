import type { BikerSpawn, WaveDef, WaveEnemySpawn } from '../types/game';

export interface CameraDirectorCallbacks {
  onSpawnEnemy: (spawn: WaveEnemySpawn, lockMinX: number, lockMaxX: number) => void;
  onSpawnBiker: (spawn: BikerSpawn, lockMinX: number, lockMaxX: number) => void;
  onWaveStart: (wave: WaveDef) => void;
  onWaveCleared: (wave: WaveDef) => void;
  onPreBossCutscene: () => void;
  onStageClear: () => void;
}

interface PendingSpawn {
  spawn: WaveEnemySpawn;
  dueMs: number;
  lockMinX: number;
  lockMaxX: number;
}

interface PendingBiker {
  spawn: BikerSpawn;
  dueMs: number;
  lockMinX: number;
  lockMaxX: number;
}

export class CameraDirector {
  public readonly stageLength: number;
  public readonly viewWidth = 320;
  public scrollX = 0;
  public locked = false;
  public lockMinX = 0;
  public lockMaxX = 320;
  public currentWaveIndex = 0;
  public activeWave: WaveDef | null = null;
  public allWavesCleared = false;
  public bossMidSpawned = false;
  public showGoArrow = false;

  private waves: WaveDef[];
  private cb: CameraDirectorCallbacks;
  private pendingSpawns: PendingSpawn[] = [];
  private pendingBikers: PendingBiker[] = [];
  private elapsedMs = 0;
  private preBossTriggered = false;
  private hasPreBossCutscene = false;

  constructor(stageLength: number, waves: WaveDef[], hasPreBossCutscene: boolean, cb: CameraDirectorCallbacks) {
    this.stageLength = stageLength;
    this.waves = waves;
    this.hasPreBossCutscene = hasPreBossCutscene;
    this.cb = cb;
  }

  public jumpToBossWave(bossWaveIndex: number): void {
    this.currentWaveIndex = bossWaveIndex;
    const wave = this.waves[bossWaveIndex];
    if (!wave) return;
    this.preBossTriggered = true;
    this.scrollX = Math.max(0, Math.min(this.stageLength - this.viewWidth, wave.lockMinX));
    this.startWave(wave);
  }

  private startWave(wave: WaveDef): void {
    this.activeWave = wave;
    this.locked = true;
    this.lockMinX = wave.lockMinX;
    this.lockMaxX = wave.lockMaxX;
    this.showGoArrow = false;
    this.bossMidSpawned = false;
    for (const sp of wave.spawns) {
      this.pendingSpawns.push({ spawn: sp, dueMs: this.elapsedMs + sp.delayMs, lockMinX: wave.lockMinX, lockMaxX: wave.lockMaxX });
    }
    if (wave.bikers) {
      for (const bk of wave.bikers) {
        this.pendingBikers.push({ spawn: bk, dueMs: this.elapsedMs + bk.delayMs, lockMinX: wave.lockMinX, lockMaxX: wave.lockMaxX });
      }
    }
    this.cb.onWaveStart(wave);
  }

  public triggerBossReinforcements(): void {
    if (!this.activeWave || !this.activeWave.midReinforcements || this.bossMidSpawned) return;
    this.bossMidSpawned = true;
    for (const sp of this.activeWave.midReinforcements) {
      this.pendingSpawns.push({ spawn: sp, dueMs: this.elapsedMs + sp.delayMs, lockMinX: this.activeWave.lockMinX, lockMaxX: this.activeWave.lockMaxX });
    }
  }

  public update(dtMs: number, playerXs: number[], livingThreatCount: number): void {
    this.elapsedMs += dtMs;
    let spawnedThisTick = false;

    if (this.pendingSpawns.length > 0) {
      const rem: PendingSpawn[] = [];
      for (const p of this.pendingSpawns) {
        if (this.elapsedMs >= p.dueMs) {
          spawnedThisTick = true;
          this.cb.onSpawnEnemy(p.spawn, p.lockMinX, p.lockMaxX);
        } else {
          rem.push(p);
        }
      }
      this.pendingSpawns = rem;
    }

    if (this.pendingBikers.length > 0) {
      const rem: PendingBiker[] = [];
      for (const b of this.pendingBikers) {
        if (this.elapsedMs >= b.dueMs) {
          spawnedThisTick = true;
          this.cb.onSpawnBiker(b.spawn, b.lockMinX, b.lockMaxX);
        } else {
          rem.push(b);
        }
      }
      this.pendingBikers = rem;
    }

    const avgX = playerXs.length > 0 ? playerXs.reduce((a, b) => a + b, 0) / playerXs.length : this.scrollX + 80;
    const desiredScroll = avgX - 115;

    if (this.locked) {
      const maxLockScroll = Math.max(this.lockMinX, this.lockMaxX - this.viewWidth);
      const target = Math.max(this.lockMinX, Math.min(maxLockScroll, desiredScroll));
      this.scrollX += (target - this.scrollX) * Math.min(1, dtMs * 0.008);
    } else {
      const maxScroll = Math.max(0, this.stageLength - this.viewWidth);
      const target = Math.max(this.scrollX, Math.min(maxScroll, desiredScroll));
      this.scrollX += (target - this.scrollX) * Math.min(1, dtMs * 0.01);
    }

    if (!this.locked && this.currentWaveIndex < this.waves.length) {
      const nextWave = this.waves[this.currentWaveIndex];
      const leadX = playerXs.length > 0 ? Math.max(...playerXs) : this.scrollX;
      if (this.scrollX >= nextWave.triggerX - 100 || leadX >= nextWave.triggerX + 80) {
        if (nextWave.isBossWave && this.hasPreBossCutscene && !this.preBossTriggered) {
          this.preBossTriggered = true;
          this.cb.onPreBossCutscene();
          return;
        }
        this.startWave(nextWave);
      }
    }

    if (
      this.locked &&
      this.activeWave &&
      !spawnedThisTick &&
      this.pendingSpawns.length === 0 &&
      this.pendingBikers.length === 0 &&
      livingThreatCount === 0
    ) {
      const cleared = this.activeWave;
      this.activeWave = null;
      this.locked = false;
      this.currentWaveIndex += 1;
      this.cb.onWaveCleared(cleared);

      if (this.currentWaveIndex >= this.waves.length) {
        this.allWavesCleared = true;
        this.showGoArrow = false;
        this.cb.onStageClear();
      } else {
        this.showGoArrow = true;
      }
    }
  }

  public getMinPlayerX(): number {
    return (this.locked ? this.lockMinX : this.scrollX) + 16;
  }

  public getMaxPlayerX(): number {
    const rightEdge = this.locked ? this.lockMaxX : Math.min(this.stageLength, this.scrollX + this.viewWidth);
    return rightEdge - 16;
  }
}
