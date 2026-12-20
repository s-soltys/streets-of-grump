import { RunResults } from './RunResults';
import { FIGHTER_MAP, PLAYABLE_IDS } from '../data/characters';
import { getTeamModifiers, type ComputedTeamModifiers, type StoryPhaseId } from '../data/storyArc';
import type {
  FighterId,
  GameSessionState,
  PlayerSessionState,
  TeamMemberState,
  WeaponType
} from '../types/game';

export interface PreBossCarryover {
  stageId: string;
  timeLeft: number;
  p1Hp: number;
  p1Weapon?: WeaponType | null;
  p1WeaponUses?: number;
  p2Hp?: number;
  p2Weapon?: WeaponType | null;
  p2WeaponUses?: number;
}

function createTeam(lead: FighterId): TeamMemberState[] {
  const ordered: FighterId[] = [lead, ...PLAYABLE_IDS.filter((id) => id !== lead)];
  return ordered.map((id) => {
    const def = FIGHTER_MAP[id];
    return { id, hp: def.maxHp, maxHp: def.maxHp, ko: false, pendingRegen: 0 };
  });
}

function createPlayerState(playerIndex: 0 | 1, active: boolean, lead: FighterId): PlayerSessionState {
  return {
    playerIndex,
    active,
    activeFighter: lead,
    team: createTeam(lead),
    lives: 3,
    score: 0,
    continuesUsed: 0
  };
}

class SessionStoreClass {
  public state: GameSessionState = this.makeInitialState(false, 'danny', 'brian', 'w1-1');
  public results = new RunResults(this);
  private preBossCarryover: PreBossCarryover | null = null;
  private cachedMods: ComputedTeamModifiers | null = null;
  private cachedModsKey = '';

  public makeInitialState(twoPlayer: boolean, p1Lead: FighterId, p2Lead: FighterId, stageId = 'w1-1'): GameSessionState {
    const phases: StoryPhaseId[] = ['bound_by_force'];
    const completedNodes = ['glasgow_binding'];
    if (stageId === 'w2-3' || stageId === 'w2-r' || stageId.startsWith('w3-')) {
      phases.push('corvid_awakening');
      completedNodes.push('berlin_corvid_ritual');
    }
    if (stageId === 'w2-r' || stageId.startsWith('w3-')) {
      phases.push('hanma_respect');
      completedNodes.push('berlin_dome_hanmas');
    }
    return {
      twoPlayer,
      currentStageId: stageId,
      players: [createPlayerState(0, true, p1Lead), createPlayerState(1, twoPlayer, p2Lead)],
      clearedStages: [],
      clearedWorlds: [],
      bossIntrosSeen: {},
      completedStoryNodes: completedNodes,
      activePhases: phases
    };
  }

  public startNewCampaign(twoPlayer: boolean, p1Lead: FighterId, p2Lead: FighterId, stageId = 'w1-1'): void {
    this.state = this.makeInitialState(twoPlayer, p1Lead, p2Lead, stageId);
    this.results = new RunResults(this);
    this.preBossCarryover = null;
    this.cachedMods = null;
    this.cachedModsKey = '';
  }

  public savePreBossCarryover(c: PreBossCarryover): void {
    this.preBossCarryover = { ...c };
  }

  public consumePreBossCarryover(stageId: string): PreBossCarryover | null {
    if (!this.preBossCarryover || this.preBossCarryover.stageId !== stageId) return null;
    const saved = this.preBossCarryover;
    this.preBossCarryover = null;
    return saved;
  }

  public unlockStoryNode(nodeId: string, phase?: StoryPhaseId): void {
    if (!this.state.completedStoryNodes.includes(nodeId)) {
      this.state.completedStoryNodes.push(nodeId);
    }
    if (phase && !this.state.activePhases.includes(phase)) {
      this.state.activePhases.push(phase);
      this.cachedMods = null;
    }
  }

  public hasPhase(phase: StoryPhaseId): boolean {
    return this.state.activePhases.includes(phase);
  }

  public setPhaseEnabled(phase: StoryPhaseId, enabled: boolean): void {
    const has = this.state.activePhases.includes(phase);
    if (enabled && !has) {
      this.state.activePhases.push(phase);
      this.cachedMods = null;
    } else if (!enabled && has) {
      this.state.activePhases = this.state.activePhases.filter((p) => p !== phase);
      this.cachedMods = null;
    }
  }

  public getTeamModifiers(): ComputedTeamModifiers {
    const key = this.state.activePhases.join('|');
    if (this.cachedMods && this.cachedModsKey === key) {
      return this.cachedMods;
    }
    this.cachedModsKey = key;
    this.cachedMods = getTeamModifiers(this.state.activePhases);
    return this.cachedMods;
  }

  public healWholeParty(): void {
    for (const p of this.state.players) {
      for (const m of p.team) {
        m.ko = false;
        m.hp = m.maxHp;
        m.pendingRegen = 0;
      }
    }
  }

  public resetTeamHealthForStage(playerIndex: 0 | 1): void {
    const p = this.state.players[playerIndex];
    if (!p.active) return;
    for (const member of p.team) {
      member.ko = false;
      member.hp = Math.min(member.maxHp, Math.max(member.hp, Math.round(member.maxHp * 0.7)));
      member.pendingRegen = 0;
    }
    const cur = p.team.find((m) => m.id === p.activeFighter);
    if (!cur || cur.ko) p.activeFighter = p.team[0].id;
  }

  public continuePlayer(playerIndex: 0 | 1): void {
    const p = this.state.players[playerIndex];
    p.lives = 3;
    p.continuesUsed += 1;
    p.score = Math.floor(p.score / 10) * 10 + 1;
    for (const member of p.team) {
      member.hp = member.maxHp;
      member.ko = false;
      member.pendingRegen = 0;
    }
    p.activeFighter = p.team[0].id;
  }

  public addScore(playerIndex: 0 | 1, amount: number): boolean {
    const p = this.state.players[playerIndex];
    const prev = p.score;
    p.score += amount;
    if (Math.floor(p.score / 30000) > Math.floor(prev / 30000)) {
      p.lives = Math.min(9, p.lives + 1);
      return true;
    }
    return false;
  }

  public getMember(playerIndex: 0 | 1, id: FighterId): TeamMemberState {
    const p = this.state.players[playerIndex];
    return p.team.find((m) => m.id === id) ?? p.team[0];
  }
}

export const sessionStore = new SessionStoreClass();
