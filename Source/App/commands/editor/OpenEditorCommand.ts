import { ReviewTreeCommand } from '@App/commands/editor/ReviewTreeCommand';
import { ContentKey, EditorKey, EditorRequestsKey, IslandPoolKey, SceneServiceKey, type EditorState } from '@App/commands/contextKeys';
import { EditLevelCommand } from '@App/commands/editor/EditLevelCommand';
import { GenerateLevelCommand } from '@App/commands/editor/GenerateLevelCommand';
import { PreviewLevelCommand } from '@App/commands/editor/PreviewLevelCommand';
import { loadCatalog } from '@App/config/content/browser';
import { IslandPoolService } from '@App/services/IslandPoolService';
import { editorPanel } from '@App/view/ui/editor';
import { onButtonClick } from '@App/view/ui/textButton';
import { StateCommand, StateRequests } from '@Infrastructure/command';

export class OpenEditorCommand extends StateCommand<EditorState> {
  constructor(preview: boolean) {
    super({
      initial: preview ? 'Preview' : 'Editing', requests: EditorRequestsKey,
      states: {
        Tree: () => new ReviewTreeCommand(),
        Editing: () => new EditLevelCommand(),
        Generating: () => new GenerateLevelCommand(),
        Preview: () => new PreviewLevelCommand(),
      },
    });
  }

  protected override async execute(): Promise<void> {
    const editor = this.context.get(EditorKey);
    while (!editor.catalog) {
      const [catalog, index] = await this.wait(Promise.all([
        loadCatalog(this.signal), this.context.get(ContentKey).loadIndex(this.signal),
      ]));
      if (catalog.ok && index.ok) {
        editor.initialize(catalog.value, index.value.reduce((max, id) => Math.max(max, id), 0) + 1);
        break;
      }
      const ui = editorPanel(this.context.get(SceneServiceKey).currentScene!, 'Level editor');
      try {
        ui.subtitle.setText('Could not load catalog or index');
        const retry = ui.button(360, 610, 'Retry', 340);
        await this.waitFor<void>(resolve => onButtonClick(retry, resolve));
      } finally { ui.destroy(); }
    }
    const pool = new IslandPoolService();
    this.context.put(IslandPoolKey, pool);
    this.addDisposer(() => { pool.clear(); this.context.remove(IslandPoolKey); });
    this.context.put(EditorRequestsKey, new StateRequests<EditorState>());
    this.addDisposer(() => this.context.remove(EditorRequestsKey));
    await super.execute();
  }
}
