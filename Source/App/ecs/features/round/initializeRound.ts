import type { Catalog } from '@App/config/content/catalog';
import { createWorld, type GameWorld } from '@App/ecs/world';
import { createCombatBlueprints } from '@App/ecs/features/round/blueprints';
import type { PreparedUnit } from '@App/ecs/features/round/prepareUnit';

function spawnUnit(world: GameWorld, id: string, unit: PreparedUnit, catalog: Catalog) {
  const defaults = catalog.game.unit;
  const entity = world.add({
    ComponentEntityId: { id },
    ComponentParticipantId: unit.participantId,
    ComponentDamageTaken: 0,
    ComponentHealth: defaults.max_hp,
    ComponentMaxHealth: defaults.max_hp,
    ComponentBaseStats: { ...defaults.base_stats },
    ComponentCurrentStats: { ...defaults.base_stats },
    ComponentEffects: { ids: [...defaults.effects] },
  });
  const carriesBleed = unit.skillIds.some(skillId =>
    catalog.skills[skillId].components.some(c => c.key === 'TagBleedAttack'));
  if (carriesBleed) world.addComponent(entity, 'TagBleedAttack', true);
  return {
    id,
    participantId: unit.participantId,
    skillIds: [...unit.skillIds],
    hp: defaults.max_hp,
    maxHp: defaults.max_hp,
    baseStats: { ...defaults.base_stats },
    effects: [...defaults.effects],
  };
}

export function initializeRound(
  left: PreparedUnit, right: PreparedUnit, catalog: Catalog, seed: number,
) {
  if (left.participantId === right.participantId) throw new Error('Duplicate participant ID');
  if (seed !== (seed >>> 0)) throw new Error('Expected unsigned 32-bit round seed');

  const world = createWorld();
  const clock = world.add({
    ComponentEntityId: { id: 'clock' },
    ComponentTick: 0,
    ComponentTickLimit: catalog.game.max_ticks,
    ComponentSeed: seed,
    ComponentNextSequence: 0,
    ComponentNextEventSequence: 0,
  });
  const initialUnits = [
    spawnUnit(world, 'left', left, catalog),
    spawnUnit(world, 'right', right, catalog),
  ] as const;
  const blueprints = createCombatBlueprints(catalog);
  for (const owner of initialUnits) {
    owner.skillIds.forEach((skillId, index) => {
      blueprints.spawnSkill(world, owner.id, skillId, index);
    });
  }
  return { world, clock, initialUnits };
}
