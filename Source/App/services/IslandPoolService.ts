import { builds as enumerateBuilds, validateLoadout } from '@App/config/content/levels';
import { estimateIslandWork, islandDefaults, type GenerationMetrics, type IslandInput } from '@App/generator/island';
import { collectCandidates, selectOpponents, type Finalist, type GenerationResult } from '@App/generator/opponents';
import { genomeKey } from '@App/generator/population';
import { createIslandWorker } from '@App/workers/createIslandWorker';
import type { IslandReply, IslandRequest } from '@App/workers/islandProtocol';
import { hashString } from '@Infrastructure/random/rng';
import { formatDuration, progressLog } from '@Infrastructure/log';

export type PoolInput = Omit<IslandInput, 'islandId' | 'seed'> & {
  islands: number;
  masterSeed: number;
  migrationRate?: number;
};
export type IslandProgress = GenerationMetrics & { jobId: number };
type Options = { signal?: AbortSignal; onProgress?: (progress: IslandProgress) => void };
type Transport = Pick<Worker, 'postMessage' | 'terminate' | 'addEventListener' | 'removeEventListener'>;

function plan(input: PoolInput) {
  const { islands, masterSeed, migrationRate = 0, ...base } = input;
  if (!Number.isSafeInteger(islands) || islands < 1) throw new Error('Invalid island count');
  if (masterSeed !== (masterSeed >>> 0)) throw new Error('Invalid master seed');
  if (!Number.isFinite(migrationRate) || migrationRate < 0 || migrationRate > 1) throw new Error('Invalid migration rate');
  const size = base.populationSize ?? islandDefaults.populationSize;
  const migrantCount = islands === 1 ? 0 : Math.floor(migrationRate * (size - 1));
  const island = (islandId: number) => ({ ...base, islandId, seed: hashString(masterSeed + ':island:' + islandId) });
  const work = estimateIslandWork(island(0));
  if (!Number.isSafeInteger(work.maxTicks * islands)) throw new Error('Pool estimate exceeds safe integer range');
  return { island, size, migrantCount };
}

function checkProgress(reply: Extract<IslandReply, { type: 'progress' }>, input: PoolInput,
  expected: number, size: number, migrantCount: number) {
  const { metrics: m, finalists } = reply;
  const rate = (value: number) => Number.isFinite(value) && value >= 0 && value <= 1;
  const main = size * (size - 1) / 2;
  if (!m || m.islandId !== reply.islandId || m.generation !== expected || expected > input.generations ||
    !rate(m.bestWinRate) || !rate(m.meanWinRate) || !Number.isInteger(m.distinctCount) ||
    m.distinctCount < 1 || m.distinctCount > size || !Number.isInteger(m.seriesPlayed) ||
    m.seriesPlayed < main || m.seriesPlayed > main * 4 || !Array.isArray(finalists) ||
    finalists.length !== Math.min(m.distinctCount, expected === input.generations ? size : migrantCount)) {
    throw new Error('Invalid island progress');
  }
  const seen = new Set<string>();
  let rank = 0;
  for (const entry of finalists) {
    if (entry.islandId !== reply.islandId || !Number.isInteger(entry.rank) || entry.rank <= rank ||
      entry.rank > size || !rate(entry.winRate) || !validateLoadout(entry.skillIds, input.draft, input.catalog).ok ||
      entry.key !== genomeKey(entry.skillIds) || seen.has(entry.key)) throw new Error('Invalid island finalist');
    seen.add(entry.key);
    rank = entry.rank;
  }
}

export class IslandPoolService {
  private sequence = 0;
  private cancel?: () => void;
  private latest = new Map<number, IslandProgress>();

  constructor(private readonly createWorker: () => Transport = createIslandWorker) {}

  get progress(): ReadonlyMap<number, IslandProgress> { return this.latest; }

  clear() {
    this.cancel?.();
    this.latest.clear();
  }

  async run(request: PoolInput, { signal, onProgress }: Options = {}): Promise<GenerationResult> {
    this.clear();
    signal?.throwIfAborted();
    const input = structuredClone(request);
    const { island, size, migrantCount } = plan(input);
    const { islands, generations, masterSeed } = input;
    const jobId = ++this.sequence;
    const started = performance.now();
    const scope = `pool #${jobId}`;
    progressLog(scope, `start — ${islands} island(s) × ${generations} generations, population ${size}, `
      + `migrants ${migrantCount}, seed ${masterSeed}`);
    const latest = this.latest;
    return new Promise((resolve, reject) => {
      const workers: Transport[] = [];
      const dispose: (() => void)[] = [];
      const waiting = new Map<number, Finalist[]>();
      const pools: Finalist[][] = [];
      let candidates: ReturnType<typeof collectCandidates> | undefined;
      let settled = false;
      const cleanup = () => {
        settled = true;
        this.cancel = undefined;
        signal?.removeEventListener('abort', abort);
        dispose.forEach(remove => remove());
        workers.forEach(worker => worker.terminate());
      };
      const fail = (reason: unknown) => {
        if (settled) return;
        cleanup();
        progressLog(scope, `failed after ${formatDuration(performance.now() - started)}: `
          + (reason instanceof Error ? reason.message : String(reason)));
        reject(reason);
      };
      const abort = () => fail(signal?.reason ?? new DOMException('Generation cancelled', 'AbortError'));
      const finish = (result: GenerationResult) => {
        cleanup();
        progressLog(scope, `finished in ${formatDuration(performance.now() - started)} — `
          + `level ${result.level.id}, ${result.selected.length} opponents`);
        resolve(result);
      };
      const post = (message: IslandRequest) => {
        if (!settled) workers[message.islandId].postMessage(message);
      };
      const select = (keys: string[]) => finish(selectOpponents(input, candidates!, keys));
      const receive = (id: number, reply: IslandReply) => {
        if (settled || (Number.isSafeInteger(reply?.jobId) && reply.jobId !== jobId)) return;
        if (reply?.jobId !== jobId || reply.islandId !== id) throw new Error('Invalid island reply');
        if (reply.type === 'failure') throw new Error('Island ' + id + ': ' + reply.reason +
          (reply.matchId ? ' (' + reply.matchId + ')' : ''));
        if (reply.type === 'ranking' && id === 0 && candidates) return select(reply.keys);
        if (reply.type !== 'progress' || waiting.has(id)) throw new Error('Unexpected island reply');
        checkProgress(reply, input, (latest.get(id)?.generation ?? 0) + 1, size, migrantCount);
        const progress = { ...reply.metrics, jobId };
        latest.set(id, progress);
        onProgress?.({ ...progress });
        if (settled) return;
        const generation = progress.generation;
        if (generation !== generations && !migrantCount) return;
        waiting.set(id, reply.finalists);
        if (waiting.size !== islands) return;
        const batch = workers.map((_, index) => waiting.get(index)!);
        waiting.clear();
        if (generation < generations) {
          progressLog(scope, `generation ${generation} complete on all islands — exchanging migrants`);
          batch.forEach((entries, from) => post({ type: 'resume', jobId, islandId: (from + 1) % islands,
            generation, migrants: entries.map(entry => entry.skillIds) }));
          return;
        }
        pools.push(...batch);
        candidates = collectCandidates(pools);
        for (const skillIds of enumerateBuilds(input.draft, input.catalog)) {
          const key = genomeKey(skillIds);
          if (!candidates.has(key)) candidates.set(key, { key, skillIds, origins: [] });
        }
        const builds = [...candidates.values()].map(item => item.skillIds);
        progressLog(scope, `generations complete — ${candidates.size} unique builds, `
          + `boss comparison over ${builds.length} of them`);
        if (builds.length === 1) return select([genomeKey(builds[0])]);
        post({ type: 'compare', jobId, islandId: 0, builds, seed: hashString(masterSeed + ':boss') });
      };
      this.cancel = abort;
      try {
        signal?.addEventListener('abort', abort, { once: true });
        for (let id = 0; id < islands; id++) {
          const worker = this.createWorker();
          workers.push(worker);
          const message = (event: MessageEvent<IslandReply>) => {
            try { receive(id, event.data); } catch (error) { fail(error); }
          };
          const error = (event: ErrorEvent) => fail(new Error(event.message || 'Island worker failed'));
          const decode = () => fail(new Error('Cannot decode island message'));
          dispose.push(() => {
            worker.removeEventListener('message', message);
            worker.removeEventListener('error', error);
            worker.removeEventListener('messageerror', decode);
          });
          worker.addEventListener('message', message);
          worker.addEventListener('error', error);
          worker.addEventListener('messageerror', decode);
        }
        workers.forEach((_, islandId) => post({ type: 'start', jobId, islandId, input: island(islandId), migrantCount }));
      } catch (error) {
        fail(error);
      }
    });
  }
}
