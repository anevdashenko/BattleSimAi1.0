import {
  ContentKey, GameRequestsKey, LevelSelectionKey, LoadoutSessionKey, NavigationKey, SceneServiceKey,
} from '@App/commands/contextKeys';
import { buildLoadout } from '@App/view/ui/loadout';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

type Intent = { type: 'equip' | 'unequip'; id: string } | { type: 'close' } | { type: 'start' };

export class EditLoadoutCommand extends Command {
  protected async execute(): Promise<void> {
    const scene = this.context.get(SceneServiceKey).currentScene!;
    const draft = this.context.get(LoadoutSessionKey);
    const { level } = this.context.get(ContentKey).get(this.context.get(LevelSelectionKey).levelId);
    const ui = buildLoadout(scene, level.id, level.participants, level.best_of);
    this.addDisposer(() => ui.destroy());
    for (;;) {
      const data = draft.projection;
      ui.render(data);
      const intent = await this.waitFor<Intent>(resolve => {
        const off = [onButtonClick(ui.close, () => resolve({ type: 'close' }))];
        if (data.valid) off.push(onButtonClick(ui.action, () => resolve({ type: 'start' })));
        for (const [column, type] of [[ui.available, 'equip'], [ui.equipped, 'unequip']] as const) {
          for (const [id, button] of column.buttons) {
            off.push(onButtonClick(button, () => {
              if (column.isTap()) resolve({ type, id });
            }));
          }
        }
        return () => off.forEach(unsubscribe => unsubscribe());
      });
      if (intent.type === 'close') {
        this.context.get(NavigationKey).request('Base');
        return;
      }
      if (intent.type === 'start') {
        if (!draft.lock()) continue;
        this.context.get(GameRequestsKey).request('Simulating');
        return;
      }
      if (intent.type === 'equip') draft.equip(intent.id);
      else draft.unequip(intent.id);
    }
  }
}
