import type { Catalog } from '@App/config/content/catalog';
import { validateLoadout, type Level } from '@App/config/content/levels';
import type { GameWorld } from '@App/ecs/world';

export function projectLoadout(ids: readonly string[], level: Level, catalog: Catalog) {
  const pool = new Map(level.pool.map(row => [row.skill_id, row]));
  const equipped = ids.map(id => {
    const row = pool.get(id)!;
    pool.delete(id);
    return { id, cost: row.cost };
  });
  const spent = equipped.reduce((sum, row) => sum + row.cost, 0);
  const remaining = level.budget - spent;
  const available = [...pool.values()].map(({ skill_id, cost }) => ({
    id: skill_id, cost, affordable: cost <= remaining,
  }));
  const valid = validateLoadout(ids, level, catalog).ok;
  return { available, equipped, spent, remaining, valid };
}

/** A session has one draft. Only the reset request may edit a locked draft. */
export function loadoutSystem(world: GameWorld, level: Level, catalog: Catalog): boolean {
  const draft = world.with('ComponentLoadout').without('TagDestroyed').first;
  if (!draft) return false;
  const { RequestEquip: equip, RequestUnequip: unequip, RequestLock: lock, RequestResetLoadout: reset } = draft;
  if ([equip, unequip, lock, reset].filter(Boolean).length !== 1) return false;
  if (draft.TagLoadoutLocked) {
    if (!reset) return false;
    world.removeComponent(draft, 'TagLoadoutLocked');
    return true;
  }
  const ids = draft.ComponentLoadout;
  if (equip) {
    const { available } = projectLoadout(ids, level, catalog);
    if (!available.some(row => row.id === equip.skillId && row.affordable)) return false;
    draft.ComponentLoadout = [...ids, equip.skillId];
    return true;
  }
  if (unequip) {
    const index = ids.indexOf(unequip.skillId);
    if (index < 0) return false;
    const updated = [...ids];
    updated.splice(index, 1);
    draft.ComponentLoadout = updated;
    return true;
  }
  if (lock && validateLoadout(ids, level, catalog).ok) {
    world.addComponent(draft, 'TagLoadoutLocked', true);
    return true;
  }
  return false;
}
