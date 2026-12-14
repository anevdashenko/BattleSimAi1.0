import type { World } from 'miniplex';
import type { TagDestroyed } from '@Infrastructure/ecs/lifecycle/components';

type CleanupEntity = {
  TagDestroyed?: TagDestroyed;
  [key: string]: unknown;
};

export type EventCleanupOptions = {
  /** Event component keys removed each tick. */
  clearKeys: readonly string[];
  /**
   * If true, entities left with no components after clearing get TagDestroyed.
   * Default true for keys that are typically the only component on the entity.
   */
  destroyEmptyShells?: boolean;
  /** Keys that should always destroy the entity after clear (e.g. one-shot clicks). */
  destroyEntityAfterClear?: readonly string[];
};

/**
 * Factory for one-cycle Event* cleanup. Sticky events are simply omitted from clearKeys.
 */
export function createEventCleanupSystem(options: EventCleanupOptions) {
  const destroyEmptyShells = options.destroyEmptyShells !== false;
  const destroyAfter = new Set(options.destroyEntityAfterClear ?? []);

  return function eventCleanupSystem(world: World<CleanupEntity>): void {
    for (const key of options.clearKeys) {
      for (const entity of [...world.with(key as never)]) {
        world.removeComponent(entity, key as never);
        if (destroyAfter.has(key)) {
          world.addComponent(entity, 'TagDestroyed', true);
          continue;
        }
        if (destroyEmptyShells && isEmptyEventShell(entity)) {
          world.addComponent(entity, 'TagDestroyed', true);
        }
      }
    }
  };
}

function isEmptyEventShell(entity: object): boolean {
  const keys = Object.keys(entity).filter((k) => k !== 'id' && !k.startsWith('_'));
  return keys.length === 0;
}
