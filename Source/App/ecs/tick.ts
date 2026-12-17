import { checkFormsSystem, activateFormsSystem } from '@App/ecs/features/skills/formSystems';
import { calculateDamageSystem, applyDamageSystem, healingSystem } from '@App/ecs/features/effects/resolveEffects';
import { collectEventsSystem, type BattleRow } from '@App/ecs/features/round/events';
import { roundOutcomeSystem } from '@App/ecs/features/round/roundOutcomeSystem';
import type { Catalog } from '@App/config/content/catalog';
import type { Rng } from '@Infrastructure/random/rng';
import { recalculateStatsSystem } from '@App/ecs/features/stats/recalculateStatsSystem';
import { maxHealthSystem } from '@App/ecs/features/vitals/maxHealthSystem';
import { cooldownSystem } from '@App/ecs/features/skills/cooldownSystem';
import { instantiateEffectsSystem } from '@App/ecs/features/effects/instantiateEffectsSystem';
import { bleedSystem } from '@App/ecs/features/bleed/bleedSystem';
import { shieldSystem } from '@App/ecs/features/shield/shieldSystem';
import { destroySystem } from '@App/ecs/features/lifecycle/destroySystem';
import type { GameWorld } from '@App/ecs/world';
import { createEventCleanupSystem } from '@Infrastructure/ecs/eventCleanup/createEventCleanupSystem';

/** `Event*` keys removed each tick (one tick/frame/cycle); `Request*` consumed then cleared. */
export const GAME_EVENT_KEYS: readonly string[] = [
  'RequestEquip', 'RequestUnequip', 'RequestLock', 'RequestResetLoadout',
  'EventFormTriggered', 'EventActivated', 'EventCombat', 'EventDamageApplied', 'EventRoundCompleted', 'EventSeriesCompleted',
];

const eventCleanupSystem = createEventCleanupSystem({ clearKeys: [...GAME_EVENT_KEYS] });

/**
 * Tick pipeline order (feature systems run first, then event consumers, then...):
 *   feature systems → event consumers → event cleanup → destroySystem (LAST).
 * Callers run feature/event-consumer systems before `eventCleanupSystem` + `destroySystem`.
 */
export function eventCleanup(world: GameWorld): void {
  eventCleanupSystem(world);
}

/** Full tick tail: event cleanup then `destroySystem` last. */
export function finishTick(world: GameWorld): void {
  eventCleanup(world);
  destroySystem(world); // last
}

/** `destroySystem` re-export; must run last. */
export { destroySystem };

export function scheduleCombat(world: GameWorld, catalog: Catalog): void {
  const clock = world.with('ComponentTick', 'ComponentTickLimit').without('TagDestroyed').first;
  if (!clock) throw new Error('Missing combat clock');
  if (clock.ComponentRoundOutcome) throw new Error('Round already finished');
  if (clock.ComponentTick >= clock.ComponentTickLimit) throw new Error('Round tick limit reached');
  clock.ComponentTick++;
  recalculateStatsSystem(world);
  maxHealthSystem(world);
  cooldownSystem(world);
  shieldSystem(world);
  bleedSystem(world);
  instantiateEffectsSystem(world, catalog);
}

export function stepCombat(world: GameWorld, catalog: Catalog, rng: Rng, rows?: BattleRow[]): void {
  scheduleCombat(world, catalog);
  calculateDamageSystem(world, rng);
  applyDamageSystem(world, rng);
  checkFormsSystem(world);
  activateFormsSystem(world, catalog);
  healingSystem(world);
  roundOutcomeSystem(world);
  if (rows) collectEventsSystem(world, catalog.game.tick_ms, rows);
  finishTick(world);
}
