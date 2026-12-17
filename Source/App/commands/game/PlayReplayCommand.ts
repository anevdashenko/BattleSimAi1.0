import { SceneServiceKey, TournamentSessionKey } from '@App/commands/contextKeys';
import { durationMs, ReplayCursor, type ReplayRound } from '@App/services/ReplayCursor';
import { buildReplay } from '@App/view/ui/replay';
import { onButtonClick, setButtonSelected } from '@App/view/ui/textButton';
import { Command } from '@Infrastructure/command';
import { oneDecimal } from '@Infrastructure/format';

type Rows = ReturnType<ReplayCursor['advance']>;

function logColor(row: Rows[number]) {
  switch (row.kind) {
    case 'heal': return '#80f9d4';
    case 'shield': return '#7fd0ff';
    case 'damage': return row.critical ? '#ffdc7f' : '#ff9386';
    case 'dot': return '#ff9386';
    default: return '#c6dcff';
  }
}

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
        } else if (row.kind === 'capacity') {
          ui.capacity(row.targetId, row.hpAfter, row.maxHp);
          ui.log(message, logColor(row));
        } else if (row.kind === 'damage' || row.kind === 'heal' || row.kind === 'dot' || row.kind === 'shield') {
          const critical = row.kind === 'damage' && row.critical;
          const color = logColor(row);
          const prefix = row.kind === 'heal' ? '+' : critical ? 'CRIT -' : '-';
          ui.change(row.targetId, row.hpAfter, prefix + oneDecimal(row.amount), color);
          ui.log(message, color);
        } else {
          ui.log(message, logColor(row));
        }
      }
    };

    while (!skipped && previous < finishAt) {
      await this.nextFrame();
      if (skipped) break;
      const now = performance.now();
      const rows = cursor.advance((now - previous) * speed);
      previous = now;
      ui.clock.setText(clock());
      show(rows, now);
    }
    const seek = (progress: number) => {
      const rows = cursor.seek(progress * durationMs(this.round), ui.logSize);
      ui.clock.setText(clock());
      ui.status.setText(cursor.outcome ? cursor.message(this.round.rows.at(-1)!) : '');
      ui.review(cursor.hp, cursor.maxHp, rows.map(row => ({ text: cursor.message(row), color: logColor(row) })));
    };
    this.addDisposer(ui.finish(seek));
    seek(1);
    await this.waitFor<void>(resolve => onButtonClick(ui.close, () => resolve()));
  }
}
