import type { TournamentReport } from '@App/services/TournamentService';
import { oneDecimal } from '@Infrastructure/format';

export type HistoryMatch = TournamentReport['matches'][number];
export type ReplayRound = HistoryMatch['rounds'][number];
type Row = ReplayRound['rows'][number];

export const reasons = { ko: 'KO', doubleKO: 'Double KO', timeout: 'Timeout' };

export function resultText(winner?: string) {
  return winner ? winner + ' wins' : 'Both lost';
}

export function durationMs(round: ReplayRound) {
  return round.rows.at(-1)!.timeMs;
}

/** Rows are already ordered by tick and sequence in the frozen report. */
export class ReplayCursor {
  private index = 0;
  elapsed = 0;
  readonly hp: Record<string, number>;
  private readonly names: Record<string, string>;

  constructor(private readonly round: ReplayRound) {
    this.hp = Object.fromEntries(round.initialUnits.map(u => [u.id, u.hp]));
    this.names = Object.fromEntries(round.initialUnits.map(u => [u.id, u.participantId]));
  }

  get outcome() {
    return this.index === this.round.rows.length ? this.round.outcome : undefined;
  }

  advance(deltaMs: number) {
    const start = this.index;
    this.elapsed = Math.min(durationMs(this.round), this.elapsed + deltaMs);
    const rows = this.round.rows;
    while (this.index < rows.length && rows[this.index].timeMs <= this.elapsed) {
      const row = rows[this.index++];
      if ('hpAfter' in row) this.hp[row.targetId] = row.hpAfter;
    }
    return rows.slice(start, this.index);
  }

  message(row: Row): string {
    switch (row.kind) {
      case 'cast': return this.names[row.sourceId] + ' casts ' + row.skillId.split(':').at(-1);
      case 'modifier': {
        const name = (row.skillId ?? row.modifierId).split(':').at(-1);
        return [this.names[row.targetId], name, row.messageKey].join(' ');
      }
      case 'damage': return this.names[row.targetId] + ' takes ' + oneDecimal(row.amount) + (row.messageKey === 'critical' ? ' critical damage' : ' damage');
      case 'dot': return this.names[row.targetId] + ' bleeds ' + oneDecimal(row.amount);
      case 'shield': return this.names[row.targetId] + ' absorbs ' + oneDecimal(row.amount) + ' with the energy shield';
      case 'heal': return this.names[row.targetId] + ' +' + oneDecimal(row.amount) + ' ' + row.messageKey;
      case 'end': return reasons[row.messageKey] + '  /  ' + resultText(row.winnerId);
    }
  }
}
