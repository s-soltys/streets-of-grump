import { FIGHTER_MAP, PLAYABLE_IDS } from '../data/characters';
import { ALL_STAGES } from '../data/worlds';
import type { FighterId, GameSessionState, PlayerSessionState } from '../types/game';
import { getStorageSafe, GRADE_RANK, type ArcadeGrade } from './ProgressStore';

export const RUN_SAVE_KEY = 'streets-of-grump-run-v1';

const PHASES: GameSessionState['activePhases'] = ['bound_by_force', 'corvid_awakening', 'hanma_respect'];

/** One run at the start of a stage, or right after a clear (then CONTINUE carries on with the story). */
export interface RunSnapshot {
  runId: string;
  /** Started from the first stage. A practice run from Stage Select never replaces one of these. */
  campaign: boolean;
  cleared: boolean;
  state: GameSessionState;
  grades: Array<[string, ArcadeGrade]>;
  maxCombo: number;
}

type Raw = Record<string, unknown>;

const isRecord = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isHero = (v: unknown): v is FighterId => PLAYABLE_IDS.some((id) => id === v);
const isStage = (v: unknown): v is string => ALL_STAGES.some((s) => s.id === v);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
const whole = (v: unknown, max: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0;

function parsePlayer(raw: unknown, playerIndex: 0 | 1, active: boolean): PlayerSessionState | null {
  if (!isRecord(raw) || !isHero(raw.activeFighter) || !Array.isArray(raw.team)) return null;
  const team = raw.team.filter(isRecord).flatMap((m) => {
    if (!isHero(m.id)) return [];
    const maxHp = FIGHTER_MAP[m.id].maxHp;
    const hp = whole(m.hp, maxHp);
    return [{ id: m.id, hp, maxHp, ko: m.ko === true || hp === 0, pendingRegen: whole(m.pendingRegen, maxHp - hp) }];
  });
  // Everybody exactly once. A save from before a hero joined is not a run that can go on.
  if (team.length !== PLAYABLE_IDS.length || new Set(team.map((m) => m.id)).size !== team.length) return null;
  return {
    playerIndex,
    active,
    activeFighter: raw.activeFighter,
    team,
    lives: whole(raw.lives, 9),
    score: whole(raw.score, 9_999_999),
    continuesUsed: whole(raw.continuesUsed, 9999)
  };
}

/** Browser storage can hold anything: only a complete and possible run comes back. */
export function parseRun(raw: unknown): RunSnapshot | null {
  if (!isRecord(raw) || typeof raw.runId !== 'string' || !isRecord(raw.state)) return null;
  const s = raw.state;
  if (!isStage(s.currentStageId) || !Array.isArray(s.players)) return null;
  const twoPlayer = s.twoPlayer === true;
  const p1 = parsePlayer(s.players[0], 0, true);
  const p2 = parsePlayer(s.players[1], 1, twoPlayer);
  if (!p1 || !p2) return null;
  const phases = strings(s.activePhases);
  const seen = isRecord(s.bossIntrosSeen) ? Object.keys(s.bossIntrosSeen) : [];
  return {
    runId: raw.runId.slice(0, 24),
    campaign: raw.campaign === true,
    cleared: raw.cleared === true,
    state: {
      twoPlayer,
      currentStageId: s.currentStageId,
      players: [p1, p2],
      clearedStages: strings(s.clearedStages).filter(isStage),
      clearedWorlds: Array.isArray(s.clearedWorlds)
        ? s.clearedWorlds.filter((w): w is number => typeof w === 'number' && Number.isFinite(w))
        : [],
      bossIntrosSeen: Object.fromEntries(seen.map((id) => [id, true])),
      completedStoryNodes: strings(s.completedStoryNodes),
      activePhases: PHASES.filter((p) => phases.includes(p))
    },
    grades: (Array.isArray(raw.grades) ? raw.grades : []).filter(
      (g): g is [string, ArcadeGrade] => Array.isArray(g) && isStage(g[0]) && Object.hasOwn(GRADE_RANK, String(g[1]))
    ),
    maxCombo: whole(raw.maxCombo, 9999)
  };
}

export function readRun(): RunSnapshot | null {
  try {
    const raw = getStorageSafe()?.getItem(RUN_SAVE_KEY);
    return raw ? parseRun(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function writeRun(run: RunSnapshot): void {
  const saved = readRun();
  if (saved?.campaign && !run.campaign && saved.runId !== run.runId) return;
  try {
    getStorageSafe()?.setItem(RUN_SAVE_KEY, JSON.stringify(run));
  } catch {
    // No storage or no room: the run goes on, it only cannot be continued later.
  }
}

export function clearRun(runId: string): void {
  if (readRun()?.runId !== runId) return;
  try {
    getStorageSafe()?.removeItem(RUN_SAVE_KEY);
  } catch {
    // See above.
  }
}
