import { emitCombat } from '@App/ecs/features/round/events';
import type { Catalog } from '@App/config/content/catalog';
import { createCombatBlueprints } from '@App/ecs/features/round/blueprints';
import type { GameWorld } from '@App/ecs/world';

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function instantiateEffectsSystem(world: GameWorld, catalog: Catalog): void {
  const ready = world.with('EventActivated', 'ComponentParentId', 'ComponentSkillId',
    'ComponentEntityId', 'ComponentEffects').without('TagDestroyed');
  if (!ready.size) return;

  const units = [...world.with('ComponentParticipantId', 'ComponentEntityId').without('TagDestroyed')];
  const casts = [...ready].flatMap(skill => {
    const owner = units.find(unit => unit.ComponentEntityId.id === skill.ComponentParentId);
    return owner ? [{ skill, owner }] : [];
  });
  casts.sort((a, b) => compareIds(a.owner.ComponentParticipantId, b.owner.ComponentParticipantId)
    || compareIds(a.skill.ComponentSkillId, b.skill.ComponentSkillId));

  const { spawnEffect } = createCombatBlueprints(catalog);
  for (const { skill, owner } of casts) {
    emitCombat(world, {
      kind: 'cast', messageKey: 'cast', sourceId: owner.ComponentEntityId.id, skillId: skill.ComponentEntityId.id,
    }, skill);
    const ids = [...skill.ComponentEffects.ids, ...(owner.ComponentEffects?.ids ?? [])];
    for (const id of ids) {
      const target = catalog.effects[id].target === 'self' ? owner : units.find(unit => unit !== owner);
      if (target) {
        spawnEffect(world, id, owner.ComponentEntityId.id, target.ComponentEntityId.id, skill.ComponentEntityId.id);
      }
    }
    world.removeComponent(skill, 'EventActivated');
  }
}
