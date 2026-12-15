import { SceneServiceKey } from '@App/commands/contextKeys';
import { buildClash } from '@App/view/ui/clash';
import { Command } from '@Infrastructure/command';
import type { selectPlayerMainMatches } from '@App/services/tournamentReport';

type Clash = ReturnType<typeof selectPlayerMainMatches>[number];

export class PlayClashCommand extends Command {
  constructor(private readonly match: Clash) {
    super();
  }

  protected async execute(): Promise<void> {
    const { result, playerScore, opponentScore, opponentId } = this.match;
    const [label, color] = {
      victory: ['Victory', '#80f9d4'],
      defeat: ['Defeat', '#ff9988'],
      doubleLoss: ['Double loss', '#ffda72'],
    }[result];
    const scene = this.context.get(SceneServiceKey).currentScene!;
    const clash = buildClash(scene, opponentId, label, `${playerScore} - ${opponentScore}`, color);
    this.addDisposer(clash.destroy);
    await this.waitFor<void>(resolve => clash.animate(resolve));
  }
}
