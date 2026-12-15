import { SelectLevelCommand } from '@App/commands/levels/SelectLevelCommand';
import { EditorKey, SceneServiceKey } from '@App/commands/contextKeys';
import { Command } from '@Infrastructure/command';

export class BaseCommand extends Command {
  protected async execute(): Promise<void> {
    await this.wait(this.context.get(SceneServiceKey).show('Base'));
    if (import.meta.env.DEV && this.context.has(EditorKey)) {
      const { OpenEditorCommand } = await this.wait(import('@App/commands/editor/OpenEditorCommand'));
      await this.runChild(new OpenEditorCommand(!!this.context.get(EditorKey).preview));
      return;
    }
    await this.runChild(new SelectLevelCommand());
  }
}
