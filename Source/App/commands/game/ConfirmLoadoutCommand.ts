import { GameRequestsKey, LoadoutSessionKey, NavigationKey, SceneServiceKey } from '@App/commands/contextKeys';
import { buildLoadout } from '@App/view/ui/loadout';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

/** Confirmation only until the simulation and results commands are available. */
export class ConfirmLoadoutCommand extends Command {
  protected async execute(): Promise<void> {
    const draft = this.context.get(LoadoutSessionKey);
    const { level } = draft.lockedInput();
    const scene = this.context.get(SceneServiceKey).currentScene!;
    const ui = buildLoadout(scene, level.id, level.participants, level.best_of);
    this.addDisposer(() => ui.destroy());
    ui.render(draft.projection);
    const edit = await this.waitFor<boolean>(resolve => {
      const back = onButtonClick(ui.close, () => resolve(false));
      const reset = onButtonClick(ui.action, () => resolve(true));
      return () => { back(); reset(); };
    });
    if (edit) {
      draft.reset();
      this.context.get(GameRequestsKey).request('Setup');
    } else {
      this.context.get(NavigationKey).request('Base');
    }
  }
}
