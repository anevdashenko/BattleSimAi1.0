import type { Catalog } from '@App/config/content/catalog';
import { describeSkill } from '@App/config/content/describeSkill';
import type { buildLoadout } from '@App/view/ui/loadout';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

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
