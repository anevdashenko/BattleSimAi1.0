import type { Entity, GameWorld } from '@App/ecs/world';

export function cooldownSystem(world: GameWorld): void {
  const statsByOwner = new Map<string, Record<string, number>>();
  for (const unit of world.with('ComponentEntityId', 'ComponentCurrentStats').without('TagDestroyed')) {
    statsByOwner.set(unit.ComponentEntityId.id, unit.ComponentCurrentStats);
  }
  const ready: Entity[] = [];
  for (const skill of world.with('ComponentCooldown', 'ComponentParentId')
    .without('TagDestroyed', 'EventActivated')) {
    const timer = skill.ComponentCooldown;
    const multiplier = statsByOwner.get(skill.ComponentParentId)?.CooldownMultiplier ?? 1;
    // ceil keeps a faster multiplier from firing before the scaled duration really elapsed.
    const limit = Math.max(1, Math.ceil(timer.ticks * multiplier));
    if (++timer.elapsedTicks < limit) continue;
    timer.elapsedTicks = 0;
    ready.push(skill);
  }
  for (const skill of ready) world.addComponent(skill, 'EventActivated', true);
}
