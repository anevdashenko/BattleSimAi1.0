import { destroySystem } from '@App/ecs/features/lifecycle/destroySystem';
import type { GameWorld } from '@App/ecs/world';
import { createEventCleanupSystem } from '@Infrastructure/ecs/eventCleanup/createEventCleanupSystem';

/** `Event*` keys removed each tick (one tick/frame/cycle); `Request*` consumed then cleared. */
export const GAME_EVENT_KEYS: readonly string[] = [];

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
