import type { ComponentPairIds, ComponentSeriesOutcome } from '@App/ecs/features/series/components';

export type ComponentLoadout = readonly string[];
export type ComponentPoints = number;
export type ComponentPlayoffPoints = number;
export type ComponentRank = number;
export type ComponentSeriesCount = number;
export type TagMainComplete = true;
export type EventSeriesCompleted = {
  sequence: number;
  phase: 'main' | 'playoff';
  participantIds: ComponentPairIds;
  outcome: ComponentSeriesOutcome;
};
