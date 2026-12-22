/**
 * Persistent Arcade Cartridge Memory (v1.2).
 *
 * Stores campaign unlock progression, per-stage best scores & arcade grades (S/A/B/C),
 * and the top-5 arcade cabinet high-score table in localStorage under
 * `PROGRESS_STORAGE_KEY`, with 100% graceful in-memory fallback when
 * localStorage is unavailable (private browsing or sandboxed iframes).
 */

export type ArcadeGrade = 'S' | 'A' | 'B' | 'C';
export type WorldNumber = 1 | 2 | 3 | 4;

export interface StageBestRecord {
  stageId: string;
  bestScore: number;
  bestGrade: ArcadeGrade;
  clears: number;
}

export interface HighScoreEntry {
  initials: string;
  score: number;
  heroId: string;
  difficulty: 'normal' | 'hard';
  worldReached: number;
  grade: ArcadeGrade;
  isDefault?: boolean;
  /** One line per run, however often it is continued. */
  runId?: string;
}

export interface CampaignProgressState {
  highestWorld: WorldNumber;
  totalClears: number;
  stageBests: Record<string, StageBestRecord>;
  leaderboard: HighScoreEntry[];
}

/** v2: the Birthday Heist campaign reused stage ids, so v1 bests belong to stages that no longer exist. */
export const PROGRESS_STORAGE_KEY = 'streets-of-grump-progress-v2';

const MAX_LEADERBOARD_ENTRIES = 5;

export const GRADE_RANK: Readonly<Record<ArcadeGrade, number>> = {
  C: 1,
  B: 2,
  A: 3,
  S: 4
};

const FORBIDDEN_RECORD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * 5 thematic default arcade cabinet scores (strictly printable ASCII 32..126).
 */
export const DEFAULT_LEADERBOARD: readonly HighScoreEntry[] = [
  {
    initials: 'DAN',
    score: 45000,
    heroId: 'danny',
    difficulty: 'hard',
    worldReached: 4,
    grade: 'S',
    isDefault: true
  },
  {
    initials: 'BRN',
    score: 38000,
    heroId: 'brian',
    difficulty: 'normal',
    worldReached: 3,
    grade: 'A',
    isDefault: true
  },
  {
    initials: 'ARN',
    score: 32000,
    heroId: 'arin',
    difficulty: 'normal',
    worldReached: 2,
    grade: 'A',
    isDefault: true
  },
  {
    initials: 'BKI',
    score: 25000,
    heroId: 'baki',
    difficulty: 'normal',
    worldReached: 2,
    grade: 'B',
    isDefault: true
  },
  {
    initials: 'SVN',
    score: 18000,
    heroId: 'sven',
    difficulty: 'normal',
    worldReached: 1,
    grade: 'B',
    isDefault: true
  }
];

type ProgressListener = () => void;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidGrade(value: unknown): value is ArcadeGrade {
  return value === 'S' || value === 'A' || value === 'B' || value === 'C';
}

function sanitizePrintableAscii(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      out += raw[i];
    }
  }
  return out.trim().slice(0, maxLen);
}

function sanitizeInitials(raw: unknown): string {
  const cleaned = sanitizePrintableAscii(raw, 16)
    .toUpperCase()
    .replace(/\s+/g, '')
    .slice(0, 3);
  return cleaned.length > 0 ? cleaned : 'PLR';
}

function sanitizeHeroId(raw: unknown): string {
  const cleaned = sanitizePrintableAscii(raw, 24).toLowerCase();
  return cleaned.length > 0 ? cleaned : 'danny';
}

function sanitizeStageId(raw: unknown): string {
  const cleaned = sanitizePrintableAscii(raw, 32);
  if (!cleaned || FORBIDDEN_RECORD_KEYS.has(cleaned)) return '';
  return cleaned;
}

function sanitizeScore(raw: unknown): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return null;
  return Math.floor(raw);
}

function sanitizeWorldNumber(raw: unknown): WorldNumber {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 1;
  return Math.max(1, Math.min(4, Math.floor(raw))) as WorldNumber;
}

function sanitizeDifficulty(raw: unknown): 'normal' | 'hard' {
  return raw === 'hard' ? 'hard' : 'normal';
}

function compareLeaderboardEntries(a: HighScoreEntry, b: HighScoreEntry): number {
  if (b.score !== a.score) return b.score - a.score;
  const aDef = a.isDefault ? 1 : 0;
  const bDef = b.isDefault ? 1 : 0;
  if (aDef !== bDef) return aDef - bDef;
  if (b.worldReached !== a.worldReached) return b.worldReached - a.worldReached;
  return GRADE_RANK[b.grade] - GRADE_RANK[a.grade];
}

function cloneDefaultLeaderboard(): HighScoreEntry[] {
  return DEFAULT_LEADERBOARD.map((entry) => ({ ...entry }));
}

function createDefaultState(): CampaignProgressState {
  return {
    highestWorld: 1,
    totalClears: 0,
    stageBests: {},
    leaderboard: cloneDefaultLeaderboard()
  };
}

function sanitizeLeaderboardEntry(raw: unknown): HighScoreEntry | null {
  if (!isPlainRecord(raw)) return null;
  const score = sanitizeScore(raw.score);
  if (score === null) return null;
  if (!isValidGrade(raw.grade)) return null;

  const entry: HighScoreEntry = {
    initials: sanitizeInitials(raw.initials),
    score,
    heroId: sanitizeHeroId(raw.heroId),
    difficulty: sanitizeDifficulty(raw.difficulty),
    worldReached: sanitizeWorldNumber(raw.worldReached),
    grade: raw.grade
  };
  if (raw.isDefault === true) {
    entry.isDefault = true;
  }
  const runId = sanitizePrintableAscii(raw.runId, 24);
  if (runId) entry.runId = runId;
  return entry;
}

function sanitizeState(raw: unknown): CampaignProgressState {
  if (!isPlainRecord(raw)) {
    return createDefaultState();
  }

  const highestWorld = sanitizeWorldNumber(raw.highestWorld);
  const stageBests: Record<string, StageBestRecord> = {};
  let sumStageClears = 0;

  if (isPlainRecord(raw.stageBests)) {
    for (const [rawKey, val] of Object.entries(raw.stageBests)) {
      if (FORBIDDEN_RECORD_KEYS.has(rawKey) || !isPlainRecord(val)) continue;
      const stageId = sanitizeStageId(val.stageId ?? rawKey);
      if (!stageId) continue;
      const bestScore = sanitizeScore(val.bestScore);
      if (bestScore === null) continue;
      if (!isValidGrade(val.bestGrade)) continue;
      const rawClears = typeof val.clears === 'number' && Number.isFinite(val.clears) ? Math.floor(val.clears) : 0;
      const clears = Math.max(1, rawClears);

      stageBests[stageId] = {
        stageId,
        bestScore,
        bestGrade: val.bestGrade,
        clears
      };
      sumStageClears += clears;
    }
  }

  const parsedTotalClears =
    typeof raw.totalClears === 'number' && Number.isFinite(raw.totalClears) && raw.totalClears >= 0
      ? Math.floor(raw.totalClears)
      : 0;
  const totalClears = Math.max(parsedTotalClears, sumStageClears);

  const validEntries: HighScoreEntry[] = [];
  if (Array.isArray(raw.leaderboard)) {
    for (const item of raw.leaderboard) {
      const clean = sanitizeLeaderboardEntry(item);
      if (clean) validEntries.push(clean);
    }
  }

  // Backfill from default cabinet entries if stored leaderboard was missing or partially corrupt
  if (validEntries.length < MAX_LEADERBOARD_ENTRIES) {
    const existingDefaultInitials = new Set(
      validEntries.filter((e) => e.isDefault).map((e) => `${e.initials}:${e.score}`)
    );
    for (const seed of DEFAULT_LEADERBOARD) {
      if (validEntries.length >= MAX_LEADERBOARD_ENTRIES) break;
      const sig = `${seed.initials}:${seed.score}`;
      if (!existingDefaultInitials.has(sig)) {
        validEntries.push({ ...seed });
        existingDefaultInitials.add(sig);
      }
    }
  }

  validEntries.sort(compareLeaderboardEntries);
  const leaderboard = validEntries.slice(0, MAX_LEADERBOARD_ENTRIES);

  return {
    highestWorld,
    totalClears,
    stageBests,
    leaderboard
  };
}

export function getStorageSafe(): Storage | null {
  try {
    const g = globalThis as typeof globalThis & {
      window?: { localStorage?: Storage };
      localStorage?: Storage;
    };
    const storage = g.window?.localStorage ?? g.localStorage;
    return storage ?? null;
  } catch {
    return null;
  }
}

export class ProgressStoreClass {
  private state: CampaignProgressState = createDefaultState();
  private listeners = new Set<ProgressListener>();

  constructor() {
    this.load();
  }

  private load(): void {
    try {
      const storage = getStorageSafe();
      if (!storage) {
        this.state = createDefaultState();
        return;
      }
      const raw = storage.getItem(PROGRESS_STORAGE_KEY);
      if (!raw) {
        this.state = createDefaultState();
        return;
      }
      const parsed: unknown = JSON.parse(raw);
      this.state = sanitizeState(parsed);
    } catch {
      this.state = createDefaultState();
    }
  }

  private save(): void {
    try {
      const storage = getStorageSafe();
      if (!storage) return;
      storage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota, private-mode, or file:// origin errors gracefully
    }
  }

  private emit(): void {
    for (const listener of [...this.listeners]) {
      listener();
    }
  }

  public recordStageClear(
    stageId: string,
    worldNumber: WorldNumber,
    score: number,
    grade: ArcadeGrade
  ): { isNewBestScore: boolean; isNewBestGrade: boolean } {
    const cleanStageId = sanitizeStageId(stageId);
    if (!cleanStageId) {
      return { isNewBestScore: false, isNewBestGrade: false };
    }

    const cleanWorld = sanitizeWorldNumber(worldNumber);
    const cleanScore = sanitizeScore(score) ?? 0;
    const cleanGrade: ArcadeGrade = isValidGrade(grade) ? grade : 'C';

    const existing = this.state.stageBests[cleanStageId];
    let isNewBestScore: boolean;
    let isNewBestGrade: boolean;

    if (!existing) {
      isNewBestScore = true;
      isNewBestGrade = true;
      this.state.stageBests[cleanStageId] = {
        stageId: cleanStageId,
        bestScore: cleanScore,
        bestGrade: cleanGrade,
        clears: 1
      };
    } else {
      isNewBestScore = cleanScore > existing.bestScore;
      isNewBestGrade = GRADE_RANK[cleanGrade] > GRADE_RANK[existing.bestGrade];
      existing.bestScore = isNewBestScore ? cleanScore : existing.bestScore;
      existing.bestGrade = isNewBestGrade ? cleanGrade : existing.bestGrade;
      existing.clears += 1;
    }

    this.state.totalClears += 1;
    if (cleanWorld > this.state.highestWorld) {
      this.state.highestWorld = cleanWorld;
    }

    this.save();
    this.emit();
    return { isNewBestScore, isNewBestGrade };
  }

  public recordRunScore(entry: Omit<HighScoreEntry, 'isDefault'>): { rank: number | null; isTopScore: boolean } {
    const candidate: HighScoreEntry = {
      initials: sanitizeInitials(entry.initials),
      score: sanitizeScore(entry.score) ?? 0,
      heroId: sanitizeHeroId(entry.heroId),
      difficulty: sanitizeDifficulty(entry.difficulty),
      worldReached: sanitizeWorldNumber(entry.worldReached),
      grade: isValidGrade(entry.grade) ? entry.grade : 'C'
    };
    const runId = sanitizePrintableAscii(entry.runId, 24);
    if (runId) candidate.runId = runId;

    // A run that went on after a game over replaces its own line, unless that one was better.
    const earlier = runId ? this.state.leaderboard.findIndex((e) => e.runId === runId) : -1;
    if (earlier >= 0 && this.state.leaderboard[earlier].score > candidate.score) {
      return { rank: earlier + 1, isTopScore: earlier === 0 };
    }
    const merged = [...this.state.leaderboard.filter((_, i) => i !== earlier), candidate];
    merged.sort(compareLeaderboardEntries);
    const topFive = merged.slice(0, MAX_LEADERBOARD_ENTRIES);
    const idx = topFive.indexOf(candidate);

    if (idx === -1) {
      return { rank: null, isTopScore: false };
    }

    this.state.leaderboard = topFive;
    this.save();
    this.emit();
    return { rank: idx + 1, isTopScore: idx === 0 };
  }

  public getStageBest(stageId: string): StageBestRecord | null {
    const cleanStageId = sanitizeStageId(stageId);
    if (!cleanStageId) return null;
    const record = this.state.stageBests[cleanStageId];
    return record ? { ...record } : null;
  }

  public getLeaderboard(): readonly HighScoreEntry[] {
    return this.state.leaderboard.map((entry) => ({ ...entry }));
  }

  public getHighestWorld(): WorldNumber {
    return this.state.highestWorld;
  }

  public getTotalClears(): number {
    return this.state.totalClears;
  }

  public getTopScore(): number {
    return this.state.leaderboard[0]?.score ?? 0;
  }

  public getState(): CampaignProgressState {
    const stageBestsCopy: Record<string, StageBestRecord> = {};
    for (const [key, rec] of Object.entries(this.state.stageBests)) {
      stageBestsCopy[key] = { ...rec };
    }
    return {
      highestWorld: this.state.highestWorld,
      totalClears: this.state.totalClears,
      stageBests: stageBestsCopy,
      leaderboard: this.state.leaderboard.map((entry) => ({ ...entry }))
    };
  }

  public resetProgress(): void {
    this.state = createDefaultState();
    this.save();
    this.emit();
  }

  public subscribe(fn: ProgressListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

export const progressStore = new ProgressStoreClass();
