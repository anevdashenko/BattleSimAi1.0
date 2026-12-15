import { EditorKey, EditorRequestsKey, SceneServiceKey } from '@App/commands/contextKeys';
import { InspectSkillCommand } from '@App/commands/game/InspectSkillCommand';
import { builds, distances } from '@App/config/content/levels';
import { buildLoadout } from '@App/view/ui/loadout';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

export class ReviewTreeCommand extends Command {
  protected async execute() {
    const editor = this.context.get(EditorKey);
    const { draft, catalog } = editor.check().input!;
    const paths = distances(draft);
    const options = builds(draft, catalog);
    const ui = buildLoadout(this.context.get(SceneServiceKey).currentScene!, 'Skill tree',
      'Seed ' + editor.treeSeed + '   /   ' + draft.points + ' points', draft.edges, true);
    this.addDisposer(ui.destroy);
    const counts = [...new Set(options.map(ids => ids.length - 1))].map(points =>
      points + ' pt: ' + options.filter(ids => ids.length === points + 1).length);
    ui.render(draft.nodes.map(n => ({ ...n, reason: '', learned: n.id === draft.root,
      badge: String(paths.get(n.id)) })), counts.join('    '),
      'Numbers show minimum points to reach a skill\n' + options.length + ' builds   /   ' +
      Math.max(0, draft.participants - 1 - options.length) + ' repeats');
    for (;;) {
      const action = await this.waitFor<{ id: string } | 'Editing' | 'Generating'>(resolve => {
        const off = [onButtonClick(ui.close, () => resolve('Editing')),
          onButtonClick(ui.action, () => resolve('Generating')), ui.onNode(id => resolve({ id }))];
        return () => off.forEach(remove => remove());
      });
      if (typeof action === 'string') {
        this.context.get(EditorRequestsKey).request(action);
        return;
      }
      await this.runChild(new InspectSkillCommand(ui, catalog, action.id, paths.get(action.id) + ' points from center'));
    }
  }
}
