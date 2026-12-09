import type { StageId } from './game.ts';

export const MATCH_STAGES = ['supermarket', 'night-market', 'japanese-market', 'seoul-pop-market'] as const satisfies readonly StageId[];
export const STAGE_VOTE_MS = 20_000;
export const STAGE_REVEAL_MS = 3_000;
export const STAGE_REVEAL_CUE_MS = 520;
export const CHARACTER_PICK_MS = 25_000;
export const PARTY_JOIN_MS = 30_000;

export type SetupPhase = 'waiting' | 'voting' | 'revealing' | 'selecting';
export type SetupPlayer = { seat: number; name: string; online: boolean; character: number | null; vote: StageId | null };
export type SetupSnapshot = {
  type: 'setup';
  phase: SetupPhase;
  stage: StageId | null;
  remainingMs: number;
  players: SetupPlayer[];
};

export function isMatchStage(value: unknown): value is StageId {
  return MATCH_STAGES.some(stage => stage === value);
}

export function countStageVotes(votes: readonly (StageId | null | undefined)[]) {
  const counts = Object.fromEntries(MATCH_STAGES.map(stage => [stage, 0])) as Record<StageId, number>;
  for (const vote of votes) if (vote) counts[vote]++;
  return counts;
}

export function leadingStages(votes: readonly (StageId | null | undefined)[]) {
  const counts = countStageVotes(votes);
  const highest = Math.max(...MATCH_STAGES.map(stage => counts[stage]));
  return highest ? MATCH_STAGES.filter(stage => counts[stage] === highest) : [MATCH_STAGES[0]];
}
