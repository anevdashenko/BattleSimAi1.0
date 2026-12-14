import { describe, expect, it } from 'vitest';
import game from '../../../Assets/configs/game_config.json';
import effects from '../../../Assets/configs/effects.json';
import skills from '../../../Assets/configs/skills.json';
import { readCatalog } from '@App/config/content/catalog';
import { readLevel } from '@App/config/content/levels';
import { LoadoutSessionService } from '@App/services/LoadoutSessionService';
import { loadoutSystem } from '@App/ecs/features/loadout/loadoutSystem';
import { createWorld } from '@App/ecs/world';
import { finishTick } from '@App/ecs/tick';

function fixture() {
  const parsed = readCatalog({ game, effects, skills: {
    ...skills, invalid: { components: [{ component_id: 'StatModifier', params: { modifiers: { DamageMin: 50 } } }] },
  } });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  const catalog = parsed.value;
  const result = readLevel({
    id: 1, participants: 2, budget: 10, opponents: [['strike']],
    pool: [
      { skill_id: 'strike', cost: 6 }, { skill_id: 'mend', cost: 4 },
      { skill_id: 'drain', cost: 1 }, { skill_id: 'invalid', cost: 0 },
    ],
  }, catalog, 1);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  const level = result.value;
  return { level, catalog, session: new LoadoutSessionService(level, catalog) };
}

describe('loadout editing', () => {
  it('moves picks between lists, enforces budget and appends re-equipped skills last', () => {
    const { session } = fixture();
    expect(session.projection.valid).toBe(false);
    expect(session.lock()).toBe(false);
    expect(session.equip('missing')).toBe(false);
    expect(session.equip('strike')).toBe(true);
    expect(session.equip('mend')).toBe(true);
    expect(session.projection).toMatchObject({ spent: 10, remaining: 0, valid: true });
    expect(session.projection.available[0]).toEqual({ id: 'drain', cost: 1, affordable: false });
    expect(session.equip('drain')).toBe(false);
    expect(session.equip('mend')).toBe(false);
    expect(session.unequip('strike')).toBe(true);
    expect(session.unequip('strike')).toBe(false);
    expect(session.projection.remaining).toBe(6);
    expect(session.equip('strike')).toBe(true);
    expect(session.projection.equipped.map(row => row.id)).toEqual(['mend', 'strike']);
  });

  it('rejects invalid effective stats on lock and allows editing back to a valid build', () => {
    const { session } = fixture();
    session.equip('invalid');
    expect(session.projection.valid).toBe(false);
    expect(session.lock()).toBe(false);
    session.unequip('invalid');
    session.equip('strike');
    expect(session.lock()).toBe(true);
  });

  it('hands a detached build to the consumer and rejects stale edits until reset', () => {
    const { session } = fixture();
    expect(() => session.lockedInput()).toThrow();
    session.equip('drain');
    session.equip('strike');
    expect(session.lock()).toBe(true);
    const input = session.lockedInput();
    input.playerSkillIds.reverse();
    expect(session.lockedInput().playerSkillIds).toEqual(['drain', 'strike']);
    expect(session.equip('mend')).toBe(false);
    expect(session.unequip('strike')).toBe(false);
    expect(session.lock()).toBe(false);
    expect(session.projection.locked).toBe(true);
    expect(session.reset()).toBe(true);
    expect(session.projection.equipped.map(r => r.id)).toEqual(['drain', 'strike']);
    expect(session.unequip('strike')).toBe(true);
    expect(input.playerSkillIds).toEqual(['strike', 'drain']);
  });

  it('consumes conflicting requests without applying either', () => {
    const { level, catalog } = fixture();
    const world = createWorld();
    const draft = world.add({ ComponentLoadout: ['strike'], RequestLock: true, RequestUnequip: { skillId: 'strike' } });
    expect(loadoutSystem(world, level, catalog)).toBe(false);
    finishTick(world);
    expect(draft).toEqual({ ComponentLoadout: ['strike'] });
  });

  it('disposes the world draft and starts clean on a new visit', () => {
    const { session, level, catalog } = fixture();
    session.equip('mend');
    session.dispose();
    expect(() => session.equip('strike')).toThrow(/closed/);
    const next = new LoadoutSessionService(level, catalog);
    expect(next.projection.equipped).toEqual([]);
    expect(next.projection.remaining).toBe(10);
  });
});
