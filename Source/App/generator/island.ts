import { readDraft } from '@App/config/content/levels';
import { breed, genomeKey, initialPopulation, type Genome, type Pool } from '@App/generator/population';
import { runTournament } from '@App/services/TournamentService';
import { tournamentLog } from '@App/services/tournamentLog';
import { createRng, hashString } from '@Infrastructure/random/rng';
import { formatDuration, progressLog } from '@Infrastructure/log';

export const islandDefaults = { populationSize: 8, mutationProbability: 0.2 } as const;

export type IslandInput = Pool & {
  islandId: number;
  seed: number;
  generations: number;
  populationSize?: number;
  mutationProbability?: number;
};

export type GenerationMetrics = {
  islandId: number;
  generation: number;
  bestWinRate: number;
  meanWinRate: number;
  distinctCount: number;
  seriesPlayed: number;
};

function settings(input: IslandInput) {
  const { islandId, seed, generations, catalog, populationSize = islandDefaults.populationSize,
    mutationProbability = islandDefaults.mutationProbability } = input;
  if (!Number.isSafeInteger(islandId) || islandId < 0) throw new Error('Invalid island ID');
  if (seed !== (seed >>> 0)) throw new Error('Expected uint32 island seed');
  if (!Number.isSafeInteger(generations) || generations < 1) throw new Error('Invalid generation count');
  if (!Number.isSafeInteger(populationSize) || populationSize < 2) throw new Error('Invalid population size');
  if (!Number.isFinite(mutationProbability) || mutationProbability < 0 || mutationProbability > 1) {
    throw new Error('Invalid mutation probability');
  }
  const parsed = readDraft(input.draft, catalog);
  if (!parsed.ok) throw new Error(parsed.issues[0].message);
  const draft = { ...parsed.value, best_of: parsed.value.best_of ?? catalog.game.best_of };
  const p = populationSize;
  const mainSeries = generations * p * (p - 1) / 2;
  const maxSeries = 4 * mainSeries;
  const maxTicks = maxSeries * draft.best_of * catalog.game.max_ticks;
  if (!Number.isSafeInteger(maxTicks)) throw new Error('Island estimate exceeds safe integer range');
  const work = { mainSeries, maxSeries, maxTicks };
  return { islandId, seed, generations, catalog, draft, populationSize, mutationProbability, work };
}

export function estimateIslandWork(input: IslandInput) {
  return settings(input).work;
}

function evaluate(config: ReturnType<typeof settings>, population: Genome[], generation: number) {
  const { draft, catalog, islandId, seed, generations } = config;
  const scope = `island ${islandId + 1} gen ${generation}/${generations}`;
  const started = performance.now();
  const [playerSkillIds, ...opponents] = population;
  const attemptSeed = hashString(JSON.stringify([seed, islandId, 'tournament', generation]));
  const report = runTournament({
    catalog, attemptSeed, mode: 'summary', playerSkillIds,
    level: { ...draft, participants: population.length, opponents },
  }, tournamentLog(scope));
  const ranked = report.standings.map(({ rank, points, skillIds }) => ({
    islandId, rank, skillIds, key: genomeKey(skillIds), winRate: points / (population.length - 1),
  }));
  const seen = new Set<string>();
  const finalists = ranked.filter(({ key }) => {
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const metrics: GenerationMetrics = {
    islandId, generation, bestWinRate: ranked[0].winRate,
    meanWinRate: ranked.reduce((sum, entry) => sum + entry.winRate, 0) / ranked.length,
    distinctCount: finalists.length, seriesPlayed: report.matches.length,
  };
  progressLog(scope, `done in ${formatDuration(performance.now() - started)} — best `
    + `${Math.round(metrics.bestWinRate * 100)}%  mean ${Math.round(metrics.meanWinRate * 100)}%  `
    + `unique ${metrics.distinctCount}  series ${metrics.seriesPlayed}`);
  return { ranked, finalists, metrics, attemptSeed };
}

/** A generation boundary lets the worker pause before breeding without retaining combat logs. */
export function evolveIsland(input: IslandInput) {
  return generationsOf(settings(input));
}

function* generationsOf(config: ReturnType<typeof settings>): Generator<ReturnType<typeof evaluate>, void, readonly Genome[] | undefined> {
  const { seed, islandId, generations, populationSize, mutationProbability } = config;
  const rng = createRng(seed).fork('island:' + islandId);
  let population = initialPopulation(config, populationSize, rng.fork('initial'));
  for (let generation = 1; generation <= generations; generation++) {
    const result = evaluate(config, population, generation);
    const migrants: readonly Genome[] | undefined = yield result;
    if (generation === generations) return;
    population = breed(config, result.ranked.map(entry => entry.skillIds), mutationProbability,
      rng.fork('breed:' + generation), migrants);
  }
}

export function runIsland(input: IslandInput, progress?: (metrics: GenerationMetrics) => void) {
  const config = settings(input);
  const metrics: GenerationMetrics[] = [];
  for (const result of generationsOf(config)) {
    metrics.push(result.metrics);
    progress?.({ ...result.metrics });
    if (result.metrics.generation === config.generations) {
      return { islandId: config.islandId, finalists: result.finalists, metrics, work: config.work };
    }
  }
  throw new Error('Island completed without a generation');
}
