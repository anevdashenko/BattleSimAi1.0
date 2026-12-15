import { InspectSkillCommand } from '@App/commands/game/InspectSkillCommand';
import {
  ContentKey, GameRequestsKey, LevelSelectionKey, LoadoutSessionKey, NavigationKey, SceneServiceKey,
} from '@App/commands/contextKeys';
import { buildLoadout } from '@App/view/ui/loadout';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

type Intent = { type: 'node'; id: string } | { type: 'close' } | { type: 'start' };

export class EditLoadoutCommand extends Command {
  protected async execute(): Promise<void> {
    const scene = this.context.get(SceneServiceKey).currentScene!;
    const draft = this.context.get(LoadoutSessionKey);
    const { level, catalog } = this.context.get(LevelSelectionKey).content(this.context.get(ContentKey));
    const ui = buildLoadout(scene, 'Level ' + level.id,
      level.participants + ' participants   /   Best of ' + level.best_of, level.edges);
    this.addDisposer(() => ui.destroy());
    for (;;) {
      const data = draft.projection;
      ui.render(data.nodes, data.remaining + ' / ' + level.points + ' points left',
        'Tap a skill to inspect   /   Drag to explore\nGreen = learned     Gold = available');
      const intent = await this.waitFor<Intent>(resolve => {
        const off = [onButtonClick(ui.close, () => resolve({ type: 'close' }))];
        if (data.valid) off.push(onButtonClick(ui.action, () => resolve({ type: 'start' })));
        off.push(ui.onNode(id => resolve({ type: 'node', id })));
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
      const node = data.nodes.find(n => n.id === intent.id)!;
      const choice = node.reason ? undefined : node.learned ? 'Refund +1' : 'Learn -1';
      const result = await this.runChild(new InspectSkillCommand(ui, catalog, node.id,
        node.reason || (node.learned ? 'Learned' : 'Costs one point'), choice));
      if (result.ok && result.value && choice) {
        if (node.learned) draft.unequip(node.id);
        else draft.equip(node.id);
      }
    }
  }
}
