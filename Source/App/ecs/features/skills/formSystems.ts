import type { Catalog } from '@App/config/content/catalog';
import { createCombatBlueprints } from '@App/ecs/features/round/blueprints';
import { emitCombat } from '@App/ecs/features/round/events';
import type { GameWorld } from '@App/ecs/world';

export function checkFormsSystem(world: GameWorld) {
  const waiting = world.with('ComponentOnTrigger', 'ComponentParentId').without('TagTriggered', 'TagDestroyed');
  if (!waiting.size) return;
  const tick = world.with('ComponentTick').first!.ComponentTick;
  const units = [...world.with('ComponentEntityId', 'ComponentHealth', 'ComponentMaxHealth').without('TagDestroyed')];
  for (const skill of [...waiting]) {
    const owner = units.find(u => u.ComponentEntityId.id === skill.ComponentParentId);
    if (!owner || owner.ComponentHealth <= 0) continue;
    const ready = (skill.ComponentElapsedTime !== undefined && tick >= skill.ComponentElapsedTime)
      || (skill.ComponentHealthBelow !== undefined && owner.ComponentHealth / owner.ComponentMaxHealth <= skill.ComponentHealthBelow)
      || (skill.ComponentDamageTakenThreshold !== undefined && (owner.ComponentDamageTaken ?? 0) >= skill.ComponentDamageTakenThreshold);
    if (!ready) continue;
    world.addComponent(skill, 'TagTriggered', true);
    world.addComponent(skill, 'EventFormTriggered', true);
  }
}

export function activateFormsSystem(world: GameWorld, catalog: Catalog) {
  const ready = world.with('EventFormTriggered', 'ComponentOnTrigger', 'ComponentParentId',
    'ComponentSelectionIndex', 'ComponentEntityId', 'ComponentSkillId').without('TagDestroyed');
  if (!ready.size) return;
  const { spawnEffect } = createCombatBlueprints(catalog);
  const ordered = [...ready].sort((a, b) => a.ComponentParentId === b.ComponentParentId
    ? a.ComponentSelectionIndex - b.ComponentSelectionIndex : a.ComponentParentId < b.ComponentParentId ? -1 : 1);
  for (const skill of ordered) {
    const owner = skill.ComponentParentId;
    emitCombat(world, { kind: 'form', messageKey: 'triggered', sourceId: owner, skillId: skill.ComponentSkillId });
    for (const id of skill.ComponentOnTrigger) {
      const modifier = spawnEffect(world, id, owner, owner, skill.ComponentEntityId.id);
      // The form already announced the whole group in the log.
      world.addComponent(modifier, 'TagModifierApplied', true);
    }
  }
}
