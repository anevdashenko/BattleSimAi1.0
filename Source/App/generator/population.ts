import type { Catalog } from '@App/config/content/catalog';
import { builds, validateLoadout, type Draft } from '@App/config/content/levels';
import type { Rng } from '@Infrastructure/random/rng';

export type Genome = readonly string[];
export type Pool = { draft: Draft; catalog: Catalog };

export function genomeKey(ids: Genome) {
  return JSON.stringify([...ids].sort());
}

function valid(ids: Genome, pool: Pool) {
  return validateLoadout(ids, pool.draft, pool.catalog).ok;
}

export function initialPopulation(pool: Pool, size: number, rng: Rng): Genome[] {
  const options = rng.shuffle(builds(pool.draft, pool.catalog)).sort((a, b) => b.length - a.length);
  if (!options.length) throw new Error('No valid loadout');
  return Array.from({ length: size }, (_, i) => options[i % options.length]);
}

/** Input order includes the tournament's tie resolution. Index zero is the elite. */
export function breed(pool: Pool, ranked: readonly Genome[], probability: number, rng: Rng,
  migrants: readonly Genome[] = []): Genome[] {
  const options = builds(pool.draft, pool.catalog);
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
    const shared = options.filter(ids => ids.every(id => union.has(id)));
    const child = rng.pick(shared);
    const moves = options.filter(ids => Math.abs(ids.length - child.length) === 1 &&
      (ids.every(id => child.includes(id)) || child.every(id => ids.includes(id))));
    next.push(moves.length && rng.chance(probability) ? rng.pick(moves) : child);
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
