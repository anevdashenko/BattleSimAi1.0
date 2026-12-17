import type { Catalog } from '@App/config/content/catalog';
import type { Entity, GameWorld } from '@App/ecs/world';
import { createBlueprintApi } from '@Infrastructure/ecs/blueprints/createBlueprintApi';

const knownComponentKeys = new Set<keyof Entity>([
  'ComponentEntityId', 'ComponentParentId', 'ComponentSkillId', 'ComponentSelectionIndex',
  'ComponentCooldown', 'ComponentEffects',
  'ComponentSequence', 'ComponentSourceId', 'ComponentTargetId', 'ComponentOriginSkillId',
  'ComponentDamageEffect', 'ComponentHealEffect', 'ComponentStatModifier',
  'ComponentHealthBelow', 'ComponentElapsedTime', 'ComponentDamageTakenThreshold', 'ComponentOnTrigger',
  'TagBleedAttack',
]);

export function allocateEffectIdentity(world: GameWorld) {
  const clock = world.with('ComponentNextSequence').without('TagDestroyed').first;
  if (!clock) throw new Error('Missing round sequence');
  const sequence = clock.ComponentNextSequence++;
  return { ComponentEntityId: { id: `effect:${sequence}` }, ComponentSequence: sequence };
}

export function createCombatBlueprints(catalog: Catalog) {
  const api = createBlueprintApi<Entity>({
    knownComponentKeys,
    getBlueprint(key) {
      const [kind, id, extra] = key.split(':');
      if (extra !== undefined) return undefined;
      if (kind === 'effect' && Object.hasOwn(catalog.effects, id)) {
        const components = catalog.effects[id].components.map(c => ({ [c.key]: { ...c.params } }));
        return { components };
      }
      if (kind !== 'skill' || !Object.hasOwn(catalog.skills, id)) return undefined;
      const components: Entity[] = [];
      for (const c of catalog.skills[id].components) {
        switch (c.key) {
          case 'ComponentHealthBelow':
            components.push({ ComponentHealthBelow: c.params.ratio });
            break;
          case 'ComponentElapsedTime':
            components.push({ ComponentElapsedTime: c.params.ticks });
            break;
          case 'ComponentDamageTakenThreshold':
            components.push({ ComponentDamageTakenThreshold: c.params.amount });
            break;
          case 'ComponentOnTrigger':
            components.push({ ComponentOnTrigger: [...c.params.ids] });
            break;
          case 'ComponentCooldown':
            components.push({ ComponentCooldown: { elapsedTicks: 0, ticks: c.params.ticks } });
            break;
          case 'ComponentEffects':
            components.push({ ComponentEffects: { ids: [...c.params.ids] } });
            break;
          case 'ComponentStatModifier':
            // Passive modifiers are separate entities, never attached to the casting skill.
            break;
          case 'TagBleedAttack':
            components.push({ TagBleedAttack: true });
            break;
        }
      }
      return { components };
    },
  });

  function spawnSkill(world: GameWorld, ownerId: string, skillId: string, index: number) {
    const id = `${ownerId}:skill:${skillId}`;
    const skill = api.spawnFromBlueprint(world, `skill:${skillId}`, {
      ComponentEntityId: { id },
      ComponentParentId: ownerId,
      ComponentSkillId: skillId,
      ComponentSelectionIndex: index,
    });
    for (const c of catalog.skills[skillId].components) {
      if (c.key !== 'ComponentStatModifier') continue;
      world.add({
        ComponentEntityId: { id: `${ownerId}:modifier:${skillId}` },
        ComponentTargetId: ownerId,
        ComponentOriginSkillId: id,
        ComponentStatModifier: {
          operation: c.params.operation,
          modifiers: { ...c.params.modifiers },
        },
      });
    }
    return skill;
  }

  function spawnEffect(
    world: GameWorld, effectId: string, sourceId: string, targetId: string, originSkillId: string,
  ) {
    return api.spawnFromBlueprint(world, `effect:${effectId}`, {
      ...allocateEffectIdentity(world),
      ComponentSourceId: sourceId,
      ComponentTargetId: targetId,
      ComponentOriginSkillId: originSkillId,
    });
  }

  return { spawnSkill, spawnEffect };
}
