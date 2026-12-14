import type { World } from 'miniplex';
import type { TagDestroyed } from '@Infrastructure/ecs/lifecycle/components';

type EntityWithId = {
  TagDestroyed?: TagDestroyed;
  ComponentEntityId?: { id: string };
};

/** Find a living entity by ComponentEntityId.id. */
export function findEntityById<T extends EntityWithId>(
  world: World<T>,
  entityId: string,
): T | null {
  for (const entity of world.with('ComponentEntityId')) {
    if (entity.TagDestroyed) {
      continue;
    }
    if (entity.ComponentEntityId!.id === entityId) {
      return entity;
    }
  }
  return null;
}
