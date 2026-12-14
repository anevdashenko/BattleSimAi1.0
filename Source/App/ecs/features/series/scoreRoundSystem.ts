import type { GameWorld } from '@App/ecs/world';

export function scoreRoundSystem(world: GameWorld): void {
  const pending = world.with('EventRoundCompleted', 'ComponentPairIds', 'ComponentBestOf',
    'ComponentRoundsPlayed', 'ComponentSeriesScore').without('TagDestroyed', 'ComponentSeriesOutcome');

  for (const series of [...pending]) {
    const { index, outcome } = series.EventRoundCompleted;
    if (index !== series.ComponentRoundsPlayed) throw new Error('Unexpected series round index');
    const [left, right] = series.ComponentPairIds;
    const score = series.ComponentSeriesScore;
    if (outcome.kind === 'winner') {
      if (outcome.winnerId === left) score.left++;
      else if (outcome.winnerId === right) score.right++;
      else throw new Error('Round winner is outside the series');
    }
    series.ComponentRoundsPlayed++;
    world.removeComponent(series, 'EventRoundCompleted');

    const threshold = Math.floor(series.ComponentBestOf / 2) + 1;
    if (series.ComponentRoundsPlayed < series.ComponentBestOf && Math.max(score.left, score.right) < threshold) {
      continue;
    }
    world.addComponent(series, 'ComponentSeriesOutcome', score.left === score.right
      ? { kind: 'doubleLoss' }
      : { kind: 'winner', winnerId: score.left > score.right ? left : right });
  }
}
