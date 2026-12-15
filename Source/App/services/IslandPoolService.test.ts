import { describe, expect, it, vi } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { collectCandidates, selectOpponents } from '@App/generator/opponents';
import { genomeKey, replaceChildren } from '@App/generator/population';
import { IslandPoolService, type PoolInput } from '@App/services/IslandPoolService';
import { createIslandProcessor } from '@App/workers/processIsland';
import type { IslandReply, IslandRequest } from '@App/workers/islandProtocol';

const passive = { components: [{ component_id: 'StatModifier', params: { modifiers: { BonusDamage: 0 } } }] };
const catalog = readCatalog({
  game: { max_ticks: 1, tick_ms: 100, unit: { max_hp: 10, base_stats: { DamageMin: 10, DamageMax: 10 } } },
  skills: {
    strike: passive, a: passive, b: passive, c: passive, d: passive, e: passive,
    hit: { components: [
      { component_id: 'Cooldown', params: { ms: 100 } },
      { component_id: 'Effects', params: { ids: ['hit'] } },
    ] },
  },
  effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
});
if (!catalog.ok) throw new Error(JSON.stringify(catalog.issues));
const skills = Object.keys(catalog.value.skills);
const nodes = skills.map((id, x) => ({ id, x, y: 0 }));
const draft = { id: 3, participants: 3, points: 1, best_of: 1, root: 'strike' as const, nodes,
  edges: skills.slice(1).map(id => ['strike', id]) };
const input: PoolInput = {
  draft, catalog: catalog.value, islands: 3, generations: 3, populationSize: 4, masterSeed: 98, migrationRate: 0.5,
};

class FakeWorker extends EventTarget {
  requests: IslandRequest[] = [];
  replies: IslandReply[] = [];
  terminate = vi.fn();
  process = createIslandProcessor(reply => this.replies.push(structuredClone(reply)));
  postMessage(message: IslandRequest) {
    this.requests.push(message);
    this.process(structuredClone(message));
  }
  deliver(data: unknown = this.replies.shift()) {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

function setup() {
  const workers: FakeWorker[] = [];
  const service = new IslandPoolService(() => {
    const worker = new FakeWorker();
    workers.push(worker);
    return worker;
  });
  function flush(reverse = false) {
    const order = reverse ? [...workers].reverse() : workers;
    for (let i = 0; i < 50; i++) {
      const worker = order.find(w => w.replies.length);
      if (!worker) return;
      worker.deliver();
    }
    throw new Error('Unbounded worker exchange');
  }
  return { workers, service, flush };
}

describe('island coordination', () => {
  it('keeps ring migration and boss selection independent of delivery order', async () => {
    async function generate(reverse: boolean) {
      const { service, workers, flush } = setup();
      const onProgress = vi.fn();
      const task = service.run(input, { onProgress });
      const first = workers.map(w => w.replies[0]);
      flush(reverse);
      const result = await task;
      expect(result.type).toBe('success');
      expect(onProgress).toHaveBeenCalledTimes(9);
      expect(service.progress.size).toBe(3);
      workers.forEach((worker, id) => {
        expect(worker.terminate).toHaveBeenCalledTimes(1);
        expect(worker.requests.filter(r => r.type === 'resume')).toHaveLength(2);
        const previous = first[(id + 2) % 3];
        if (previous.type !== 'progress') throw new Error('Expected progress');
        expect(previous.finalists).toHaveLength(1);
        expect(worker.requests[1]).toMatchObject({ generation: 1, migrants: [previous.finalists[0].skillIds] });
      });
      const comparison = workers[0].requests.at(-1)!;
      if (comparison.type !== 'compare' || result.type !== 'success') throw new Error('Expected comparison');
      expect(new Set(comparison.builds.map(genomeKey)).size).toBe(comparison.builds.length);
      expect(comparison.builds).toContainEqual(['strike', 'hit']);
      expect(result.level.opponents[0]).toEqual(['strike', 'hit']);
      expect(result.level).toEqual({ ...draft, opponents: result.selected.map(s => s.skillIds) });
      return result;
    }
    expect(await generate(false)).toEqual(await generate(true));
  });

  it.each([[1, 1], [3, 0], [3, 0.01]])('runs %i islands at rate %f without barriers', async (islands, migrationRate) => {
    const { service, workers, flush } = setup();
    const task = service.run({ ...input, islands, migrationRate, draft: { ...draft, participants: 2, nodes: nodes.slice(0, 1), edges: [] } });
    expect(workers[0].replies).toHaveLength(3);
    flush();
    const result = await task;
    if (result.type !== 'success') throw new Error('Expected sole candidate');
    expect(result.selected[0].origins.map(o => o.islandId)).toEqual(workers.map((_, i) => i));
    for (const worker of workers) {
      expect(worker.requests).toHaveLength(1);
      expect(worker.terminate).toHaveBeenCalledOnce();
    }
  });

  it('repeats only after exhausting the legal builds', async () => {
    const { service, workers, flush } = setup();
    const task = service.run({ ...input, draft: { ...draft, nodes: nodes.slice(0, 1), edges: [] } });
    flush();
    const result = await task;
    expect(result).toMatchObject({ type: 'success', level: { opponents: [['strike'], ['strike']] } });
    workers.forEach(w => expect(w.terminate).toHaveBeenCalledOnce());
  });

  it('ignores stale IDs and terminates the whole pool during a barrier', async () => {
    const { service, workers, flush } = setup();
    const controller = new AbortController();
    const task = service.run(input, { signal: controller.signal });
    workers[0].deliver({ jobId: 99 });
    workers[0].deliver();
    expect(service.progress.size).toBe(1);
    controller.abort();
    await expect(task).rejects.toMatchObject({ name: 'AbortError' });
    flush();
    expect(service.progress.size).toBe(1);
    for (const w of workers) {
      expect(w.requests).toHaveLength(1);
      expect(w.terminate).toHaveBeenCalledOnce();
    }
  });

  it.each(['error', 'messageerror', 'malformed', 'failure'])('disposes all workers on %s', async fault => {
    const { service, workers } = setup();
    const task = service.run(input);
    if (fault === 'malformed') workers[1].deliver({ type: 'progress', jobId: 1, islandId: 1 });
    else if (fault === 'failure') workers[1].deliver({ type: fault, jobId: 1, islandId: 1, reason: 'failed' });
    else workers[1].dispatchEvent(new Event(fault));
    await expect(task).rejects.toThrow();
    workers.forEach(w => expect(w.terminate).toHaveBeenCalledOnce());
  });

  it('cancels the previous job and ignores its late comparison result', async () => {
    const { service, workers, flush } = setup();
    const first = service.run({ ...input, generations: 1 });
    workers.forEach(worker => worker.deliver());
    expect(workers[0].replies[0].type).toBe('ranking');
    const second = service.run({ ...input, generations: 1 });
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    flush();
    await expect(second).resolves.toMatchObject({ type: 'success' });
    expect([...service.progress.values()].map(row => row.jobId)).toEqual([2, 2, 2]);
    workers.forEach(worker => expect(worker.terminate).toHaveBeenCalledOnce());
  });

  it('terminates partially created pools when the worker factory fails', async () => {
    const worker = new FakeWorker();
    const service = new IslandPoolService(vi.fn<() => FakeWorker>(() => { throw new Error('Worker unavailable'); })
      .mockImplementationOnce(() => worker));
    await expect(service.run(input)).rejects.toThrow('Worker unavailable');
    expect(worker.terminate).toHaveBeenCalledOnce();
  });

  it('merges permutations without reordering the first representative', () => {
    const pools = [['b', 'a'], ['a', 'b']].map((skillIds, islandId) => [
      { islandId, rank: 1, skillIds, key: genomeKey(skillIds), winRate: 1 },
    ]);
    const candidates = collectCandidates(pools);
    expect(candidates.size).toBe(1);
    const [candidate] = candidates.values();
    expect(candidate.skillIds).toEqual(['b', 'a']);
    expect(candidate.origins.map(origin => origin.islandId)).toEqual([0, 1]);
  });

  it('rejects invalid input before spawning workers', async () => {
    const { service, workers } = setup();
    for (const invalid of [{ islands: 0 }, { migrationRate: 1.1 }, { masterSeed: -1 }, { generations: 0 }]) {
      await expect(service.run({ ...input, ...invalid })).rejects.toThrow();
    }
    expect(workers).toHaveLength(0);
  });

  it('protects the elite, replaces duplicates first and skips invalid or repeated migrants', () => {
    const children = [['strike', 'a'], ['strike', 'a'], ['strike', 'b'], ['strike', 'c']];
    replaceChildren(input, children, [0, 0, 6, 2], [['strike', 'a'], ['b', 'c'], ['unknown'], ['strike', 'd'], ['strike', 'd'], ['strike', 'e']]);
    expect(children).toEqual([['strike', 'a'], ['strike', 'd'], ['strike', 'e'], ['strike', 'c']]);
  });

  it('uses the final ranking and retains all origins', () => {
    const pools = [['a', 'b', 'c', 'd'], ['a', 'e'], ['a']].map((ids, islandId) =>
      ids.map((id, i) => ({ islandId, rank: i + 1, winRate: 0, key: genomeKey(['strike', id]), skillIds: ['strike', id] })));
    const result = selectOpponents({ ...input, draft: { ...draft, participants: 6 } },
      collectCandidates(pools), ['a', 'b', 'e', 'c', 'd'].map(id => genomeKey(['strike', id])));
    if (result.type !== 'success') throw new Error('Expected full selection');
    expect(result.level.opponents).toEqual([['strike', 'a'], ['strike', 'b'], ['strike', 'e'], ['strike', 'c'], ['strike', 'd']]);
    expect(result.selected[0].origins).toHaveLength(3);
  });
});
