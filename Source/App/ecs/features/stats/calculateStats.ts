import type { ComponentBaseStats, ComponentStatModifier } from '@App/ecs/features/stats/components';

/** Inputs are ordered by stable ID by both the loadout validator and the tick system. */
export function calculateStats(base: ComponentBaseStats, modifiers: readonly ComponentStatModifier[]) {
  const values: Record<string, number> = {
    BonusDamage: 0, DamageMultiplier: 1, LifestealPercent: 0,
    MaxHealth: 100, BonusHealth: 0, HealthPercent: 0,
    BleedChance: 1, BleedPercent: 0.3, BleedDurationTicks: 30, BleedIntervalTicks: 5,
    ShieldMax: 0, ShieldRegenPerTick: 0, ShieldRechargeTicks: 0,
    CooldownMultiplier: 1,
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

const chanceStats = ['CritChance', 'BleedChance'] as const;
const nonnegativeStats = [
  'DamageMin', 'DamageMax', 'DamageMultiplier', 'LifestealPercent', 'BleedPercent',
  'BleedDurationTicks', 'ShieldMax', 'ShieldRegenPerTick', 'ShieldRechargeTicks',
] as const;

/**
 * Tick-side insurance for stats pushed out of range by stacked or temporary modifiers.
 * The loadout validator intentionally runs without clamps so impossible builds stay rejected.
 */
export function clampStats(values: Record<string, number>): Record<string, number> {
  for (const stat of chanceStats) {
    if (stat in values) values[stat] = Math.min(1, Math.max(0, values[stat]));
  }
  for (const stat of nonnegativeStats) {
    if (stat in values) values[stat] = Math.max(0, values[stat]);
  }
  if ('BleedIntervalTicks' in values) values.BleedIntervalTicks = Math.max(1, values.BleedIntervalTicks);
  if ('CritMultiplier' in values) values.CritMultiplier = Math.max(1, values.CritMultiplier);
  if ('MaxHealth' in values) values.MaxHealth = Math.max(1, values.MaxHealth);
  if ('CooldownMultiplier' in values) values.CooldownMultiplier = Math.max(0.1, values.CooldownMultiplier);
  if ('DamageMin' in values && 'DamageMax' in values) {
    values.DamageMin = Math.min(values.DamageMin, values.DamageMax);
  }
  return values;
}
