import { emitCombat } from '@App/ecs/features/round/events';
import type { GameWorld } from '@App/ecs/world';
import { calculateStats, clampStats } from '@App/ecs/features/stats/calculateStats';
import type { ComponentStatModifier } from '@App/ecs/features/stats/components';

export function recalculateStatsSystem(world: GameWorld): void {
  const units = world.with('ComponentEntityId', 'ComponentBaseStats', 'ComponentCurrentStats')
    .without('TagDestroyed');
  const targets = new Map<string, ComponentStatModifier[]>();
  for (const entity of units) {
    targets.set(entity.ComponentEntityId.id, []);
  }

  const modifiers = [...world.with('ComponentEntityId', 'ComponentTargetId', 'ComponentStatModifier')
    .without('TagDestroyed')];
  modifiers.sort((a, b) => a.ComponentEntityId.id < b.ComponentEntityId.id ? -1 :
    a.ComponentEntityId.id > b.ComponentEntityId.id ? 1 : 0);

  for (const entity of modifiers) {
    const list = targets.get(entity.ComponentTargetId);
    if (!list) continue;
    const remaining = entity.ComponentRemainingTicks;
    const notify = (messageKey: 'applied' | 'expired') => emitCombat(world, {
      kind: 'modifier', messageKey, targetId: entity.ComponentTargetId,
      modifierId: entity.ComponentEntityId.id, skillId: entity.ComponentOriginSkillId,
    });
    if (remaining === undefined || remaining > 0) {
      list.push(entity.ComponentStatModifier);
      if (!entity.TagModifierApplied) {
        world.addComponent(entity, 'TagModifierApplied', true);
        notify('applied');
      }
    }
    if (remaining !== undefined) {
      entity.ComponentRemainingTicks = Math.max(0, remaining - 1);
      if (!entity.ComponentRemainingTicks) {
        notify('expired');
        world.addComponent(entity, 'TagDestroyed', true);
      }
    }
  }

  for (const entity of units) {
    const modifiers = targets.get(entity.ComponentEntityId.id)!;
    entity.ComponentCurrentStats = clampStats(calculateStats(entity.ComponentBaseStats, modifiers));
  }
}
