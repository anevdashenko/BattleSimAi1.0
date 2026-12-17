import { SceneServiceKey, TournamentSessionKey } from '@App/commands/contextKeys';
import { durationMs, ReplayCursor, type ReplayRound } from '@App/services/ReplayCursor';
import { buildReplay } from '@App/view/ui/replay';
import { onButtonClick, setButtonSelected } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';
import { oneDecimal } from '@Infrastructure/format';

type Rows = ReturnType<ReplayCursor['advance']>;

export class PlayReplayCommand extends Command {
  constructor(private readonly round: ReplayRound, private readonly roundNumber: number) {
    super();
  }

  protected async execute(): Promise<void> {
    const cursor = new ReplayCursor(this.round);
    const fighters = [...this.round.initialUnits];
    if (fighters[1].participantId === this.context.get(TournamentSessionKey).completed.playerId) fighters.reverse();
    const ui = buildReplay(this.context.get(SceneServiceKey).currentScene!, this.roundNumber, fighters);
    this.addDisposer(ui.destroy);
    let skipped = false;
    this.addDisposer(onButtonClick(ui.skip, () => { skipped = true; }));
    let speed = 2;
    const select = (value: number) => {
      speed = value;
      for (const { button, rate } of ui.speeds) setButtonSelected(button, rate === speed);
    };
    select(speed);
    for (const { button, rate } of ui.speeds) {
      this.addDisposer(onButtonClick(button, () => select(rate)));
    }

    const duration = durationMs(this.round) / 1000;
    const clock = () => oneDecimal(cursor.elapsed / 1000) + 's  /  ' + oneDecimal(duration) + 's';
    let previous = performance.now();
    let finishAt = Infinity;
    const show = (rows: Rows, now: number) => {
      for (const row of rows) {
        const message = cursor.message(row);
        if (row.kind === 'end') {
          ui.status.setText(message);
          finishAt = now + 1100;
        } else if (row.kind === 'damage' || row.kind === 'heal' || row.kind === 'dot' || row.kind === 'shield') {
          const critical = row.kind === 'damage' && row.critical;
          const shielded = row.kind === 'shield';
          const color = row.kind === 'heal' ? '#80f9d4' : critical ? '#ffdc7f' : shielded ? '#7fd0ff' : '#ff9386';
          const prefix = row.kind === 'heal' ? '+' : critical ? 'CRIT -' : '-';
          ui.change(row.targetId, row.hpAfter, prefix + oneDecimal(row.amount), color);
          ui.log(message, color);
        } else {
          ui.log(message, '#c6dcff');
        }
      }
    };

    while (!skipped && previous < finishAt) {
      await this.nextFrame();
      const now = performance.now();
      const rows = cursor.advance((now - previous) * speed);
      previous = now;
      ui.clock.setText(clock());
      show(rows, now);
    }
    if (skipped) {
      // Jump straight to the terminal row so the final state and log are complete.
      show(cursor.advance(durationMs(this.round)), performance.now());
      ui.clock.setText(clock());
    }

    // Playback never closes itself: the player scrolls the finished log and closes it.
    ui.finish();
    await this.waitFor<void>(resolve => onButtonClick(ui.close, () => resolve()));
  }
}
