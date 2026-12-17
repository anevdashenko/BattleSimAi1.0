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

export function applyDamageSystem(world: GameWorld, rng: Rng) {
  const hits = world.with('ComponentConfirmedDamage', 'ComponentSequence', 'ComponentSourceId',
    'ComponentTargetId', 'ComponentOriginSkillId').without('TagDestroyed');
  for (const hit of ordered(hits)) {
    const sourceId = hit.ComponentSourceId;
    const targetId = hit.ComponentTargetId;
    const target = unit(world, targetId);
    const source = unit(world, sourceId);
    const damage = hit.ComponentConfirmedDamage;
    const periodic = hit.TagDamageOverTime === true;
    const before = target.ComponentHealth;
    let absorbed = 0;
    let requested = damage.confirmed;
    const shield = target.ComponentShield;
    if (shield && !target.ComponentShieldRecharge && shield.current > 0) {
      absorbed = Math.min(shield.current, damage.confirmed);
      shield.current -= absorbed;
      requested = damage.confirmed - absorbed;
      if (shield.current <= 0) {
        shield.current = 0;
        world.addComponent(target, 'ComponentShieldRecharge', {
          elapsedTicks: 0, ticks: target.ComponentCurrentStats.ShieldRechargeTicks,
        });
      }
    }
    target.ComponentHealth = Math.max(0, before - requested);
    const skillId = hit.ComponentOriginSkillId;
    if (target.ComponentDamageTaken !== undefined) target.ComponentDamageTaken += before - target.ComponentHealth;
    if (absorbed > 0) {
      emitCombat(world, {
        kind: 'shield', messageKey: 'shield', sourceId, targetId, skillId,
        amount: absorbed, hpAfter: target.ComponentHealth,
      });
    }
    // A fully absorbed hit only reports the shield row; unchanged HP keeps the log clean.
    if (before - target.ComponentHealth > 0 || absorbed === 0) {
      emitCombat(world, periodic ? {
        kind: 'dot', messageKey: 'bleed', ...damage,
        sourceId, targetId, skillId, amount: before - target.ComponentHealth, hpAfter: target.ComponentHealth,
      } : {
        kind: 'damage', messageKey: damage.critical ? 'critical' : 'damage', ...damage,
        sourceId, targetId, skillId, amount: before - target.ComponentHealth, hpAfter: target.ComponentHealth,
      }, hit);
    }
    // Only real attacks bleed: periodic damage must not re-trigger its own source.
    const stats = source.ComponentCurrentStats;
    if (!periodic && source.TagBleedAttack && rng.chance(stats.BleedChance)) {
      world.add({
        ...allocateEffectIdentity(world),
        ComponentSourceId: sourceId, ComponentTargetId: targetId, ComponentOriginSkillId: skillId,
        ComponentDamageOverTime: {
          amount: damage.confirmed * stats.BleedPercent,
          intervalTicks: Math.max(1, Math.round(stats.BleedIntervalTicks)),
          remainingTicks: Math.max(0, Math.round(stats.BleedDurationTicks)),
          nextTickTicks: Math.max(1, Math.round(stats.BleedIntervalTicks)),
        },
      });
    }
    if (!periodic) {
      const fraction = stats.LifestealPercent;
      if (fraction > 0) {
        const amount = damage.confirmed * fraction;
        if (!Number.isFinite(amount)) throw new Error('Non-finite lifesteal');
        world.add({
          ...allocateEffectIdentity(world),
          ComponentSourceId: sourceId, ComponentTargetId: sourceId,
          ComponentOriginSkillId: skillId,
          ComponentHealEffect: { amount }, TagLifesteal: true,
        });
      }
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
