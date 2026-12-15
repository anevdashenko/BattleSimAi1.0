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
  budget: natural,
  best_of: bestOf.optional(),
  pool: z.array(z.object({ skill_id: identifier, cost: natural }).strict()).min(1),
}).strict();

export type Draft = Immutable<z.output<typeof draft>>;
const picks = z.array(identifier).min(1, 'Equip at least one skill');

function checkDraft(level: Draft, catalog: Catalog, ctx: z.RefinementCtx) {
  const seen = new Set<string>();
  level.pool.forEach(({ skill_id: id }, i) => {
    if (!Object.hasOwn(catalog.skills, id)) issue(ctx, ['pool', i, 'skill_id'], `Unknown skill ${id}`);
    if (seen.has(id)) issue(ctx, ['pool', i, 'skill_id'], 'Duplicate pool skill');
    seen.add(id);
  });
  if (!level.pool.some(entry => entry.cost <= level.budget)) {
    issue(ctx, ['pool'], 'No affordable skill');
  }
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

// Round preparation receives already purchased skills, without level prices.
export function validateSkillSelection(input: unknown, catalog: Catalog, file = 'skills', level?: Draft) {
  const prices = level && new Map(level.pool.map(entry => [entry.skill_id, entry.cost]));
  return read(picks.superRefine((ids, ctx) => {
    let remaining = level?.budget ?? 0;
    const seen = new Set<string>();
    for (const [i, id] of ids.entries()) {
      const cost = prices ? prices.get(id) : 0;
      if (cost === undefined || !Object.hasOwn(catalog.skills, id)) {
        return issue(ctx, [i], `Unknown skill ${id}`);
      }
      if (seen.has(id)) return issue(ctx, [i], 'Duplicate pick');
      if (cost > remaining) return issue(ctx, [i], 'Over budget');
      remaining -= cost;
      seen.add(id);
    }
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
