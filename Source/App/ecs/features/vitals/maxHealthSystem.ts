import { emitCombat } from '@App/ecs/features/round/events';
import type { GameWorld } from '@App/ecs/world';

/**
 * Every tick the cap is recomputed from unit stats: (MaxHealth + BonusHealth) × (1 + HealthPercent).
 * Growth adds the delta to current HP (a unit tops up to the new cap), shrink clamps it down.
 */
export function maxHealthSystem(world: GameWorld): void {
  const units = world.with('ComponentHealth', 'ComponentMaxHealth', 'ComponentCurrentStats')
    .without('TagDestroyed');
  for (const unit of units) {
    const stats = unit.ComponentCurrentStats;
    const next = Math.max(1, Math.floor(
      ((stats.MaxHealth ?? 100) + (stats.BonusHealth ?? 0)) * (1 + (stats.HealthPercent ?? 0)),
    ));
    const previous = unit.ComponentMaxHealth;
    if (next === previous) continue;
    unit.ComponentMaxHealth = next;
    unit.ComponentHealth = next > previous
      ? unit.ComponentHealth + (next - previous)
      : Math.min(unit.ComponentHealth, next);
    if (unit.ComponentEntityId && world.with('ComponentNextEventSequence').first) {
      emitCombat(world, { kind: 'capacity', messageKey: 'maxHp', targetId: unit.ComponentEntityId.id,
        hpAfter: unit.ComponentHealth, maxHp: next });
    }
  }
}
