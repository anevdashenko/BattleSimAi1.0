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
  const parsed = readCatalog({ game, effects, skills });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  const catalog = parsed.value;
  const result = readLevel({
    id: 1, participants: 2, points: 2, root: 'strike', opponents: [['strike']],
    nodes: ['strike', 'mend', 'drain', 'bleed'].map((id, x) => ({ id, x, y: 0 })),
    edges: [['strike', 'mend'], ['strike', 'drain'], ['mend', 'bleed'], ['drain', 'bleed']],
  }, catalog, 1);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  const level = result.value;
  return { level, catalog, session: new LoadoutSessionService(level, catalog) };
}

describe('loadout editing', () => {
  it('requires an adjacent skill and refuses to disconnect a learned branch', () => {
    const { session } = fixture();
    expect(session.equip('missing')).toBe(false);
    expect(session.unequip('strike')).toBe(false);
    expect(session.equip('strike')).toBe(false);
    expect(session.equip('bleed')).toBe(false);
    expect(session.equip('mend')).toBe(true);
    expect(session.equip('bleed')).toBe(true);
    expect(session.unequip('mend')).toBe(false);
    expect(session.equip('drain')).toBe(false);
    expect(session.projection.remaining).toBe(0);
    expect(session.unequip('bleed')).toBe(true);
    expect(session.projection.remaining).toBe(1);
  });

  it('allows refunds through an alternate path and starting with only strike', () => {
    const { level, catalog, session } = fixture();
    expect(session.lock()).toBe(true);
    const other = new LoadoutSessionService({ ...level, points: 3 }, catalog);
    for (const id of ['drain', 'bleed', 'mend']) expect(other.equip(id)).toBe(true);
    expect(other.unequip('drain')).toBe(true);
    expect(other.projection.remaining).toBe(1);
    expect(other.lock()).toBe(true);
    expect(other.lockedInput().playerSkillIds).toEqual(['strike', 'bleed', 'mend']);
  });

  it('hands a detached build to the consumer and rejects stale edits until reset', () => {
    const { session } = fixture();
    expect(() => session.lockedInput()).toThrow();
    session.equip('drain');
    expect(session.lock()).toBe(true);
    const input = session.lockedInput();
    input.playerSkillIds.reverse();
    expect(session.lockedInput().playerSkillIds).toEqual(['strike', 'drain']);
    expect(session.equip('mend')).toBe(false);
    expect(session.unequip('strike')).toBe(false);
    expect(session.lock()).toBe(false);
    expect(session.projection.locked).toBe(true);
    expect(session.reset()).toBe(true);
    expect(session.projection.nodes.filter(n => n.learned).map(r => r.id)).toEqual(['strike', 'drain']);
    expect(session.unequip('drain')).toBe(true);
    expect(input.playerSkillIds).toEqual(['drain', 'strike']);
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
    expect(next.projection.nodes.filter(n => n.learned).map(n => n.id)).toEqual(['strike']);
    expect(next.projection.remaining).toBe(2);
  });
});
