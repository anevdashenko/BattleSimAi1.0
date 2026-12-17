import type { Catalog } from '@App/config/content/catalog';

/** Human-readable effect lines for a skill; used by the inspect card and the editor tooltip. */
export function describeSkill(id: string, catalog: Catalog): string {
  const parts: string[] = [];
  const seconds = (ticks: number) => ticks * catalog.game.tick_ms / 1000;
  const components = catalog.skills[id].components;
  const cooldown = components.find(c => c.key === 'ComponentCooldown');
  const interval = cooldown ? ' every ' + seconds(cooldown.params.ticks) + 's' : '';
  const trigger = components.find(c => c.key === 'ComponentOnTrigger');
  const bonuses = trigger?.params.ids.flatMap(key => catalog.effects[key].components.flatMap(({ params }) =>
    'modifiers' in params ? [{ key: 'ComponentStatModifier' as const, params }] : [])) ?? [];
  for (const component of [...components, ...bonuses]) {
    if (component.key === 'ComponentElapsedTime') parts.push('After ' + seconds(component.params.ticks) + 's.');
    if (component.key === 'ComponentHealthBelow') parts.push('At ' + Math.round(component.params.ratio * 100) + '% HP or less.');
    if (component.key === 'ComponentDamageTakenThreshold') parts.push('After losing ' + component.params.amount + ' HP in total.');
    if (component.key === 'ComponentEffects') {
      for (const effect of component.params.ids) {
        for (const { params } of catalog.effects[effect].components) {
          const action = 'amount' in params ? 'Restore ' + params.amount + ' HP' : 'Attack the opponent';
          parts.push(action + interval + '.');
        }
      }
    }
    if (component.key === 'TagBleedAttack') {
      parts.push('Attacks inflict bleeding for ' + seconds(catalog.game.unit.base_stats.BleedDurationTicks) + 's.');
    }
    if (component.key === 'ComponentStatModifier') {
      const values = component.params.modifiers;
      const op = component.params.operation;
      const signed = (v: number) => (v > 0 ? '+' : '') + v;
      const factor = (v: number) => (op === 'Multiplicative' ? '×' + v : signed(v));
      const percent = (v: number) => (op === 'Multiplicative' ? '×' + v : signed(v * 100) + '%');
      if (values.DamageMin !== undefined || values.DamageMax !== undefined) {
        parts.push(op === 'Multiplicative'
          ? 'Attack range ×' + values.DamageMin + '.'
          : 'Attack range ' + signed(values.DamageMin ?? 0) + ' to ' + signed(values.DamageMax ?? 0) + '.');
      }
      if (values.BonusDamage) parts.push('Attack damage ' + signed(values.BonusDamage) + '.');
      if (values.DamageMultiplier) parts.push('All damage ' + factor(values.DamageMultiplier) + '.');
      if (values.CritChance) parts.push('Crit chance ' + percent(values.CritChance) + '.');
      if (values.CritMultiplier) parts.push('Crit multiplier ' + factor(values.CritMultiplier) + '.');
      if (values.LifestealPercent) parts.push('Heal for ' + values.LifestealPercent * 100 + '% of damage dealt.');
      if (values.BleedPercent) parts.push('Bleed damage ' + percent(values.BleedPercent) + '.');
      if (values.BleedDurationTicks) parts.push('Bleeding duration ' + signed(seconds(values.BleedDurationTicks)) + 's.');
      if (values.BleedIntervalTicks) {
        parts.push('Bleed interval ' + (op === 'Multiplicative' ? '×' + values.BleedIntervalTicks : signed(values.BleedIntervalTicks) + ' ticks') + '.');
      }
      if (values.MaxHealth) parts.push(signed(values.MaxHealth) + ' base maximum HP.');
      if (values.BonusHealth) parts.push(signed(values.BonusHealth) + ' current and maximum HP.');
      if (values.HealthPercent) parts.push(signed(values.HealthPercent * 100) + '% maximum HP.');
      if (values.ShieldMax) parts.push('Absorb up to ' + values.ShieldMax + ' damage.');
      if (values.ShieldRegenPerTick) parts.push('Shield regen ' + signed(values.ShieldRegenPerTick) + ' per tick.');
      if (values.ShieldRechargeTicks) parts.push('Recharge after ' + seconds(values.ShieldRechargeTicks) + 's without damage.');
      if (values.CooldownMultiplier) {
        parts.push(op === 'Multiplicative'
          ? 'Skills ready ' + Math.round((1 - values.CooldownMultiplier) * 100) + '% faster.'
          : 'Cooldown ' + factor(values.CooldownMultiplier) + '.');
      }
      if (!parts.length) parts.push(...Object.entries(values).map(([name, value]) => name + ' ' + value));
    }
  }
  if (trigger) parts.push('Once per round. Lasts until round end.');
  return parts.join(' ');
}
