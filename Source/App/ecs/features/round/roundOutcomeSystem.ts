import type { GameWorld } from '@App/ecs/world';
import type { ComponentRoundOutcome } from '@App/ecs/features/round/components';
import { emitCombat } from '@App/ecs/features/round/events';

export function roundOutcomeSystem(world: GameWorld) {
  const clock = world.with('ComponentTick', 'ComponentTickLimit').first!;
  if (clock.ComponentRoundOutcome) return;
  const [a, b] = [...world.with('ComponentParticipantId', 'ComponentHealth').without('TagDestroyed')];
  const ko = a.ComponentHealth === 0 || b.ComponentHealth === 0;
  if (!ko && clock.ComponentTick < clock.ComponentTickLimit) return;

  const winner = a.ComponentHealth > b.ComponentHealth ? a : b;
  const outcome: ComponentRoundOutcome = a.ComponentHealth === b.ComponentHealth
    ? { kind: 'doubleLoss', reason: ko ? 'doubleKO' : 'timeout' }
    : { kind: 'winner', winnerId: winner.ComponentParticipantId, reason: ko ? 'ko' : 'timeout' };
  world.addComponent(clock, 'ComponentRoundOutcome', outcome);
  emitCombat(world, {
    kind: 'end', messageKey: outcome.reason,
    ...(outcome.kind === 'winner' ? { winnerId: outcome.winnerId } : {}),
  }, clock);
}
