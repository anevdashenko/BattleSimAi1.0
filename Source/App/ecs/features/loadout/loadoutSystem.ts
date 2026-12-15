import type { Catalog } from '@App/config/content/catalog';
import { distances, validateLoadout, type Level } from '@App/config/content/levels';
import type { GameWorld } from '@App/ecs/world';

export function projectLoadout(ids: readonly string[], level: Level, catalog: Catalog) {
  const spent = ids.length - 1;
  const remaining = level.points - spent;
  const nodes = level.nodes.map(node => {
    const learned = ids.includes(node.id);
    const next = learned ? ids.filter(id => id !== node.id) : [...ids, node.id];
    const reached = distances(level, next);
    const disconnected = next.filter(id => !reached.has(id));
    const reason = node.id === level.root ? 'Base attack is permanent'
      : !learned && !remaining ? 'No points left'
      : disconnected.length ? learned ? 'Would disconnect: ' + disconnected.join(', ') : 'Learn a linked skill first'
      : !validateLoadout(next, level, catalog).ok ? 'Invalid skill combination' : '';
    return { ...node, learned, reason };
  });
  return { nodes, spent, remaining, valid: validateLoadout(ids, level, catalog).ok };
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
  const change = equip ?? unequip;
  if (change) {
    const node = projectLoadout(ids, level, catalog).nodes.find(n => n.id === change.skillId);
    if (!node || node.reason || node.learned !== !!unequip) return false;
    draft.ComponentLoadout = equip ? [...ids, node.id] : ids.filter(id => id !== node.id);
    return true;
  }
  if (lock && validateLoadout(ids, level, catalog).ok) {
    world.addComponent(draft, 'TagLoadoutLocked', true);
    return true;
  }
  return false;
}
