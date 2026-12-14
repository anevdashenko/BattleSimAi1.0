import { GameRequestsKey } from '@App/commands/contextKeys';
import { EditLoadoutCommand } from '@App/commands/game/EditLoadoutCommand';
import { ConfirmLoadoutCommand } from '@App/commands/game/ConfirmLoadoutCommand';
import { StateCommand } from '@Infrastructure/command';

export type GameState = 'Setup' | 'Locked';

export class GameStateCommand extends StateCommand<GameState> {
  constructor() {
    super({
      initial: 'Setup',
      requests: GameRequestsKey,
      states: {
        Setup: () => new EditLoadoutCommand(),
        Locked: () => new ConfirmLoadoutCommand(),
      },
    });
  }
}
