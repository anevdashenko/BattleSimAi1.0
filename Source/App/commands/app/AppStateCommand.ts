import { NavigationKey } from '@App/commands/contextKeys';
import { BaseCommand } from '@App/commands/scenes/BaseCommand';
import { GameCommand } from '@App/commands/scenes/GameCommand';
import type { SceneId } from '@App/services/navigation';
import { StateCommand } from '@Infrastructure/command';

/** Top-level navigation: one child command per scene, switched via NavigationService. */
export class AppStateCommand extends StateCommand<SceneId> {
  constructor() {
    super({
      initial: 'Base',
      requests: NavigationKey,
      states: {
        Base: () => new BaseCommand(),
        Game: () => new GameCommand(),
      },
    });
  }
}
