import type { StageId } from './game.ts';

export const MATCH_STAGES = ['supermarket', 'night-market', 'japanese-market'] as const;
export const STAGE_SPIN_MS = 4_000;
export const CHARACTER_PICK_MS = 25_000;
export const PARTY_JOIN_MS = 30_000;

export type SetupPhase = 'waiting' | 'spinning' | 'selecting';
export type SetupPlayer = { seat: number; name: string; online: boolean; character: number | null };
export type SetupSnapshot = {
  type: 'setup';
  phase: SetupPhase;
  stage: StageId | null;
  remainingMs: number;
  players: SetupPlayer[];
};
