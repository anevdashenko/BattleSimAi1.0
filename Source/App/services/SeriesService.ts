import type { Catalog } from '@App/config/content/catalog';
import type { PreparedUnit } from '@App/ecs/features/round/prepareUnit';
import type {
  ComponentPairIds, ComponentSeriesOutcome, ComponentSeriesScore,
} from '@App/ecs/features/series/components';
import { scoreRoundSystem } from '@App/ecs/features/series/scoreRoundSystem';
import { finishTick } from '@App/ecs/tick';
import { createWorld } from '@App/ecs/world';
import { runRound, type RoundReport } from '@App/services/CombatService';
import { hashString } from '@Infrastructure/random/rng';

export type MatchPhase =
  | { phase: 'main'; groupId: null; pass: 0 }
  | { phase: 'playoff'; groupId: string; pass: number };

export function matchIdentity(seed: number, match: MatchPhase, pair: ComponentPairIds) {
  return [seed, match.phase, match.groupId, match.pass, [...pair].sort()] as const;
}

export type SeriesInput = {
  left: PreparedUnit;
  right: PreparedUnit;
  catalog: Catalog;
  attemptSeed: number;
  bestOf?: number;
  match?: MatchPhase;
  mode?: 'full' | 'summary';
};

type Result = Readonly<MatchPhase & {
  matchId: string;
  attemptSeed: number;
  participantIds: ComponentPairIds;
  bestOf: number;
  roundsPlayed: number;
  score: Readonly<ComponentSeriesScore>;
  outcome: Readonly<ComponentSeriesOutcome>;
}>;

export type SeriesReport = Result & { readonly mode: 'full'; readonly rounds: readonly RoundReport[] };
export type SeriesSummary = Result & { readonly mode: 'summary' };

export function runSeries(input: SeriesInput & { mode?: 'full' }): SeriesReport;
export function runSeries(input: SeriesInput & { mode: 'summary' }): SeriesSummary;
export function runSeries(input: SeriesInput): SeriesReport | SeriesSummary;
export function runSeries(input: SeriesInput): SeriesReport | SeriesSummary {
  const { catalog, attemptSeed, bestOf = catalog.game.best_of, mode = 'full' } = input;
  const match: MatchPhase = input.match ?? { phase: 'main', groupId: null, pass: 0 };
  if (attemptSeed !== (attemptSeed >>> 0)) throw new Error('Expected unsigned 32-bit attempt seed');
  if (!Number.isSafeInteger(bestOf) || bestOf < 1 || bestOf % 2 !== 1) throw new Error('Invalid bestOf');
  if (match.phase === 'playoff' && (!match.groupId.trim() || !Number.isSafeInteger(match.pass) || match.pass < 1)) {
    throw new Error('Invalid playoff group or pass');
  }
  if (input.left.participantId === input.right.participantId) throw new Error('Duplicate participant ID');
  const [left, right] = input.left.participantId < input.right.participantId
    ? [input.left, input.right] : [input.right, input.left];
  const participantIds: ComponentPairIds = [left.participantId, right.participantId];
  const identity = matchIdentity(attemptSeed, match, participantIds);
  const matchId = JSON.stringify(identity);

  // The competition world outlives each individual combat world.
  const world = createWorld();
  const series = world.add({
    ComponentEntityId: { id: matchId },
    ComponentPairIds: participantIds,
    ComponentBestOf: bestOf,
    ComponentSeriesScore: { left: 0, right: 0 },
    ComponentRoundsPlayed: 0,
  });
  const rounds: RoundReport[] = [];
  for (let index = 0; index < bestOf; index++) {
    const seed = hashString(JSON.stringify([...identity, index]));
    const round = runRound({ left, right, catalog, seed, mode });
    if (mode === 'full') rounds.push(round);
    world.addComponent(series, 'EventRoundCompleted', { index, outcome: round.outcome });
    scoreRoundSystem(world);
    finishTick(world);

    if (series.ComponentSeriesOutcome) {
      const result: Result = {
        ...match, matchId, attemptSeed, participantIds, bestOf,
        roundsPlayed: series.ComponentRoundsPlayed!,
        score: { ...series.ComponentSeriesScore! },
        outcome: { ...series.ComponentSeriesOutcome },
      };
      return mode === 'full' ? { ...result, mode, rounds } : { ...result, mode };
    }
  }
  throw new Error('Series reached its round limit without an outcome');
}
