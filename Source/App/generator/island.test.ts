import { describe, expect, it, vi } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { validateLoadout } from '@App/config/content/levels';
import { estimateIslandWork, evolveIsland, runIsland, type IslandInput } from '@App/generator/island';
import { genomeKey, initialPopulation } from '@App/generator/population';
import * as tournament from '@App/services/TournamentService';
import { createRng } from '@Infrastructure/random/rng';

const passive = (modifiers: Record<string, number>) => ({
  components: [{ component_id: 'StatModifier', params: { modifiers } }],
});
const parsed = readCatalog({
  game: { max_ticks: 1, tick_ms: 100, unit: { max_hp: 10, base_stats: { DamageMin: 8, DamageMax: 10 } } },
  skills: {
    strike: { components: [
      { component_id: 'Cooldown', params: { ms: 100 } },
      { component_id: 'Effects', params: { ids: ['hit'] } },
    ] },
    boost: passive({ BonusDamage: 2 }), drain: passive({ LifestealPercent: 0.1 }),
    broken: passive({ DamageMin: 3 }),
  },
  effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
});
if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
const catalog = parsed.value;
function star(...skills: string[]) {
  return { root: 'strike' as const, nodes: ['strike', ...skills].map((id, x) => ({ id, x, y: 0 })),
    edges: skills.map(id => ['strike', id]) };
}
const draft = { id: 1, participants: 3, best_of: 1, points: 2, ...star('boost', 'drain') };
const input = { draft, catalog, islandId: 0, seed: 42, generations: 3, populationSize: 4 };

describe('single island evolution', () => {
  it.each([0, 9, 0xffffffff])('preserves the elite and valid offspring with seed %i', seed => {
    const generations = [...evolveIsland({ ...input, seed, mutationProbability: 1 })];
    expect(generations).toHaveLength(3);
    generations.forEach(({ ranked, finalists, metrics }, i) => {
      expect(ranked).toHaveLength(4);
      expect(metrics.generation).toBe(i + 1);
      expect(new Set(ranked.map(entry => entry.key)).size).toBe(finalists.length);
      expect(finalists).toEqual(ranked.filter((entry, j) => ranked.findIndex(r => r.key === entry.key) === j));
      for (const { skillIds } of ranked) {
        expect(validateLoadout(skillIds, draft, catalog).ok).toBe(true);
        expect(skillIds).not.toContain('broken');
      }
      if (i) expect(ranked.map(entry => entry.skillIds)).toContainEqual(generations[i - 1].ranked[0].skillIds);
    });
  });

  it('uses shorter builds to diversify a fully affordable pool without counting permutations', () => {
    const ids = ['strike', 'boost'];
    expect(genomeKey(ids)).toBe(genomeKey(['boost', 'strike']));
    expect(ids[0]).toBe('strike');
    const builds = initialPopulation({ catalog, draft: { ...draft, points: 1 } }, 3, createRng(7));
    expect(new Set(builds.map(genomeKey)).size).toBe(3);
    expect(builds.map(ids => ids.length)).toEqual([2, 2, 1]);
  });

  it('finishes all playoff passes with identical passive builds and zero fitness', () => {
    const result = runIsland({ ...input, catalog: { ...catalog, skills: { strike: catalog.skills.boost } }, draft: { ...draft, ...star() } });
    expect(result.finalists).toEqual([{ islandId: 0, rank: 1, winRate: 0, key: '["strike"]', skillIds: ['strike'] }]);
    for (const row of result.metrics) {
      expect(row).toMatchObject({ bestWinRate: 0, meanWinRate: 0, distinctCount: 1, seriesPlayed: 24 });
    }
    expect(result.work).toEqual({ mainSeries: 18, maxSeries: 72, maxTicks: 72 });
  });

  it('matches full simulation including rank, double losses and best_of', () => {
    const options = { ...input, draft: { ...draft, best_of: 3 } };
    const run = vi.spyOn(tournament, 'runTournament');
    const [first] = evolveIsland(options);
    const [request] = run.mock.calls[0];
    run.mockRestore();
    expect(request.mode).toBe('summary');
    expect(request.level.best_of).toBe(3);
    const full = tournament.runTournament({ ...request, mode: 'full' });
    expect(full.matches.every(m => m.bestOf === 3)).toBe(true);
    expect(first.metrics.seriesPlayed).toBe(full.matches.length);
    expect(first.ranked).toEqual(full.standings.map(({ rank, skillIds, points }) => ({
      islandId: 0, skillIds, rank, key: genomeKey(skillIds), winRate: points / 3,
    })));
    expect(first.metrics.bestWinRate).toBeGreaterThan(0);
  });

  it('reports once per evaluation and repeats the same metrics without shared RNG state', () => {
    const progress = vi.fn();
    const result = runIsland(input, progress);
    expect(progress.mock.calls.map(([row]) => row)).toEqual(result.metrics);
    expect(result.metrics).toHaveLength(3);
    expect(runIsland(input)).toEqual(result);
    expect(result.finalists).toEqual([...evolveIsland(input)].at(-1)!.finalists);
    expect([...evolveIsland(input)][0].attemptSeed).not.toBe([...evolveIsland({ ...input, islandId: 1 })][0].attemptSeed);
  });

  it('defaults to eight competitors and inherits catalog best_of', () => {
    const options = { ...input, populationSize: undefined, generations: 1, draft: { ...draft, best_of: undefined } };
    expect(estimateIslandWork(options)).toEqual({ mainSeries: 28, maxSeries: 112, maxTicks: 560 });
    expect(runIsland(options)).toEqual(runIsland({ ...options, populationSize: 8, mutationProbability: 0.2 }));
  });

  it('rejects invalid effective stats even when the skill is free', () => {
    expect(() => runIsland({ ...input, draft: { ...draft, ...star('broken') } }))
      .toThrow(/Unreachable/);
  });

  it.each<Partial<IslandInput>>([
    { populationSize: 1 }, { populationSize: 2.5 }, { generations: 0 }, { seed: -1 }, { islandId: -1 },
    { mutationProbability: NaN }, { mutationProbability: 1.01 }, { mutationProbability: -0.1 },
    { draft: { ...draft, best_of: 2 } }, { draft: { ...draft, points: 0 } },
  ])('rejects invalid settings %j before simulation', invalid => {
    expect(() => runIsland({ ...input, ...invalid })).toThrow();
  });
});
