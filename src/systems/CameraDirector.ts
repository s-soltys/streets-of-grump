import { GAME_WIDTH } from '../config/display';
import type { BikerSpawn, StageBoundsProvider, WaveDef, WaveEnemySpawn } from '../types/game';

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

/**
 * Beat 'em up horizontal camera & wave lock director (v1.2, 480x360).
 *
 * - Supports wide combat lock arenas (600-680px on 480px viewport) so the camera
 *   maintains 120-200px of live horizontal micro-panning during fights, keeping
 *   all 5 parallax layers smoothly in motion.
 * - Uses frame-rate independent exponential damping and a smooth +32px lock glide
 *   at wave triggers (leadX >= triggerX where triggerX = lockMinX + 140).
 */
export class CameraDirector implements StageBoundsProvider {
  public readonly stageLength: number;
  public readonly viewWidth: number;
  public scrollX = 0;
  public locked = false;
  public lockMinX = 0;
  public lockMaxX: number;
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

  // Non-blocking boss entrance lead-pan override (eases out -> brief hold -> eases back)
  private introPanOffsetX = 0;
  private introPanDurationMs = 0;
  private introPanElapsedMs = 0;

  /** Forward sightline lead (308px ahead on a 480px viewport). */
  private readonly leadOffsetX = 172;
  /** Playable player horizontal margin from screen/lock edges. */
  private readonly edgeMarginX = 24;
  private coopEntryX: number | null = null;
  private readonly glideScale: number;

  constructor(
    stageLength: number,
    waves: WaveDef[],
    hasPreBossCutscene: boolean,
    cb: CameraDirectorCallbacks,
    viewWidth = GAME_WIDTH,
    glideScale = 1
  ) {
    this.stageLength = stageLength;
    this.viewWidth = viewWidth;
    this.lockMaxX = viewWidth;
    this.waves = waves;
    this.hasPreBossCutscene = hasPreBossCutscene;
    this.cb = cb;
    this.glideScale = Math.max(0.5, glideScale);
  }

  public startIntroPan(offsetX: number, durationMs = 1100): void {
    this.introPanOffsetX = offsetX;
    this.introPanDurationMs = Math.max(200, durationMs);
    this.introPanElapsedMs = 0;
  }

  private sampleIntroPanOffset(dtMs: number): number {
    if (this.introPanDurationMs <= 0) return 0;
    this.introPanElapsedMs += dtMs;
    const t = this.introPanElapsedMs / this.introPanDurationMs;
    if (t >= 1) {
      this.introPanDurationMs = 0;
      this.introPanOffsetX = 0;
      return 0;
    }
    // Smooth bell envelope: ease-out over [0..0.30], hold [0.30..0.62], ease-in back [0.62..1.0]
    let weight = 1;
    if (t < 0.3) {
      const u = t / 0.3;
      weight = 1 - (1 - u) * (1 - u);
    } else if (t > 0.62) {
      const u = (t - 0.62) / 0.38;
      weight = 1 - u * u;
    }
    return this.introPanOffsetX * weight;
  }

  public isLocked(): boolean {
    return this.locked;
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
      this.pendingSpawns.push({
        spawn: sp,
        dueMs: this.elapsedMs + sp.delayMs,
        lockMinX: wave.lockMinX,
        lockMaxX: wave.lockMaxX
      });
    }
    if (wave.bikers) {
      for (const bk of wave.bikers) {
        this.pendingBikers.push({
          spawn: bk,
          dueMs: this.elapsedMs + bk.delayMs,
          lockMinX: wave.lockMinX,
          lockMaxX: wave.lockMaxX
        });
      }
    }
    this.cb.onWaveStart(wave);
  }

  public triggerBossReinforcements(): void {
    if (!this.activeWave || !this.activeWave.midReinforcements || this.bossMidSpawned) return;
    this.bossMidSpawned = true;
    for (const sp of this.activeWave.midReinforcements) {
      this.pendingSpawns.push({
        spawn: sp,
        dueMs: this.elapsedMs + sp.delayMs,
        lockMinX: this.activeWave.lockMinX,
        lockMaxX: this.activeWave.lockMaxX
      });
    }
  }

  public update(dtMs: number, playerXs: number[], livingThreatCount: number, facingLeadX = 0): void {
    this.elapsedMs += dtMs;
    const dtSec = dtMs / 1000;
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

    const panOffset = this.sampleIntroPanOffset(dtMs);
    const avgX =
      playerXs.length > 0
        ? playerXs.reduce((a, b) => a + b, 0) / playerXs.length
        : this.scrollX + this.leadOffsetX;
    const desiredScroll = avgX - this.leadOffsetX + panOffset + facingLeadX;

    if (this.locked) {
      // Wide lock arenas (600-680px) permit 120-200px of live combat camera panning
      const maxLockScroll = Math.max(this.lockMinX, this.lockMaxX - this.viewWidth);
      const target = Math.max(this.lockMinX, Math.min(maxLockScroll, desiredScroll));
      const lerp = 1 - Math.exp(-6.0 * dtSec);
      this.scrollX += (target - this.scrollX) * lerp;
    } else {
      const maxScroll = Math.max(0, this.stageLength - this.viewWidth);
      const target = Math.max(this.scrollX, Math.min(maxScroll, desiredScroll));
      const lerp = 1 - Math.exp(-7.5 * this.glideScale * dtSec);
      this.scrollX += (target - this.scrollX) * lerp;
    }

    if (playerXs.length === 2) {
      // Constrain the actual eased scroll, including boss pans and knockback.
      // Lead is optional. Keeping both heroes in frame takes priority.
      const left = Math.min(playerXs[0], playerXs[1]);
      const right = Math.max(playerXs[0], playerXs[1]);
      const lower = Math.max(0, right - this.viewWidth + this.edgeMarginX);
      const upper = Math.min(this.stageLength - this.viewWidth, left - this.edgeMarginX);
      this.scrollX = Math.max(lower, Math.min(upper, this.scrollX));
      if (this.locked && this.coopEntryX !== null) {
        this.coopEntryX = Math.min(this.lockMinX, this.coopEntryX + 180 * dtSec);
        if (this.coopEntryX === this.lockMinX) this.coopEntryX = null;
      }
    } else {
      this.coopEntryX = null;
    }

    if (!this.locked && this.currentWaveIndex < this.waves.length) {
      const nextWave = this.waves[this.currentWaveIndex];
      const leadX = playerXs.length > 0 ? Math.max(...playerXs) : this.scrollX + this.leadOffsetX;
      // Trigger cleanly when the lead hero steps onto triggerX (smooth +32px glide into lockMinX)
      if (leadX >= nextWave.triggerX || this.scrollX >= nextWave.lockMinX) {
        if (nextWave.isBossWave && this.hasPreBossCutscene) {
          if (!this.preBossTriggered) {
            this.preBossTriggered = true;
            this.cb.onPreBossCutscene();
          }
          return;
        }
        // Bring a trailing teammate into the arena gradually instead of teleporting.
        this.coopEntryX = playerXs.length === 2 ? Math.min(this.scrollX, nextWave.lockMinX) : null;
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
      this.coopEntryX = null;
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

  public getMinPlayerX(partnerX?: number): number {
    const min = (this.locked ? this.coopEntryX ?? this.lockMinX : this.scrollX) + this.edgeMarginX;
    if (partnerX === undefined) return min;
    return Math.max(min, Math.min(this.getMaxPlayerX(), partnerX - this.maxSeparation));
  }

  private get maxSeparation(): number {
    return this.viewWidth - 2 * this.edgeMarginX;
  }

  public getMaxPlayerX(partnerX?: number): number {
    const rightEdge = this.locked
      ? this.lockMaxX
      : Math.min(this.stageLength, this.scrollX + this.viewWidth);
    const max = rightEdge - this.edgeMarginX;
    if (partnerX === undefined) return max;
    return Math.min(max, Math.max(this.getMinPlayerX(), partnerX + this.maxSeparation));
  }
}
