import {
  ContentKey, GameRequestsKey, LevelSelectionKey, LoadoutSessionKey, SceneServiceKey, TournamentSessionKey,
} from '@App/commands/contextKeys';
import { GameStateCommand, type GameState } from '@App/commands/game/GameStateCommand';
import { LoadoutSessionService } from '@App/services/LoadoutSessionService';
import { TournamentSessionService } from '@App/services/TournamentSessionService';
import { Command, StateRequests } from '@Infrastructure/command';

export class GameCommand extends Command {
  protected async execute(): Promise<void> {
    await this.wait(this.context.get(SceneServiceKey).show('Game'));
    const session = new TournamentSessionService();
    this.context.put(TournamentSessionKey, session);
    this.addDisposer(() => this.context.remove(TournamentSessionKey));
    this.addDisposer(() => session.clear());

    const id = this.context.get(LevelSelectionKey).levelId;
    const { level, catalog } = this.context.get(ContentKey).get(id);
    const draft = new LoadoutSessionService(level, catalog);
    this.context.put(LoadoutSessionKey, draft);
    this.addDisposer(() => this.context.remove(LoadoutSessionKey));
    this.addDisposer(() => draft.dispose());
    this.context.put(GameRequestsKey, new StateRequests<GameState>());
    this.addDisposer(() => this.context.remove(GameRequestsKey));
    await this.runChild(new GameStateCommand());
  }
}
