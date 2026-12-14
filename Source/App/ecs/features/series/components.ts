import type { ComponentRoundOutcome } from '@App/ecs/features/round/components';

export type ComponentPairIds = readonly [string, string];
export type ComponentBestOf = number;
export type ComponentSeriesScore = { left: number; right: number };
export type ComponentRoundsPlayed = number;
export type ComponentSeriesOutcome =
  | { kind: 'winner'; winnerId: string }
  | { kind: 'doubleLoss' };
export type EventRoundCompleted = {
  index: number;
  outcome: ComponentRoundOutcome;
};
