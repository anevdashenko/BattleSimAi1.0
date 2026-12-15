import { BrowseHistoryCommand } from '@App/commands/game/BrowseHistoryCommand';
import {
  GameRequestsKey, LevelSelectionKey, LoadoutSessionKey, NavigationKey, ProgressKey, SceneServiceKey, TournamentSessionKey,
} from '@App/commands/contextKeys';
import { selectStandings } from '@App/services/tournamentReport';
import { buildResults } from '@App/view/ui/results';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

export class ShowResultsCommand extends Command {
  protected async execute(): Promise<void> {
    const session = this.context.get(TournamentSessionKey);
    const rows = selectStandings(session.completed);
    const rank = rows.find(row => row.player)!.rank;
    const playtest = this.context.get(LevelSelectionKey).mode === 'playtest';
    const ui = buildResults(
      this.context.get(SceneServiceKey).currentScene!,
      playtest ? 'Playtest results' : rank === 1 ? 'Level complete' : 'Tournament results',
      `Level ${session.completed.levelId}   /   Rank ${rank} of ${rows.length}`,
      rows, playtest ? 'Playtest progress is not saved' : this.context.get(ProgressKey).storageIssue ? 'Progress saved for this session only' : '',
    );
    this.addDisposer(ui.destroy);
    for (;;) {
      const action = await this.waitFor<'retry' | 'menu' | 'history'>(resolve => {
        const off = (['retry', 'menu', 'history'] as const).map(key =>
          onButtonClick(ui[key], () => resolve(key)));
        return () => off.forEach(remove => remove());
      });
      if (action === 'history') {
        ui.setEnabled(false);
        const result = await this.runChild(new BrowseHistoryCommand());
        if (!result.ok) return;
        ui.setEnabled(true);
        continue;
      }
      if (action === 'retry') {
        session.clear();
        this.context.get(LoadoutSessionKey).reset();
        this.context.get(GameRequestsKey).request('Setup');
      } else {
        this.context.get(NavigationKey).request('Base');
      }
      return;
    }
  }
}
