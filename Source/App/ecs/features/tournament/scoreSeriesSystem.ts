import type { GameWorld } from '@App/ecs/world';
import { findEntityById } from '@Infrastructure/ecs/entityId/findEntityById';

export function scoreSeriesSystem(world: GameWorld): void {
  const pending = world.with('EventSeriesCompleted', 'ComponentSeriesCount').without('TagDestroyed');
  for (const tournament of [...pending]) {
    const { sequence, phase, participantIds, outcome } = tournament.EventSeriesCompleted;
    if (sequence !== tournament.ComponentSeriesCount) throw new Error('Unexpected series sequence');
    if ((phase === 'playoff') !== !!tournament.TagMainComplete) throw new Error('Unexpected tournament phase');
    if (outcome.kind === 'winner') {
      const winner = findEntityById(world, outcome.winnerId);
      const points = phase === 'main' ? 'ComponentPoints' : 'ComponentPlayoffPoints';
      if (!participantIds.includes(outcome.winnerId) || winner?.[points] === undefined) {
        throw new Error('Invalid series winner');
      }
      winner[points]++;
    }
    tournament.ComponentSeriesCount++;
    world.removeComponent(tournament, 'EventSeriesCompleted');
  }
}
