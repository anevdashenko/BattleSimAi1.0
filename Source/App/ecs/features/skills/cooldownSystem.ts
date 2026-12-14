import type { Entity, GameWorld } from '@App/ecs/world';

export function cooldownSystem(world: GameWorld): void {
  const ready: Entity[] = [];
  for (const skill of world.with('ComponentCooldown').without('TagDestroyed', 'EventActivated')) {
    const timer = skill.ComponentCooldown;
    if (++timer.elapsedTicks < timer.ticks) continue;
    timer.elapsedTicks = 0;
    ready.push(skill);
  }
  for (const skill of ready) world.addComponent(skill, 'EventActivated', true);
}
