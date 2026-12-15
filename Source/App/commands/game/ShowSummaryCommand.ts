import { GameRequestsKey, SceneServiceKey, TournamentSessionKey } from '@App/commands/contextKeys';
import { PlayClashCommand } from '@App/commands/game/PlayClashCommand';
import { selectPlayerMainMatches } from '@App/services/tournamentReport';
import { buildSummary } from '@App/view/ui/clash';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';

export class ShowSummaryCommand extends Command {
  protected async execute(): Promise<void> {
    const matches = selectPlayerMainMatches(this.context.get(TournamentSessionKey).completed);
    const ui = buildSummary(this.context.get(SceneServiceKey).currentScene!);
    this.addDisposer(ui.destroy);
    const skip = new AbortController();
    this.addDisposer(onButtonClick(ui.skip, () => skip.abort()));
    for (const [i, match] of matches.entries()) {
      if (skip.signal.aborted) break;
      ui.count.setText(`Match ${i + 1} / ${matches.length}`);
      const result = await this.runChild(new PlayClashCommand(match), { signal: skip.signal });
      if (!result.ok) break;
    }
    if (!this.signal.aborted) this.context.get(GameRequestsKey).request('Results');
  }
}
