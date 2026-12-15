import { calculateStats } from '../../ecs/features/stats/calculateStats';
import { z } from 'zod';
import { files, type Catalog } from './catalog';
import { bestOf, identifier, issue, natural, positive, read, stats, type Immutable } from './schema';

export function levelFile(id: number) {
  return `levels/level_${id}.json`;
}

export function readIndex(input: unknown) {
  return read(z.array(positive).superRefine((ids, ctx) => {
    ids.forEach((id, i) => {
      if (ids.indexOf(id) !== i) issue(ctx, [i], 'Duplicate level ID');
    });
  }), input, files.index);
}

const draft = z.object({
  id: positive,
  participants: natural.min(2),
  points: natural,
  best_of: bestOf.optional(),
  root: z.literal('strike'),
  nodes: z.array(z.object({ id: identifier, x: z.number().finite(), y: z.number().finite() }).strict()).min(1),
  edges: z.array(z.array(identifier).length(2)),
}).strict();

export type Draft = Immutable<z.output<typeof draft>>;
const picks = z.array(identifier).min(1, 'Equip at least one skill');

export function distances(level: Pick<Draft, 'nodes' | 'edges' | 'root'>, allowed: readonly string[] = level.nodes.map(n => n.id)) {
  const reachable = new Map<string, number>();
  if (!allowed.includes(level.root)) return reachable;
  reachable.set(level.root, 0);
  for (const [id, depth] of reachable) {
    for (const [a, b] of level.edges) {
      const next = a === id ? b : b === id ? a : undefined;
      if (next && allowed.includes(next) && !reachable.has(next)) reachable.set(next, depth + 1);
    }
  }
  return reachable;
}

// Expand only legal moves so every returned build has a playable unlock order.
export function builds(level: Draft, catalog: Catalog) {
  const queue: string[][] = [[level.root]];
  const seen = new Set<string>();
  const result: string[][] = [];
  for (const ids of queue) {
    const key = JSON.stringify([...ids].sort());
    if (seen.has(key)) continue;
    seen.add(key);
    if (!validateLoadout(ids, level, catalog).ok) continue;
    result.push(ids);
    if (ids.length <= level.points) {
      for (const { id } of level.nodes) if (!ids.includes(id)) queue.push([...ids, id]);
    }
  }
  return result;
}

function checkDraft(level: Draft, catalog: Catalog, ctx: z.RefinementCtx) {
  const ids = new Set<string>();
  level.nodes.forEach(({ id, x, y }, i) => {
    if (!Object.hasOwn(catalog.skills, id) || ids.has(id)) issue(ctx, ['nodes', i, 'id'], 'Unknown or duplicate skill');
    if (id === level.root && (x || y)) issue(ctx, ['nodes', i], 'Center strike at the origin');
    ids.add(id);
  });
  const links = new Set<string>();
  level.edges.forEach(([a, b], i) => {
    const key = [a, b].sort().join('/');
    if (!ids.has(a) || !ids.has(b) || a === b || links.has(key)) issue(ctx, ['edges', i], 'Invalid or duplicate link');
    links.add(key);
  });
  if (!ids.has(level.root)) return issue(ctx, ['root'], 'Missing strike');
  if (level.nodes.some(n => !Object.hasOwn(catalog.skills, n.id))) return;
  const covered = new Set(builds(level, catalog).flat());
  level.nodes.forEach(({ id }, i) => {
    if (!covered.has(id)) issue(ctx, ['nodes', i], 'Unreachable skill: ' + id);
  });
}

export function readDraft(input: unknown, catalog: Catalog) {
  return read(draft.superRefine((level, ctx) => checkDraft(level, catalog, ctx)), input, 'draft');
}

// Sort a copy so floating point operations never depend on selection order.
export function effectiveStats(ids: readonly string[], catalog: Catalog) {
  const modifiers = [...ids].sort().flatMap(id =>
    catalog.skills[id].components.filter(c => c.key === 'ComponentStatModifier').map(c => c.params));
  return stats.safeParse(calculateStats(catalog.game.unit.base_stats, modifiers));
}

export function validateLoadout(input: unknown, level: Draft, catalog: Catalog, file = 'loadout') {
  return validateSkillSelection(input, catalog, file, level);
}

// Round preparation receives the validated build.
export function validateSkillSelection(input: unknown, catalog: Catalog, file = 'skills', level?: Draft) {
  return read(picks.superRefine((ids, ctx) => {
    const seen = new Set<string>();
    for (const [i, id] of ids.entries()) {
      if (!Object.hasOwn(catalog.skills, id) || (level && !level.nodes.some(node => node.id === id))) {
        return issue(ctx, [i], 'Unknown skill ' + id);
      }
      if (seen.has(id)) return issue(ctx, [i], 'Duplicate pick');
      if (level && i > level.points) return issue(ctx, [i], 'Out of points');
      seen.add(id);
    }
    if (level && distances(level, ids).size !== ids.length) return issue(ctx, [], 'Disconnected from strike');
    const result = effectiveStats(ids, catalog);
    if (!result.success) {
      for (const error of result.error.issues) issue(ctx, [], `${error.path.join('.')}: ${error.message}`);
    }
  }), input, file);
}

export function readLevel(input: unknown, catalog: Catalog, id: number) {
  const file = levelFile(id);
  const schema = draft.extend({ opponents: z.array(picks) }).superRefine((level, ctx) => {
    checkDraft(level, catalog, ctx);
    if (level.id !== id) issue(ctx, ['id'], 'Level ID does not match filename');
    if (level.opponents.length !== level.participants - 1) {
      issue(ctx, ['opponents'], 'Expected participants - 1 opponents');
    }
  }).transform(level => ({ ...level, best_of: level.best_of ?? catalog.game.best_of }));
  const result = read(schema, input, file);
  if (!result.ok) return result;
  const issues = result.value.opponents.flatMap((ids, index) => {
    const checked = validateLoadout(ids, result.value, catalog, file);
    return checked.ok ? [] : checked.issues.map(error => ({
      ...error, path: `$.opponents[${index}]${error.path.slice(1)}`,
    }));
  });
  return issues.length ? { ok: false as const, issues } : result;
}

export type Level = Extract<ReturnType<typeof readLevel>, { ok: true }>['value'];
