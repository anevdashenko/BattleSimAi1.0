import type { Catalog } from '@App/config/content/catalog';
import { validateLoadout, type Draft } from '@App/config/content/levels';
import type { Rng } from '@Infrastructure/random/rng';

export type Genome = readonly string[];
export type Pool = { draft: Draft; catalog: Catalog };

export function genomeKey(ids: Genome) {
  return JSON.stringify([...ids].sort());
}

function affordable(entries: Draft['pool'], budget: number): string[] {
  const ids: string[] = [];
  for (const { skill_id, cost } of entries) {
    if (cost > budget) continue;
    ids.push(skill_id);
    budget -= cost;
  }
  return ids;
}

function valid(ids: Genome, pool: Pool) {
  return validateLoadout(ids, pool.draft, pool.catalog).ok;
}

export function initialPopulation(pool: Pool, size: number, rng: Rng): Genome[] {
  const { draft } = pool;
  const seen = new Set<string>();
  const population: Genome[] = [];
  while (population.length < size) {
    let candidate: Genome | undefined;
    for (let attempt = 0; attempt < 8 && !candidate; attempt++) {
      const ids = affordable(rng.shuffle(draft.pool), draft.budget);
      // Prefer a full build. A shorter prefix must add a new identity.
      for (let count = ids.length; count > 0; count--) {
        const picks = ids.slice(0, count);
        const key = genomeKey(picks);
        if (seen.has(key) || !valid(picks, pool)) continue;
        seen.add(key);
        candidate = picks;
        break;
      }
    }
    if (!candidate && !population.length) {
      // A harmful passive can invalidate every full sample. Check all singletons too.
      const single = draft.pool.find(entry => valid([entry.skill_id], pool));
      if (!single) throw new Error('No valid loadout found in the island sample');
      candidate = [single.skill_id];
      seen.add(genomeKey(candidate));
    }
    population.push(candidate ?? rng.pick(population));
  }
  return population;
}

function mutate(ids: Genome, pool: Pool, rng: Rng): Genome {
  const unused = pool.draft.pool.filter(entry => !ids.includes(entry.skill_id));
  const actions: ('add' | 'remove' | 'swap')[] = [];
  if (unused.length) actions.push('add', 'swap');
  if (ids.length > 1) actions.push('remove');
  if (!actions.length) return ids;
  const action = rng.pick(actions);
  const next = [...ids];
  if (action === 'add') next.push(rng.pick(unused).skill_id);
  else {
    const index = rng.nextInt(0, ids.length - 1);
    if (action === 'remove') next.splice(index, 1);
    else next[index] = rng.pick(unused).skill_id;
  }
  return valid(next, pool) ? next : ids;
}

/** Input order includes the tournament's tie resolution. Index zero is the elite. */
export function breed(pool: Pool, ranked: readonly Genome[], probability: number, rng: Rng,
  migrants: readonly Genome[] = []): Genome[] {
  const sample = () => rng.nextInt(0, ranked.length - 1);
  const parent = () => Math.min(sample(), sample());
  const parentScores = [0];
  const next = [ranked[0]];
  while (next.length < ranked.length) {
    const a = parent();
    const b = parent();
    parentScores.push(a + b);
    const first = ranked[a];
    const union = new Set([...first, ...ranked[b]]);
    const entries = pool.draft.pool.filter(entry => union.has(entry.skill_id));
    const picks = affordable(rng.shuffle(entries), pool.draft.budget);
    const child = valid(picks, pool) ? picks : first;
    next.push(rng.chance(probability) ? mutate(child, pool, rng) : child);
  }
  if (migrants.length) replaceChildren(pool, next, parentScores, migrants);
  return next;
}

/** Preserve the elite and the best representative of each repeated build where possible. */
export function replaceChildren(pool: Pool, next: Genome[], scores: number[], migrants: readonly Genome[]) {
  const keys = next.map(genomeKey);
  const seen = new Set([keys[0]]);
  const bestFirst = next.map((_, i) => i).slice(1).sort((a, b) => scores[a] - scores[b] || a - b);
  const duplicates: number[] = [];
  const unique: number[] = [];
  for (const i of bestFirst) {
    (seen.has(keys[i]) ? duplicates : unique).push(i);
    seen.add(keys[i]);
  }
  for (const migrant of migrants) {
    if (!valid(migrant, pool)) continue;
    const key = genomeKey(migrant);
    if (seen.has(key)) continue;
    const slot = duplicates.pop() ?? unique.pop();
    if (slot === undefined) break;
    next[slot] = migrant;
    seen.add(key);
  }
}
