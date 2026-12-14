import { runTournament, TournamentMatchError } from '@App/services/TournamentService';
import type { RunMessage, WorkerReply } from '@App/workers/protocol';

export function processTournament(message: RunMessage, send: (reply: WorkerReply) => void): void {
  const { jobId, input } = message;
  try {
    if (message.type !== 'run') throw new Error('Expected a tournament run request');
    const report = runTournament({ ...input, mode: 'full' }, progress => {
      send({ type: 'progress', jobId, progress });
    });
    send({ type: 'success', jobId, report });
  } catch (error) {
    send({
      type: 'failure', jobId,
      reason: (error instanceof Error ? error.message : String(error)).slice(0, 240) || 'Tournament failed',
      ...(error instanceof TournamentMatchError ? { matchId: error.matchId } : {}),
    });
  }
}
