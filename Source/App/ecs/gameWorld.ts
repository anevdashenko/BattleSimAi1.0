import { createWorld, type GameWorld } from '@App/ecs/world';

/** Shared ECS world for the app lifetime. */
export const gameWorld: GameWorld = createWorld();
