import { SceneServiceKey } from '@App/commands/contextKeys';
import { Command } from '@Infrastructure/command';

/** Empty placeholder for the `Game` scene: shows the scene, then idles until aborted. */
export class GameCommand extends Command {
  protected async execute(): Promise<void> {
    await this.wait(this.context.get(SceneServiceKey).show('Game'));
    // Empty stub: keep the state alive until the state machine aborts this child.
    await this.waitFor<never>(() => () => {});
  }
}
