import type { GameWorld } from '@App/ecs/world';
import { emitCombat } from '@App/ecs/features/round/events';
import { allocateEffectIdentity } from '@App/ecs/features/round/blueprints';
import type { Rng } from '@Infrastructure/random/rng';

function unit(world: GameWorld, id: string) {
  for (const entity of world.with('ComponentEntityId', 'ComponentHealth', 'ComponentMaxHealth',
    'ComponentCurrentStats').without('TagDestroyed')) {
    if (entity.ComponentEntityId.id === id) return entity;
  }
  throw new Error(`Invalid combat unit: ${id}`);
}

function ordered<T extends { ComponentSequence: number }>(query: Iterable<T>) {
  return [...query].sort((a, b) => a.ComponentSequence - b.ComponentSequence);
}

export function calculateDamageSystem(world: GameWorld, rng: Rng) {
  const hits = world.with('ComponentDamageEffect', 'ComponentSequence', 'ComponentSourceId')
    .without('TagDestroyed', 'ComponentConfirmedDamage');
  for (const hit of ordered(hits)) {
    const stats = unit(world, hit.ComponentSourceId).ComponentCurrentStats;
    const roll = rng.nextInt(stats.DamageMin, stats.DamageMax);
    const critical = rng.chance(stats.CritChance);
    const raw = (roll + stats.BonusDamage) * stats.DamageMultiplier * (critical ? stats.CritMultiplier : 1);
    if (!Number.isFinite(raw)) throw new Error('Non-finite damage');
    world.addComponent(hit, 'ComponentConfirmedDamage', { roll, critical, confirmed: Math.max(0, raw) });
  }
}

export function applyDamageSystem(world: GameWorld) {
  const hits = world.with('ComponentConfirmedDamage', 'ComponentSequence', 'ComponentSourceId',
    'ComponentTargetId', 'ComponentOriginSkillId').without('TagDestroyed');
  for (const hit of ordered(hits)) {
    const sourceId = hit.ComponentSourceId;
    const targetId = hit.ComponentTargetId;
    const target = unit(world, targetId);
    const damage = hit.ComponentConfirmedDamage;
    const before = target.ComponentHealth;
    target.ComponentHealth = Math.max(0, before - damage.confirmed);
    emitCombat(world, {
      kind: 'damage', messageKey: damage.critical ? 'critical' : 'damage', ...damage,
      sourceId, targetId, skillId: hit.ComponentOriginSkillId,
      amount: before - target.ComponentHealth, hpAfter: target.ComponentHealth,
    }, hit);
    const fraction = unit(world, sourceId).ComponentCurrentStats.LifestealPercent;
    if (fraction > 0) {
      const amount = damage.confirmed * fraction;
      if (!Number.isFinite(amount)) throw new Error('Non-finite lifesteal');
      world.add({
        ...allocateEffectIdentity(world),
        ComponentSourceId: sourceId, ComponentTargetId: sourceId,
        ComponentOriginSkillId: hit.ComponentOriginSkillId,
        ComponentHealEffect: { amount }, TagLifesteal: true,
      });
    }
    world.addComponent(hit, 'TagDestroyed', true);
  }
}

export function healingSystem(world: GameWorld) {
  const heals = world.with('ComponentHealEffect', 'ComponentSequence', 'ComponentSourceId',
    'ComponentTargetId', 'ComponentOriginSkillId').without('TagDestroyed');
  for (const heal of ordered(heals)) {
    const target = unit(world, heal.ComponentTargetId);
    const before = target.ComponentHealth;
    if (before > 0) {
      const requested = heal.ComponentHealEffect.amount;
      target.ComponentHealth = Math.min(target.ComponentMaxHealth, before + requested);
      emitCombat(world, {
        kind: 'heal', messageKey: heal.TagLifesteal ? 'lifesteal' : 'heal',
        sourceId: heal.ComponentSourceId, targetId: heal.ComponentTargetId,
        skillId: heal.ComponentOriginSkillId, requested,
        amount: target.ComponentHealth - before, hpAfter: target.ComponentHealth,
      }, heal);
    }
    world.addComponent(heal, 'TagDestroyed', true);
  }
}
