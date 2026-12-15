import type { TournamentReport } from '@App/services/TournamentService';
import type { Immutable } from '@App/config/content/schema';

export function freezeReport<T>(value: T): Immutable<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeReport(child);
    Object.freeze(value);
  }
  return value as Immutable<T>;
}

export function selectHistory(report: TournamentReport) {
  return report.matches;
}

export function selectPlayerMainMatches({ matches, playerId }: TournamentReport) {
  return matches.filter(m => m.phase === 'main' && m.participantIds.includes(playerId)).map(m => {
    const playerLeft = m.participantIds[0] === playerId;
    return {
      matchId: m.matchId,
      opponentId: m.participantIds[playerLeft ? 1 : 0],
      playerScore: playerLeft ? m.score.left : m.score.right,
      opponentScore: playerLeft ? m.score.right : m.score.left,
      result: m.outcome.kind === 'doubleLoss' ? 'doubleLoss' :
        m.outcome.winnerId === playerId ? 'victory' : 'defeat',
    } as const;
  });
}

export function selectStandings({ standings, resolution, playerId }: TournamentReport) {
  const reasons = new Map<string, string>();
  for (const decision of resolution) {
    if (decision.kind === 'lot') {
      for (const id of decision.permutation) reasons.set(id, 'Draw of lots');
    } else {
      for (const { id } of decision.scores) reasons.set(id, 'Playoff ' + decision.pass);
    }
  }
  return standings.map(({ rank, id, points }) => ({
    rank, id, points, player: id === playerId, reason: reasons.get(id) ?? '',
  }));
}
