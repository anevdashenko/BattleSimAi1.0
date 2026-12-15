import type { GameWorld } from '@App/ecs/world';

/**
 * Creates the shield from `ShieldMax` once stats are fresh, regenerates it while the unit
 * is not broken, and advances the recharge timer started by a breaking hit.
 */
export function shieldSystem(world: GameWorld): void {
  const units = [...world.with('ComponentEntityId', 'ComponentCurrentStats').without('TagDestroyed')];
  for (const unit of units) {
    const stats = unit.ComponentCurrentStats;
    const max = stats.ShieldMax;
    if (!unit.ComponentShield) {
      if (max <= 0) continue;
      world.addComponent(unit, 'ComponentShield', { current: max });
      continue;
    }
    if (max <= 0) {
      world.removeComponent(unit, 'ComponentShield');
      world.removeComponent(unit, 'ComponentShieldRecharge');
      continue;
    }
    const recharge = unit.ComponentShieldRecharge;
    if (recharge) {
      if (++recharge.elapsedTicks >= recharge.ticks) world.removeComponent(unit, 'ComponentShieldRecharge');
      continue;
    }
    unit.ComponentShield.current = Math.min(max, unit.ComponentShield.current + stats.ShieldRegenPerTick);
  }
}
