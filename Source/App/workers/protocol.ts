import type { TournamentInput, TournamentProgress, TournamentReport } from '@App/services/TournamentService';

export type GameplayInput = Omit<TournamentInput, 'mode'>;
export type RunMessage = { type: 'run'; jobId: number; input: GameplayInput };
export type WorkerReply = { jobId: number } & (
  | { type: 'progress'; progress: TournamentProgress }
  | { type: 'success'; report: TournamentReport }
  | { type: 'failure'; reason: string; matchId?: string }
);
