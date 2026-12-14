import { describe, expect, it } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { prepareUnit } from '@App/ecs/features/round/prepareUnit';
import { initializeRound } from '@App/ecs/features/round/initializeRound';
import { instantiateEffectsSystem } from '@App/ecs/features/effects/instantiateEffectsSystem';
import { finishTick, scheduleCombat } from '@App/ecs/tick';
import type { GameWorld } from '@App/ecs/world';
import { findEntityById } from '@Infrastructure/ecs/entityId/findEntityById';

const active = (id: string) => ({
  components: [
    { component_id: 'Cooldown', params: { ms: 250 } },
    { component_id: 'Effects', params: { ids: [id] } },
  ],
});
const input = {
  game: {
    max_ticks: 6, tick_ms: 100,
    unit: { max_hp: 100, base_stats: { DamageMin: 1, DamageMax: 10 }, effects: ['hit'] },
  },
  effects: {
    hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] },
    heal: { target: 'self', components: [{ component_id: 'HealEffect', params: { amount: 5 } }] },
  },
  skills: { mend: active('heal'), strike: active('hit') },
};
const parsed = readCatalog(input);
if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
const catalog = parsed.value;

function setup(ids = ['mend']) {
  const left = prepareUnit('z', ids, catalog);
  const right = prepareUnit('a', ['strike'], catalog);
  const { world, clock } = initializeRound(left, right, catalog, 42);
  return { world, clock, step: () => scheduleCombat(world, catalog) };
}

function pending(world: GameWorld) {
  return [...world.with('ComponentSequence')].sort((a, b) => a.ComponentSequence - b.ComponentSequence);
}

describe('combat scheduling', () => {
  it('resets stale keys, applies additions before factors and expires after the last contribution', () => {
    const { world, step } = setup();
    const left = findEntityById(world, 'left')!;
    left.ComponentCurrentStats!.obsolete = 99;
    world.add({
      ComponentEntityId: { id: 'a' }, ComponentTargetId: 'left',
      ComponentStatModifier: { operation: 'Multiplicative', modifiers: { DamageMax: 2 } },
    });
    const temporary = world.add({
      ComponentEntityId: { id: 'b' }, ComponentTargetId: 'left', ComponentRemainingTicks: 1,
      ComponentStatModifier: { operation: 'Additive', modifiers: { DamageMax: 5 } },
    });
    step();
    expect(left.ComponentCurrentStats).not.toHaveProperty('obsolete');
    expect(left.ComponentCurrentStats!.DamageMax).toBe(30);
    expect(left.ComponentBaseStats!.DamageMax).toBe(10);
    expect(temporary.TagDestroyed).toBe(true);
    finishTick(world);
    expect(world.has(temporary)).toBe(false);
    step();
    expect(left.ComponentCurrentStats!.DamageMax).toBe(20);
    expect(findEntityById(world, 'right')!.ComponentCurrentStats!.DamageMax).toBe(10);
    finishTick(world);
  });

  it('uses stable modifier IDs for floating-point additions and supplies neutral defaults', () => {
    const { world, step } = setup();
    const left = findEntityById(world, 'left')!;
    left.ComponentBaseStats = { DamageMin: 1, DamageMax: 10 };
    for (const [id, amount] of [['c', 1], ['a', 1e16], ['b', -1e16]] as const) {
      world.add({
        ComponentEntityId: { id }, ComponentTargetId: 'left',
        ComponentStatModifier: { operation: 'Additive', modifiers: { BonusDamage: amount } },
      });
    }
    step();
    expect(left.ComponentCurrentStats).toMatchObject({
      BonusDamage: 1, DamageMultiplier: 1, LifestealPercent: 0,
    });
    finishTick(world);
  });

  it('applies new modifiers on the next tick only and rounds the final range inward', () => {
    const { world, step } = setup();
    const left = findEntityById(world, 'left')!;
    step();
    world.add({
      ComponentEntityId: { id: 'buff' }, ComponentTargetId: 'left', ComponentRemainingTicks: 1,
      ComponentStatModifier: { operation: 'Additive', modifiers: { DamageMin: 0.1, DamageMax: -0.1 } },
    });
    expect(left.ComponentCurrentStats!.DamageMin).toBe(1);
    finishTick(world);
    step();
    expect(left.ComponentCurrentStats).toMatchObject({ DamageMin: 2, DamageMax: 9 });
    finishTick(world);
  });

  it('fires on ticks 3 and 6, expands native effects once and preserves repetitions', () => {
    const { world, step, clock } = setup();
    for (let tick = 1; tick <= 6; tick++) {
      step();
      expect(clock.ComponentTick).toBe(tick);
      expect(world.with('EventActivated').size).toBe(0);
      instantiateEffectsSystem(world, catalog);
      const effects = pending(world);
      expect(effects.length).toBe(tick % 3 === 0 ? 4 : 0);
      if (effects.length) {
        expect(effects.map(e => e.ComponentTargetId)).toEqual(['left', 'left', 'left', 'right']);
        expect(effects.map(e => e.ComponentSourceId)).toEqual(['right', 'right', 'left', 'left']);
        expect(effects[2].ComponentHealEffect).toEqual({ amount: 5 });
        expect(effects[3].ComponentDamageEffect).toBeDefined();
        expect(effects[0].ComponentSequence).toBe(tick === 3 ? 0 : 4);
      }
      // Stand in for the pending damage/heal consumers.
      for (const effect of effects) world.addComponent(effect, 'TagDestroyed', true);
      finishTick(world);
    }
    expect(() => step()).toThrow(/limit/);
  });

  it('orders simultaneous casts by participant and skill ID regardless of purchase order', () => {
    function order(ids: string[]) {
      const { world, step } = setup(ids);
      for (let i = 0; i < 2; i++) {
        step();
        finishTick(world);
      }
      step();
      return pending(world).map(e => e.ComponentOriginSkillId);
    }
    const ids = ['strike', 'mend'];
    const first = order(ids);
    expect(first).toEqual([
      'right:skill:strike', 'right:skill:strike', 'left:skill:mend', 'left:skill:mend',
      'left:skill:strike', 'left:skill:strike',
    ]);
    expect(order(ids.reverse())).toEqual(first);
  });

  it('ignores marked entities and cleans unconsumed activation flags', () => {
    const { world, step } = setup();
    const skill = findEntityById(world, 'left:skill:mend')!;
    world.addComponent(skill, 'TagDestroyed', true);
    world.add({
      ComponentEntityId: { id: 'removed' }, ComponentTargetId: 'left', TagDestroyed: true,
      ComponentStatModifier: { operation: 'Additive', modifiers: { DamageMax: 5 } },
    });
    step();
    expect(skill.ComponentCooldown!.elapsedTicks).toBe(0);
    expect(findEntityById(world, 'left')!.ComponentCurrentStats!.DamageMax).toBe(10);
    const other = findEntityById(world, 'right:skill:strike')!;
    world.addComponent(other, 'EventActivated', true);
    finishTick(world);
    expect(other.EventActivated).toBeUndefined();
    expect(world.has(other)).toBe(true);
  });

  it('rejects unknown stats and duration in passive JSON', () => {
    for (const params of [{ modifiers: { Unknown: 1 } }, { modifiers: { DamageMax: 1 }, duration: 1 }]) {
      const passive = { components: [{ component_id: 'StatModifier', params }] };
      expect(readCatalog({ ...input, skills: { passive } }).ok).toBe(false);
    }
  });
});
