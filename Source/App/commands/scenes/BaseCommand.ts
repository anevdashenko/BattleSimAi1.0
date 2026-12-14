import { SelectLevelCommand } from '@App/commands/levels/SelectLevelCommand';
import { SceneServiceKey } from '@App/commands/contextKeys';
import { Command } from '@Infrastructure/command';

export class BaseCommand extends Command {
  protected async execute(): Promise<void> {
    await this.wait(this.context.get(SceneServiceKey).show('Base'));
    await this.runChild(new SelectLevelCommand());
  }
}
