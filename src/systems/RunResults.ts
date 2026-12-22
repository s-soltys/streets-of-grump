import { FIGHTER_MAP } from '../data/characters';
import type { Difficulty, GameSessionState, StageDef } from '../types/game';
import { GRADE_RANK, progressStore, type ArcadeGrade, type WorldNumber } from './ProgressStore';
import { clearRun } from './RunSave';

interface Session {
  state: GameSessionState;
  runId: string;
  addScore(slot: 0 | 1, amount: number): boolean;
}

interface Tally {
  p1Start: number;
  p2Start: number;
  p1Target: number;
  p2Target: number;
  newBest: boolean;
}

// One instance per campaign. Scene changes (including the pre-boss cutscene)
// do not start a new attempt. Lifetime cabinet records remain in ProgressStore.
export class RunResults {
  private start: [number, number] = [0, 0];
  private tally: Tally | null = null;
  private grades = new Map<string, ArcadeGrade>();
  private final: { rank: number | null; isTopScore: boolean; grade: ArcadeGrade } | null = null;
  public maxCombo = 0;

  constructor(
    private readonly session: Session,
    saved?: { grades: Iterable<[string, ArcadeGrade]>; maxCombo: number }
  ) {
    if (!saved) return;
    this.grades = new Map(saved.grades);
    this.maxCombo = saved.maxCombo;
  }

  public get stageGrades(): Array<[string, ArcadeGrade]> {
    return [...this.grades];
  }

  public beginAttempt(): void {
    const [p1, p2] = this.session.state.players;
    this.start = [p1.score, p2.score];
    this.tally = null;
  }

  public get stageScore(): number {
    const { players: [p1, p2], twoPlayer } = this.session.state;
    const score1 = this.tally?.p1Start ?? p1.score;
    const score2 = this.tally?.p2Start ?? p2.score;
    return Math.max(0, score1 - this.start[0], twoPlayer ? score2 - this.start[1] : 0);
  }

  public noteCombo(count: number): void {
    this.maxCombo = Math.max(this.maxCombo, count);
  }

  public get bestStageGrade(): ArcadeGrade | null {
    let best: ArcadeGrade | null = null;
    for (const grade of this.grades.values()) {
      if (!best || GRADE_RANK[grade] > GRADE_RANK[best]) best = grade;
    }
    return best;
  }

  public clear(stage: StageDef, score: number, bonus: number, grade: ArcadeGrade): Tally {
    if (this.tally) return this.tally;
    const { players: [p1, p2], twoPlayer } = this.session.state;
    const p1Start = p1.score;
    const p2Start = p2.score;
    this.session.addScore(0, bonus);
    if (twoPlayer && p2.active) this.session.addScore(1, bonus);
    this.grades.set(stage.id, grade);
    const world = Math.max(1, Math.min(4, stage.worldIndex + 1)) as WorldNumber;
    const best = progressStore.recordStageClear(stage.id, world, score + bonus, grade);
    this.tally = {
      p1Start, p2Start, p1Target: p1.score, p2Target: p2.score,
      newBest: best.isNewBestScore || best.isNewBestGrade
    };
    return this.tally;
  }

  /** The average of the stage grades. The stage that ended a run counts as nothing. */
  private runGrade(completed: boolean): ArcadeGrade {
    let sum = 0;
    for (const grade of this.grades.values()) sum += GRADE_RANK[grade];
    const average = sum / Math.max(1, this.grades.size + (completed ? 0 : 1));
    return average >= 3.5 ? 'S' : average >= 2.5 ? 'A' : average >= 1.5 ? 'B' : 'C';
  }

  public finish(difficulty: Difficulty, worldReached: number, completed = false) {
    if (this.final) return this.final;
    const { players: [p1, p2], twoPlayer } = this.session.state;
    const lead = twoPlayer && p2.active && p2.score > p1.score ? p2 : p1;
    const score = lead.score;
    const grade = this.runGrade(completed);
    const record = score > 0 ? progressStore.recordRunScore({
      initials: (FIGHTER_MAP[lead.activeFighter]?.shortName ?? 'PLR').slice(0, 3),
      score, heroId: lead.activeFighter, difficulty, worldReached, grade, runId: this.session.runId
    }) : { rank: null, isTopScore: false };
    this.final = { ...record, grade };
    if (completed) clearRun(this.session.runId);
    return this.final;
  }
}
