import type { Catalog } from '@App/config/content/catalog';
import type { PreparedUnit } from '@App/ecs/features/round/prepareUnit';
import type { BattleRow } from '@App/ecs/features/round/events';
import { initializeRound } from '@App/ecs/features/round/initializeRound';
import { stepCombat } from '@App/ecs/tick';
import { createRng } from '@Infrastructure/random/rng';
import { findEntityById } from '@Infrastructure/ecs/entityId/findEntityById';

export type RoundInput = {
  left: PreparedUnit;
  right: PreparedUnit;
  catalog: Catalog;
  seed: number;
  mode?: 'full' | 'summary';
};

export function runRound({ left, right, catalog, seed, mode = 'full' }: RoundInput) {
  const { world, clock, initialUnits } = initializeRound(left, right, catalog, seed);
  const rng = createRng(seed);
  const rows: BattleRow[] = [];
  for (let i = 0; i < catalog.game.max_ticks; i++) {
    stepCombat(world, catalog, rng, mode === 'full' ? rows : undefined);
    const outcome = clock.ComponentRoundOutcome;
    if (!outcome) continue;
    const finalHp = {
      left: findEntityById(world, 'left')!.ComponentHealth!,
      right: findEntityById(world, 'right')!.ComponentHealth!,
    };
    return {
      initialUnits, seed, outcome, reason: outcome.reason, finalHp,
      ticks: clock.ComponentTick!, rows: Object.freeze(rows),
    };
  }
  throw new Error('Round reached tick limit without an outcome');
}

export type RoundReport = ReturnType<typeof runRound>;
