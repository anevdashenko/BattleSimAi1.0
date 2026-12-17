import { PauseKey, SceneServiceKey, TournamentSessionKey } from '@App/commands/contextKeys';
import { PlayReplayCommand } from '@App/commands/game/PlayReplayCommand';
import { durationMs, reasons, resultText, type HistoryMatch } from '@App/services/ReplayCursor';
import { selectHistory } from '@App/services/tournamentReport';
import { buildHistory, type HistoryItem } from '@App/view/ui/history';
import { onButtonClick } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';
import { oneDecimal } from '@Infrastructure/format';

function describe(match: HistoryMatch, playerId: string, selected?: string): HistoryItem[] {
  const { matchId: id, participantIds: [a, b], score, outcome } = match;
  const phase = match.phase === 'main' ? 'Main' : 'Playoff ' + match.pass;
  const player = a === playerId || b === playerId;
  const items: HistoryItem[] = [{
    id, player,
    title: `${a}   ${score.left} - ${score.right}   ${b}`,
    detail: [phase, resultText(outcome.kind === 'winner' ? outcome.winnerId : undefined),
      id === selected ? 'Collapse' : 'Rounds +'].join('   /   '),
  }];
  if (id === selected) match.rounds.forEach((round, index) => {
    const winner = round.outcome.kind === 'winner' ? round.outcome.winnerId : undefined;
    items.push({
      id, player, round: index, title: `Play round ${index + 1}   /   ${resultText(winner)}`,
      detail: reasons[round.reason] + '   /   ' + oneDecimal(durationMs(round) / 1000) + 's',
    });
  });
  return items;
}

export class BrowseHistoryCommand extends Command {
  protected async execute(): Promise<void> {
    this.addDisposer(this.context.get(PauseKey).acquire('history'));
    const report = this.context.get(TournamentSessionKey).completed;
    const matches = selectHistory(report).filter(m => m.participantIds.includes(report.playerId));
    const ui = buildHistory(this.context.get(SceneServiceKey).currentScene!);
    this.addDisposer(ui.destroy);
    let selected: string | undefined;
    const render = () => ui.render(matches.flatMap(m => describe(m, report.playerId, selected)), selected);
    let entries = render();
    for (;;) {
      const choice = await this.waitFor<HistoryItem | undefined>(resolve => {
        const off = entries.map(({ item, button }) => onButtonClick(button, () => {
          if (ui.isTap()) resolve(item);
        }));
        off.push(onButtonClick(ui.close, () => resolve(undefined)));
        return () => off.forEach(remove => remove());
      });
      if (!choice) return;
      if (choice.round === undefined) {
        selected = selected === choice.id ? undefined : choice.id;
        entries = render();
        continue;
      }
      const match = matches.find(m => m.matchId === choice.id)!;
      ui.setEnabled(false);
      const result = await this.runChild(new PlayReplayCommand(match.rounds[choice.round], choice.round + 1));
      if (!result.ok) return;
      ui.setEnabled(true);
    }
  }
}
