import type { TagDestroyed } from '@Infrastructure/ecs/lifecycle/components';
import { World } from 'miniplex';

/** Stable string id for cross-entity refs. */
export type ComponentEntityId = {
  id: string;
};

/**
 * Minimal reusable entity base. Feature components are added by the host game. Data only.
 * The base ships with lifecycle only; add feature components in `ecs/features/<feature>/`.
 */
export type Entity = {
  TagDestroyed?: TagDestroyed;
  ComponentEntityId?: ComponentEntityId;
};

export type GameWorld = World<Entity>;

export function createWorld(): GameWorld {
  return new World<Entity>();
}
