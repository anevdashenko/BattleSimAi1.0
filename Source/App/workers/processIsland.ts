import { evolveIsland } from '@App/generator/island';
import { compareFinalists } from '@App/generator/opponents';
import { TournamentMatchError } from '@App/services/TournamentService';
import type { IslandRequest, IslandReply } from '@App/workers/islandProtocol';
import { formatDuration, progressLog } from '@Infrastructure/log';

export function createIslandProcessor(send: (reply: IslandReply) => void) {
  let start: Extract<IslandRequest, { type: 'start' }> | undefined;
  let iterator: ReturnType<typeof evolveIsland>;
  let generation = 0;
  return (message: IslandRequest) => {
    const { jobId, islandId } = message;
    const scope = `island ${islandId + 1}`;
    try {
      if (message.type === 'start') {
        if (start || message.input.islandId !== islandId) throw new Error('Invalid island start');
        start = message;
        iterator = evolveIsland(start.input);
        progressLog(scope, `job #${jobId} started — ${start.input.generations} generations, `
          + `population ${start.input.populationSize ?? 8}, seed ${start.input.seed}`);
      }
      if (!start || start.jobId !== jobId || start.islandId !== islandId) throw new Error('Unknown island job');
      const { input, migrantCount } = start;
      if (message.type === 'compare') {
        if (generation !== input.generations || islandId !== 0) throw new Error('Unexpected boss comparison');
        const started = performance.now();
        progressLog(scope, `boss comparison over ${message.builds.length} builds…`);
        const keys = compareFinalists(input, message.builds, message.seed);
        progressLog(scope, `boss comparison done in ${formatDuration(performance.now() - started)}`);
        send({ type: 'ranking', jobId, islandId, keys });
        return;
      }
      if (message.type === 'resume' && (!migrantCount || generation !== message.generation ||
        message.migrants.length > migrantCount)) throw new Error('Invalid migration barrier');
      let step = iterator.next(message.type === 'resume' ? message.migrants : undefined);
      while (!step.done) {
        const { metrics, finalists } = step.value;
        generation = metrics.generation;
        const last = generation === input.generations;
        send({ type: 'progress', jobId, islandId, metrics,
          finalists: last ? finalists : finalists.slice(0, migrantCount) });
        if (last || migrantCount) return;
        step = iterator.next();
      }
      throw new Error('Unexpected end of island');
    } catch (error) {
      send({ type: 'failure', jobId, islandId,
        reason: (error instanceof Error ? error.message : String(error)).slice(0, 240) || 'Island failed',
        ...(error instanceof TournamentMatchError ? { matchId: error.matchId } : {}),
      });
    }
  };
}
