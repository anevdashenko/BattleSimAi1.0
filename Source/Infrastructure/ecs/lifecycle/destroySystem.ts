import type { World } from 'miniplex';
import type { TagDestroyed } from '@Infrastructure/ecs/lifecycle/components';

type DestroyableEntity = {
  TagDestroyed?: TagDestroyed;
};

/** Last in pipeline: remove entities marked TagDestroyed. */
export function destroySystem(world: World<DestroyableEntity>): void {
  const doomed = world.with('TagDestroyed');
  for (const entity of [...doomed]) {
    world.remove(entity);
  }
}
