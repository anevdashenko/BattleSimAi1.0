import { describe, expect, it } from 'vitest';
import { readCatalog, type Catalog } from '@App/config/content/catalog';
import { prepareUnit } from '@App/ecs/features/round/prepareUnit';
import { shieldSystem } from '@App/ecs/features/shield/shieldSystem';
import { runRound } from '@App/services/CombatService';
import { createWorld } from '@App/ecs/world';
import type { BattleRow } from '@App/ecs/features/round/events';

const active = (id: string) => ({ components: [
  { component_id: 'Cooldown', params: { ms: 300 } },
  { component_id: 'Effects', params: { ids: [id] } },
]});
const shield = (modifiers: Record<string, number>) => ({
  components: [{ component_id: 'StatModifier', params: { modifiers } }],
});

function catalogWith(base: Record<string, number>, skills: Record<string, unknown>, maxTicks = 12): Catalog {
  const parsed = readCatalog({
    game: { max_ticks: maxTicks, tick_ms: 100,
      unit: { max_hp: 1000, base_stats: { DamageMin: 10, DamageMax: 10, CritChance: 0, CritMultiplier: 1, ...base } } },
    effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
    skills: { strike: active('hit'), ...skills },
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

const byKind = <K extends BattleRow['kind']>(rows: readonly BattleRow[], kind: K) =>
  rows.filter((row): row is Extract<BattleRow, { kind: K }> => row.kind === kind);
const onTarget = (rows: readonly Extract<BattleRow, { kind: 'shield' | 'damage' }>[], targetId: string) =>
  rows.filter(row => row.targetId === targetId);

describe('energy shield skill', () => {
  it('creates the shield from stats, regenerates up to the cap and waits out the recharge', () => {
    const world = createWorld();
    const stats = { ShieldMax: 10, ShieldRegenPerTick: 2, ShieldRechargeTicks: 2 };
    const unit = world.add({ ComponentEntityId: { id: 'u' }, ComponentCurrentStats: { ...stats } });
    const plain = world.add({ ComponentEntityId: { id: 'plain' }, ComponentCurrentStats: { ShieldMax: 0 } });
    shieldSystem(world);
    expect(unit.ComponentShield).toEqual({ current: 10 });
    expect(plain.ComponentShield).toBeUndefined();

    unit.ComponentShield!.current = 4;
    shieldSystem(world);
    expect(unit.ComponentShield!.current).toBe(6);

    world.addComponent(unit, 'ComponentShieldRecharge', { elapsedTicks: 0, ticks: 2 });
    shieldSystem(world);
    expect(unit.ComponentShield!.current).toBe(6);
    expect(unit.ComponentShieldRecharge!.elapsedTicks).toBe(1);
    shieldSystem(world);
    expect(unit.ComponentShieldRecharge).toBeUndefined();
    shieldSystem(world);
    expect(unit.ComponentShield!.current).toBe(8);

    unit.ComponentShield!.current = 10;
    shieldSystem(world);
    expect(unit.ComponentShield!.current).toBe(10);
  });

  it('absorbs fully, breaks into a recharge pause and resumes regen afterwards', () => {
    const catalog = catalogWith({}, {
      energy_shield: shield({ ShieldMax: 10, ShieldRegenPerTick: 2, ShieldRechargeTicks: 3 }),
    });
    const report = runRound({
      left: prepareUnit('p1', ['strike'], catalog),
      right: prepareUnit('p2', ['strike', 'energy_shield'], catalog), catalog, seed: 5,
    });
    // Fully absorbed at tick 3, empty shield lets ticks 6 and 12 through, partial absorb at tick 9.
    expect(report.finalHp).toEqual({ left: 960, right: 976 });
    expect(onTarget(byKind(report.rows, 'shield'), 'right').map(row => row.amount)).toEqual([10, 6]);
    expect(byKind(report.rows, 'shield')).toHaveLength(2);
    expect(onTarget(byKind(report.rows, 'damage'), 'right').map(row => row.amount)).toEqual([10, 4, 10]);
  });

  it('sends the breaking overflow straight to HP', () => {
    const catalog = catalogWith({}, {
      energy_shield: shield({ ShieldMax: 5, ShieldRechargeTicks: 3 }),
    }, 6);
    const report = runRound({
      left: prepareUnit('p1', ['strike'], catalog),
      right: prepareUnit('p2', ['strike', 'energy_shield'], catalog), catalog, seed: 5,
    });
    expect(report.finalHp).toEqual({ left: 980, right: 985 });
    expect(onTarget(byKind(report.rows, 'shield'), 'right').map(row => row.amount)).toEqual([5]);
    expect(onTarget(byKind(report.rows, 'damage'), 'right').map(row => row.amount)).toEqual([5, 10]);
  });

  it('absorbs periodic bleed damage while the shield holds', () => {
    const catalog = catalogWith(
      { BleedPercent: 0.5, BleedDurationTicks: 2, BleedIntervalTicks: 1 },
      { bleed: { components: [{ component_id: 'BleedAttack', params: {} }] },
        energy_shield: shield({ ShieldMax: 100, ShieldRechargeTicks: 50 }) }, 6);
    const report = runRound({
      left: prepareUnit('p1', ['strike', 'bleed'], catalog),
      right: prepareUnit('p2', ['strike', 'energy_shield'], catalog), catalog, seed: 5,
    });
    // The attack and both bleed ticks drain the shield instead of HP.
    expect(report.finalHp).toEqual({ left: 980, right: 1000 });
    expect(onTarget(byKind(report.rows, 'shield'), 'right').map(row => row.amount)).toEqual([10, 5, 5, 10]);
    expect(onTarget(byKind(report.rows, 'damage'), 'right')).toHaveLength(0);
  });
});
