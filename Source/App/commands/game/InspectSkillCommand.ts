import type { Catalog } from '@App/config/content/catalog';
import type { buildLoadout } from '@App/view/ui/loadout';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

function describeSkill(id: string, catalog: Catalog) {
  const parts: string[] = [];
  const seconds = (ticks: number) => ticks * catalog.game.tick_ms / 1000;
  const components = catalog.skills[id].components;
  const cooldown = components.find(c => c.key === 'ComponentCooldown');
  const interval = cooldown ? ' every ' + seconds(cooldown.params.ticks) + 's' : '';
  for (const component of components) {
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
      const stats = component.params.modifiers;
      if (stats.LifestealPercent) parts.push('Heal for ' + stats.LifestealPercent * 100 + '% of damage dealt.');
      if (stats.ShieldMax) parts.push('Absorb up to ' + stats.ShieldMax + ' damage.');
      if (stats.ShieldRechargeTicks) parts.push('Recharge after ' + seconds(stats.ShieldRechargeTicks) + 's without damage.');
      if (!parts.length) parts.push(...Object.entries(stats).map(([name, value]) => name + ' ' + value));
    }
  }
  return parts.join(' ');
}

export class InspectSkillCommand extends Command<boolean> {
  constructor(private ui: ReturnType<typeof buildLoadout>, private catalog: Catalog, private id: string,
    private reason: string, private choice?: string) { super(); }

  protected async execute() {
    const card = this.ui.card(this.id, describeSkill(this.id, this.catalog), this.reason, this.choice);
    this.addDisposer(card.destroy);
    return this.waitFor<boolean>(resolve => {
      const cancel = onButtonClick(card.cancel, () => resolve(false));
      const confirm = onButtonClick(card.confirm, () => resolve(true));
      return () => { cancel(); confirm(); };
    });
  }
}
