import { createAttemptSeed } from '@App/services/browserAttemptSeed';
import { freezeReport } from '@App/services/tournamentReport';
import type { TournamentProgress, TournamentReport } from '@App/services/TournamentService';
import { createTournamentWorker } from '@App/workers/createTournamentWorker';
import type { GameplayInput, RunMessage, WorkerReply } from '@App/workers/protocol';

export type TournamentTransport = Pick<Worker, 'postMessage' | 'terminate' | 'addEventListener' | 'removeEventListener'>;
type Options = { signal?: AbortSignal; onProgress?: (progress: TournamentProgress) => void };

export class TournamentWorkerError extends Error {
  constructor(message: string, readonly matchId?: string) {
    super(message);
  }
}

// Check the envelope and report structure without copying or parsing the replay log again.
function validReply(reply: WorkerReply, input: GameplayInput): boolean {
  const count = input.level.participants;
  const total = count * (count - 1) / 2;
  switch (reply.type) {
    case 'progress': {
      const p = reply.progress;
      if (!p || !Number.isSafeInteger(p.completed) || p.completed < 1) return false;
      if (p.phase === 'main') return p.total === total && p.completed <= total;
      return p.phase === 'playoff' && Number.isInteger(p.pass) && p.pass >= 1 && p.pass <= 3;
    }
    case 'failure':
      return typeof reply.reason === 'string' && !!reply.reason &&
        (reply.matchId === undefined || typeof reply.matchId === 'string');
    case 'success': {
      const r = reply.report;
      return !!r && r.levelId === input.level.id && r.attemptSeed === input.attemptSeed &&
        typeof r.playerId === 'string' && Array.isArray(r.resolution) &&
        Array.isArray(r.standings) && r.standings.length === count &&
        r.standings.every((s, i) => s?.rank === i + 1 && typeof s.id === 'string' && Array.isArray(s.skillIds)) &&
        Array.isArray(r.matches) && r.matches.length >= total &&
        r.matches.every((m, i) => m?.mode === 'full' && m.sequence === i &&
          Array.isArray(m.rounds) && m.rounds.length === m.roundsPlayed && m.roundsPlayed > 0);
    }
    default:
      return false;
  }
}

/** One Game command owns one session. Clearing it also cancels a running attempt. */
export class TournamentSessionService {
  private lastSeed?: number;
  private nextJobId = 1;
  private cancel?: () => void;
  private current?: TournamentReport;

  constructor(private readonly createWorker: () => TournamentTransport = createTournamentWorker) {}

  get report(): TournamentReport | undefined {
    return this.current;
  }

  get completed(): TournamentReport {
    if (!this.current) throw new Error('Tournament has not finished');
    return this.current;
  }

  nextSeed(): number {
    return createAttemptSeed(this.lastSeed);
  }

  clear(): void {
    this.cancel?.();
    this.current = undefined;
  }

  run(input: GameplayInput, { signal, onProgress }: Options = {}): Promise<TournamentReport> {
    this.clear();
    this.lastSeed = input.attemptSeed;
    const jobId = this.nextJobId++;
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      const worker = this.createWorker();
      let settled = false;
      const cleanup = () => {
        settled = true;
        this.cancel = undefined;
        signal?.removeEventListener('abort', abort);
        worker.removeEventListener('message', message);
        worker.removeEventListener('error', error);
        worker.removeEventListener('messageerror', messageError);
        worker.terminate();
      };
      const fail = (reason: unknown) => {
        if (settled) return;
        cleanup();
        reject(reason);
      };
      const abort = () => fail(signal?.reason ?? new DOMException('Tournament cancelled', 'AbortError'));
      const error = (event: ErrorEvent) => fail(new TournamentWorkerError(event.message || 'Worker failed'));
      const messageError = () => fail(new TournamentWorkerError('Cannot decode worker message'));
      const message = ({ data }: MessageEvent<WorkerReply>) => {
        if (settled) return;
        if (Number.isSafeInteger(data?.jobId) && data.jobId !== jobId) return;
        try {
          if (data?.jobId !== jobId || !validReply(data, input)) {
            throw new TournamentWorkerError('Invalid tournament worker reply');
          }
          switch (data.type) {
            case 'progress':
              onProgress?.(data.progress);
              break;
            case 'failure':
              fail(new TournamentWorkerError(data.reason, data.matchId));
              break;
            case 'success':
              this.current = freezeReport(data.report);
              cleanup();
              resolve(data.report);
              break;
          }
        } catch (cause) {
          fail(cause);
        }
      };
      this.cancel = abort;
      try {
        signal?.addEventListener('abort', abort, { once: true });
        worker.addEventListener('message', message);
        worker.addEventListener('error', error);
        worker.addEventListener('messageerror', messageError);
        worker.postMessage({ type: 'run', jobId, input } satisfies RunMessage);
      } catch (cause) {
        fail(cause);
      }
    });
  }
}
