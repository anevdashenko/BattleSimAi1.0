import { describe, expect, it } from 'vitest';
import game from '../../../../../Assets/configs/game_config.json';
import skills from '../../../../../Assets/configs/skills.json';
import effects from '../../../../../Assets/configs/effects.json';
import { readCatalog } from '@App/config/content/catalog';
import { findEntityById } from '@Infrastructure/ecs/entityId/findEntityById';
import { initializeRound } from './initializeRound';
import { prepareUnit } from './prepareUnit';
import { createCombatBlueprints } from './blueprints';

const result = readCatalog({
  game: { ...game, unit: { ...game.unit, effects: ['hit'] } },
  skills: {
    ...skills,
    hybrid: { components: [...skills.strike.components, ...skills.drain.components] },
  },
  effects: { ...effects, strike: effects.restore },
});
if (!result.ok) throw new Error(JSON.stringify(result.issues));
const catalog = result.value;
const left = prepareUnit('player', ['drain', 'strike'], catalog);
const right = prepareUnit('opponent', ['strike', 'drain'], catalog);
const start = () => initializeRound(left, right, catalog, 42);

describe('isolated combat rounds', () => {
  it('copies and freezes purchased builds and rejects invalid input', () => {
    const ids = ['strike'];
    const unit = prepareUnit('test', ids, catalog);
    ids.push('drain');
    expect(unit.skillIds).toEqual(['strike']);
    expect(Object.isFrozen(unit)).toBe(true);
    expect(Object.isFrozen(unit.skillIds)).toBe(true);
    for (const invalid of [[], ['missing'], ['strike', 'strike']]) {
      expect(() => prepareUnit('test', invalid, catalog)).toThrow();
    }
    expect(() => initializeRound(left, left, catalog, 0)).toThrow(/participant/);
    expect(() => initializeRound(left, right, catalog, -1)).toThrow(/seed/);
  });

  it('initializes the clock, vitals and owner references without applying passive stats early', () => {
    const { world, clock } = start();
    expect(clock).toMatchObject({
      ComponentTick: 0, ComponentTickLimit: game.max_ticks, ComponentSeed: 42, ComponentNextSequence: 0,
    });
    expect(world.with('ComponentBaseStats').size).toBe(2);
    expect(world.with('ComponentCooldown').size).toBe(2);
    expect(world.with('ComponentStatModifier').size).toBe(2);
    for (const [side, index] of [['left', 1], ['right', 0]] as const) {
      const skill = findEntityById(world, `${side}:skill:strike`)!;
      expect(skill.ComponentSelectionIndex).toBe(index);
      expect(skill.ComponentParentId).toBe(side);
      expect(skill.ComponentCooldown).toEqual({ elapsedTicks: 0, ticks: 10 });
      expect(findEntityById(world, skill.ComponentParentId!)).toMatchObject({
        ComponentHealth: 100, ComponentMaxHealth: 100, ComponentCurrentStats: { LifestealPercent: 0 },
      });
      const passive = findEntityById(world, `${side}:skill:drain`)!;
      expect(passive.ComponentCooldown).toBeUndefined();
      expect(findEntityById(world, `${side}:modifier:drain`)).toMatchObject({
        ComponentOriginSkillId: passive.ComponentEntityId!.id, ComponentTargetId: side,
        ComponentStatModifier: { operation: 'Additive', modifiers: { LifestealPercent: 0.2 } },
      });
    }
  });

  it('isolates nested data across sides, rounds, initial snapshots and the catalog', () => {
    const untouched = structuredClone(catalog);
    const a = start();
    const b = start();
    const unit = findEntityById(a.world, 'left')!;
    const skill = findEntityById(a.world, 'left:skill:strike')!;
    unit.ComponentHealth = 1;
    unit.ComponentCurrentStats!.DamageMin = 2;
    expect(unit.ComponentBaseStats!.DamageMin).toBe(8);
    unit.ComponentBaseStats!.DamageMin = 3;
    unit.ComponentEffects!.ids.push('restore');
    skill.ComponentCooldown!.elapsedTicks++;
    skill.ComponentEffects!.ids.length = 0;
    findEntityById(a.world, 'left:modifier:drain')!.ComponentStatModifier!.modifiers.LifestealPercent = 1;
    for (const [world, side] of [[a.world, 'right'], [b.world, 'left']] as const) {
      expect(findEntityById(world, side)).toMatchObject({
        ComponentHealth: 100, ComponentCurrentStats: { DamageMin: 8 },
        ComponentBaseStats: { DamageMin: 8 }, ComponentEffects: { ids: ['hit'] },
      });
      expect(findEntityById(world, `${side}:skill:strike`)).toMatchObject({
        ComponentCooldown: { elapsedTicks: 0 }, ComponentEffects: { ids: ['hit'] },
      });
      expect(findEntityById(world, `${side}:modifier:drain`)!
        .ComponentStatModifier!.modifiers.LifestealPercent).toBe(0.2);
    }
    expect(a.initialUnits).toEqual(b.initialUnits);
    expect(a.initialUnits[0]).toMatchObject({ participantId: 'player', hp: 100, skillIds: left.skillIds });
    expect(catalog).toEqual(untouched);
  });

  it('keeps spawn IDs local and separates the skill and effect namespaces', () => {
    const api = createCombatBlueprints(catalog);
    const roundIds = () => {
      const { world } = start();
      const heal = () => api.spawnEffect(world, 'strike', 'left', 'left', 'left:skill:strike');
      const first = heal();
      first.ComponentHealEffect!.amount = 999;
      const second = heal();
      expect(second.ComponentHealEffect!.amount).toBe(12);
      expect(second.ComponentCooldown).toBeUndefined();
      expect(second.ComponentEntityId!.id).toBe('effect:1');
      expect(first.ComponentEntityId!.id).toBe('effect:0');
      const ids = [...world].map(e => e.ComponentEntityId!.id);
      expect(new Set(ids).size).toBe(ids.length);
      return ids;
    };
    const before = roundIds();
    const other = initializeRound(prepareUnit('other', ['hybrid'], catalog), right, catalog, 0);
    expect(other.world.with('ComponentStatModifier').size).toBe(2);
    expect(other.world.with('ComponentCooldown').size).toBe(2);
    api.spawnEffect(other.world, 'hit', 'left', 'right', 'left:skill:hybrid');
    expect(roundIds()).toEqual(before);
  });
});
