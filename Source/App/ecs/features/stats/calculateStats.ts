import type { ComponentBaseStats, ComponentStatModifier } from '@App/ecs/features/stats/components';

/** Inputs are ordered by stable ID by both the loadout validator and the tick system. */
export function calculateStats(base: ComponentBaseStats, modifiers: readonly ComponentStatModifier[]) {
  const values: Record<string, number> = {
    BonusDamage: 0, DamageMultiplier: 1, LifestealPercent: 0,
    BleedChance: 1, BleedPercent: 0.3, BleedDurationTicks: 30, BleedIntervalTicks: 5,
    ShieldMax: 0, ShieldRegenPerTick: 0, ShieldRechargeTicks: 0,
    ...base,
  };
  for (const operation of ['Additive', 'Multiplicative']) {
    for (const modifier of modifiers) {
      if (modifier.operation !== operation) continue;
      for (const [stat, amount] of Object.entries(modifier.modifiers)) {
        if (!Object.hasOwn(values, stat)) throw new Error(`Unknown stat: ${stat}`);
        values[stat] = operation === 'Additive' ? values[stat] + amount : values[stat] * amount;
      }
    }
  }
  if ('DamageMin' in values) values.DamageMin = Math.ceil(values.DamageMin);
  if ('DamageMax' in values) values.DamageMax = Math.floor(values.DamageMax);
  return values;
}
