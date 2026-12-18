import { FIGHTER_MAP, PLAYABLE_IDS } from '../data/characters';
import type { FighterId, GameSessionState, PlayerSessionState, TeamMemberState } from '../types/game';

function createTeam(lead: FighterId): TeamMemberState[] {
  const ordered: FighterId[] = [lead, ...PLAYABLE_IDS.filter((id) => id !== lead)];
  return ordered.map((id) => {
    const def = FIGHTER_MAP[id];
    return {
      id,
      hp: def.maxHp,
      maxHp: def.maxHp,
      ko: false,
      pendingRegen: 0
    };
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

  public makeInitialState(
    twoPlayer: boolean,
    p1Lead: FighterId,
    p2Lead: FighterId,
    stageId = 'w1-1'
  ): GameSessionState {
    return {
      twoPlayer,
      currentStageId: stageId,
      players: [
        createPlayerState(0, true, p1Lead),
        createPlayerState(1, twoPlayer, p2Lead)
      ],
      clearedStages: [],
      world1Cleared: false,
      bossIntroSeen: false
    };
  }

  public startNewCampaign(
    twoPlayer: boolean,
    p1Lead: FighterId,
    p2Lead: FighterId,
    stageId = 'w1-1'
  ): void {
    this.state = this.makeInitialState(twoPlayer, p1Lead, p2Lead, stageId);
  }

  public resetTeamHealthForStage(playerIndex: 0 | 1): void {
    const p = this.state.players[playerIndex];
    if (!p.active) return;
    for (const member of p.team) {
      member.ko = false;
      member.hp = Math.min(member.maxHp, Math.max(member.hp, Math.round(member.maxHp * 0.65)));
      member.pendingRegen = 0;
    }
    const cur = p.team.find((m) => m.id === p.activeFighter);
    if (!cur || cur.ko) {
      p.activeFighter = p.team[0].id;
    }
  }

  public continuePlayer(playerIndex: 0 | 1): void {
    const p = this.state.players[playerIndex];
    p.lives = 3;
    p.continuesUsed += 1;
    p.score = Math.floor(p.score / 10) * 10 + 1; // Classic arcade continue score marker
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
    // Extra 1UP every 25,000 points
    const prevMilestone = Math.floor(prev / 25000);
    const nextMilestone = Math.floor(p.score / 25000);
    if (nextMilestone > prevMilestone) {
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
