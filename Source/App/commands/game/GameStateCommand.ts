import { GameRequestsKey } from '@App/commands/contextKeys';
import { EditLoadoutCommand } from '@App/commands/game/EditLoadoutCommand';
import { RunTournamentCommand } from '@App/commands/game/RunTournamentCommand';
import { ShowSummaryCommand } from '@App/commands/game/ShowSummaryCommand';
import { ShowResultsCommand } from '@App/commands/game/ShowResultsCommand';
import { StateCommand } from '@Infrastructure/command';

export type GameState = 'Setup' | 'Simulating' | 'Summary' | 'Results';

export class GameStateCommand extends StateCommand<GameState> {
  constructor() {
    super({
      initial: 'Setup',
      requests: GameRequestsKey,
      states: {
        Setup: () => new EditLoadoutCommand(),
        Simulating: () => new RunTournamentCommand(),
        Summary: () => new ShowSummaryCommand(),
        Results: () => new ShowResultsCommand(),
      },
    });
  }
}
