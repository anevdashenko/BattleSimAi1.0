import { SaveLevelCommand } from '@App/commands/editor/SaveLevelCommand';
import { EditorKey, EditorRequestsKey, LevelSelectionKey, NavigationKey, SceneServiceKey } from '@App/commands/contextKeys';
import { buildPreview } from '@App/view/ui/editor';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

export class PreviewLevelCommand extends Command {
  protected async execute(): Promise<void> {
    const editor = this.context.get(EditorKey);
    const { level, selected, seed } = editor.preview!;
    const prices = new Map(level.pool.map(item => [item.skill_id, item.cost]));
    const rows = selected.map(({ skillIds, origins }, index) => {
      const cost = skillIds.reduce((sum, id) => sum + prices.get(id)!, 0);
      const rates = origins.map(o => `Island ${o.islandId + 1}  ${Math.round(o.winRate * 100)}%`);
      return {
        title: (index === 0 ? 'Boss' : 'AI ' + (index + 1)) + '   /   ' + skillIds.join(' + '),
        details: [cost + ' coins', ...rates].join('   /   '),
      };
    });
    const ui = buildPreview(this.context.get(SceneServiceKey).currentScene!, rows);
    this.addDisposer(ui.destroy);
    ui.subtitle.setText(`Level ${level.id}   /   Seed ${seed}`);
    type Action = 'edit' | 'play' | 'save' | 'both';
    const choose = (keys: Action[]) => this.waitFor<Action>(resolve => {
      const off = keys.map(key => onButtonClick(ui[key], () => resolve(key)));
      return () => off.forEach(remove => remove());
    });
    for (;;) {
      ui.actions(false, false);
      const action = await choose(['edit', 'play', 'save', 'both']);
      if (action === 'edit') {
        this.context.get(EditorRequestsKey).request('Editing');
        return;
      }
      if (action !== 'play') {
        const save = (overwrite: boolean) => {
          ui.actions(true, false);
          ui.status.setText('Saving...');
          return this.runChild(new SaveLevelCommand(overwrite));
        };
        let result = await save(false);
        if (!result.ok) return;
        if (result.value.type === 'conflict') {
          ui.status.setText('Replace level ' + level.id + ' in the project?');
          ui.actions(false, true);
          if (await choose(['edit', 'play']) === 'edit') {
            ui.status.setText('Save cancelled');
            continue;
          }
          result = await save(true);
          if (!result.ok) return;
        }
        const value = result.value;
        if (value.type !== 'saved') {
          ui.status.setText(value.type === 'error' ? value.message.slice(0, 85) : 'Retry save');
          continue;
        }
        ui.status.setText('Saved ' + value.filename);
        if (action === 'save') continue;
      }
      this.context.get(LevelSelectionKey).playtest(level, editor.catalog);
      this.context.get(NavigationKey).request('Game');
      return;
    }
  }
}
