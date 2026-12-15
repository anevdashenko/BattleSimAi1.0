import { describe, expect, it } from 'vitest';
import { readCatalog, type Catalog } from '@App/config/content/catalog';
import { prepareUnit } from '@App/ecs/features/round/prepareUnit';
import { initializeRound } from '@App/ecs/features/round/initializeRound';
import { bleedSystem } from '@App/ecs/features/bleed/bleedSystem';
import { stepCombat } from '@App/ecs/tick';
import { runRound } from '@App/services/CombatService';
import { createWorld } from '@App/ecs/world';
import type { BattleRow } from '@App/ecs/features/round/events';
import { createRng } from '@Infrastructure/random/rng';
import { findEntityById } from '@Infrastructure/ecs/entityId/findEntityById';

const active = (id: string) => ({ components: [
  { component_id: 'Cooldown', params: { ms: 300 } },
  { component_id: 'Effects', params: { ids: [id] } },
]});
const marker = { components: [{ component_id: 'BleedAttack', params: {} }] };

function catalogWith(base: Record<string, number>, maxTicks = 12): Catalog {
  const parsed = readCatalog({
    game: { max_ticks: maxTicks, tick_ms: 100,
      unit: { max_hp: 1000, base_stats: { DamageMin: 10, DamageMax: 10, CritChance: 0, CritMultiplier: 1, ...base } } },
    effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
    skills: { strike: active('hit'), bleed: marker },
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  return parsed.value;
}

const tuned = { BleedPercent: 0.3, BleedDurationTicks: 6, BleedIntervalTicks: 2 };
const dots = (rows: readonly BattleRow[]) =>
  rows.filter((row): row is Extract<BattleRow, { kind: 'dot' }> => row.kind === 'dot');

describe('bleed skill', () => {
  it('marks only the unit that bought the skill', () => {
    const catalog = catalogWith(tuned);
    const { world } = initializeRound(
      prepareUnit('p1', ['strike', 'bleed'], catalog),
      prepareUnit('p2', ['strike'], catalog), catalog, 7);
    expect(findEntityById(world, 'left')!.TagBleedAttack).toBe(true);
    expect(findEntityById(world, 'right')!.TagBleedAttack).toBeUndefined();
  });

  it('creates one instance per attack and never lets periodic damage re-trigger', () => {
    const catalog = catalogWith(tuned, 6);
    const rows: BattleRow[] = [];
    const { world } = initializeRound(
      prepareUnit('p1', ['strike', 'bleed'], catalog),
      prepareUnit('p2', ['strike', 'bleed'], catalog), catalog, 7);
    const rng = createRng(7);
    for (let i = 0; i < 6; i++) stepCombat(world, catalog, rng, rows);
    // Two attacks per side (ticks 3 and 6); DoT hits at tick 5 must not add instances.
    expect(world.with('ComponentDamageOverTime').size).toBe(4);
    const periodic = dots(rows);
    expect(periodic).toHaveLength(2);
    expect(periodic.every(row => row.messageKey === 'bleed')).toBe(true);
    expect(periodic.every(row => Math.abs(row.amount - 3) < 1e-9)).toBe(true);
  });

  it('never creates instances without the carrier marker', () => {
    const catalog = catalogWith(tuned, 6);
    const rows: BattleRow[] = [];
    const { world } = initializeRound(
      prepareUnit('p1', ['strike'], catalog),
      prepareUnit('p2', ['strike', 'bleed'], catalog), catalog, 7);
    const rng = createRng(7);
    for (let i = 0; i < 6; i++) stepCombat(world, catalog, rng, rows);
    expect(world.with('ComponentDamageOverTime').size).toBe(2);
    expect(dots(rows).every(row => row.targetId === 'left')).toBe(true);
  });

  it('respects a zero BleedChance from unit stats', () => {
    const catalog = catalogWith({ ...tuned, BleedChance: 0 }, 6);
    const rows: BattleRow[] = [];
    const { world } = initializeRound(
      prepareUnit('p1', ['strike', 'bleed'], catalog),
      prepareUnit('p2', ['strike', 'bleed'], catalog), catalog, 7);
    const rng = createRng(7);
    for (let i = 0; i < 6; i++) stepCombat(world, catalog, rng, rows);
    expect(world.with('ComponentDamageOverTime').size).toBe(0);
    expect(dots(rows)).toHaveLength(0);
  });

  it('spawns pre-rolled hits every interval and expires after the duration', () => {
    const world = createWorld();
    world.add({ ComponentEntityId: { id: 'clock' }, ComponentNextSequence: 1 });
    world.add({
      ComponentEntityId: { id: 'effect:0' }, ComponentSequence: 0,
      ComponentSourceId: 'left', ComponentTargetId: 'right', ComponentOriginSkillId: 'left:skill:strike',
      ComponentDamageOverTime: { amount: 3, intervalTicks: 2, remainingTicks: 4, nextTickTicks: 2 },
    });
    bleedSystem(world);
    expect(world.with('ComponentDamageEffect').size).toBe(0);
    bleedSystem(world);
    const hits = [...world.with('ComponentDamageEffect')];
    expect(hits).toHaveLength(1);
    expect(hits[0].TagDamageOverTime).toBe(true);
    expect(hits[0].ComponentTargetId).toBe('right');
    expect(hits[0].ComponentConfirmedDamage).toEqual({ confirmed: 3, roll: 3, critical: false });
    bleedSystem(world);
    bleedSystem(world);
    expect(world.with('ComponentDamageEffect').size).toBe(2);
    const instance = [...world.with('ComponentDamageOverTime')]
      .find(entity => entity.ComponentEntityId!.id === 'effect:0')!;
    expect(instance.TagDestroyed).toBe(true);
    expect(instance.ComponentDamageOverTime.remainingTicks).toBe(0);
  });

  it('applies periodic damage through a full round report', () => {
    const catalog = catalogWith(tuned);
    const report = runRound({
      left: prepareUnit('p1', ['strike', 'bleed'], catalog),
      right: prepareUnit('p2', ['strike'], catalog), catalog, seed: 11,
    });
    const periodic = dots(report.rows);
    expect(periodic).toHaveLength(7);
    expect(periodic.every(row => row.targetId === 'right')).toBe(true);
    expect(report.finalHp).toEqual({ left: 960, right: 939 });
  });
});
