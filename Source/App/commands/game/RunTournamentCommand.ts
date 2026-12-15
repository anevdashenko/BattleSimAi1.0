import {
  GameRequestsKey, LevelSelectionKey, LoadoutSessionKey, ProgressKey, SceneServiceKey, TournamentSessionKey,
} from '@App/commands/contextKeys';
import { buildSimulation } from '@App/view/ui/tournamentPanel';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command, CommandAbortedError } from '@Infrastructure/command';

export class RunTournamentCommand extends Command {
  protected async execute(): Promise<void> {
    const session = this.context.get(TournamentSessionKey);
    const draft = this.context.get(LoadoutSessionKey);
    const requests = this.context.get(GameRequestsKey);
    const input = draft.lockedInput();
    const ui = buildSimulation(this.context.get(SceneServiceKey).currentScene!, input.level.id);
    this.addDisposer(() => ui.destroy());
    await this.nextFrame();
    try {
      await this.wait(session.run({ ...input, attemptSeed: session.nextSeed() }, {
        signal: this.signal,
        onProgress: p => ui.status.setText(p.phase === 'main'
          ? `Matches  ${p.completed} / ${p.total}`
          : `Playoff ${p.pass}   /   ${p.completed} matches played`),
      }));
    } catch (error) {
      if (error instanceof CommandAbortedError || this.signal.aborted) throw error;
      console.error('Tournament failed', error);
      ui.failed();
      const retry = await this.waitFor<boolean>(resolve => {
        const offRetry = onButtonClick(ui.retry, () => resolve(true));
        const offEdit = onButtonClick(ui.edit, () => resolve(false));
        return () => { offRetry(); offEdit(); };
      });
      if (!retry) draft.reset();
      requests.request(retry ? 'Simulating' : 'Setup');
      return;
    }
    const report = session.completed;
    const player = report.standings.find(row => row.id === report.playerId)!;
    this.context.get(LevelSelectionKey).recordResult(this.context.get(ProgressKey), report.levelId, player.rank);
    requests.request('Summary');
  }
}
