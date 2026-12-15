import { describe, expect, it, vi } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { readLevel } from '@App/config/content/levels';
import { runTournament } from '@App/services/TournamentService';
import { TournamentSessionService } from '@App/services/TournamentSessionService';
import { processTournament } from '@App/workers/processTournament';
import type { RunMessage, WorkerReply } from '@App/workers/protocol';

function fixture() {
  const catalog = readCatalog({
    game: { max_ticks: 2, tick_ms: 100, unit: { max_hp: 100, base_stats: { DamageMin: 5, DamageMax: 10 } } },
    skills: {
      strike: { components: [{ component_id: 'StatModifier', params: { modifiers: { BonusDamage: 1 } } }] },
      attack: { components: [
        { component_id: 'Cooldown', params: { ms: 100 } },
        { component_id: 'Effects', params: { ids: ['hit'] } },
      ] },
    },
    effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
  });
  if (!catalog.ok) throw new Error(JSON.stringify(catalog.issues));
  const level = readLevel({
    id: 1, participants: 3, best_of: 1, points: 1,
    root: 'strike', nodes: [{ id: 'strike', x: 0, y: 0 }, { id: 'attack', x: 1, y: 0 }], edges: [['strike', 'attack']],
    opponents: [['strike'], ['strike']],
  }, catalog.value, 1);
  if (!level.ok) throw new Error(JSON.stringify(level.issues));
  return { catalog: catalog.value, level: level.value, playerSkillIds: ['strike', 'attack'], attemptSeed: 42 };
}

class FakeWorker extends EventTarget {
  postMessage = vi.fn<(message: RunMessage) => void>();
  terminate = vi.fn();
  reply(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }
}

function setup() {
  const worker = new FakeWorker();
  const added = vi.spyOn(worker, 'addEventListener');
  const removed = vi.spyOn(worker, 'removeEventListener');
  const session = new TournamentSessionService(() => worker);
  const input = fixture();
  const onProgress = vi.fn();
  const controller = new AbortController();
  const pending = session.run(input, { onProgress, signal: controller.signal });
  const request = worker.postMessage.mock.calls[0][0];
  const checkCleanup = () => {
    expect(worker.terminate).toHaveBeenCalledTimes(1);
    expect(added.mock.calls.map(([type]) => type)).toEqual(['message', 'error', 'messageerror']);
    expect(removed.mock.calls).toEqual(added.mock.calls);
  };
  return { worker, session, input, pending, request, onProgress, controller, checkCleanup };
}

describe('gameplay worker', () => {
  it('matches direct execution including event order and publishes progress at series boundaries', async () => {
    const { worker, request, session, pending, input, onProgress, checkCleanup } = setup();
    worker.reply({ type: 'failure', jobId: 99, reason: 'stale' });
    const replies: WorkerReply[] = [];
    processTournament(structuredClone(request), reply => {
      replies.push(reply);
      worker.reply(structuredClone(reply));
    });
    const report = await pending;
    expect(report).toEqual(runTournament(input));
    expect(session.report).toBe(report);
    expect(Object.isFrozen(report.matches[0].rounds[0].rows)).toBe(true);
    expect(replies.filter(r => r.type === 'success')).toHaveLength(1);
    expect(onProgress.mock.calls.map(([p]) => p)).toEqual([
      ...[1, 2, 3].map(completed => ({ phase: 'main', completed, total: 3 })),
      ...[1, 2, 3].map(pass => ({ phase: 'playoff', pass, completed: pass })),
    ]);
    checkCleanup();
    session.clear();
    expect(session.report).toBeUndefined();
  });

  it('keeps the previous seed across retry without retaining the report', async () => {
    const { session, input, pending } = setup();
    session.clear();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    const draws = [input.attemptSeed, input.attemptSeed + 1];
    vi.stubGlobal('crypto', { getRandomValues: (buffer: Uint32Array) => buffer.fill(draws.shift()!) });
    try {
      expect(session.nextSeed()).toBe(input.attemptSeed + 1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('terminates on abort and ignores late success', async () => {
    const { worker, controller, session, pending, input, checkCleanup } = setup();
    controller.abort();
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    worker.reply({ jobId: 1, type: 'success', report: runTournament(input) });
    expect(session.report).toBeUndefined();
    checkCleanup();
  });

  it('replaces an active job and clears a stored report on retry or exit', async () => {
    const { worker, session, pending, input } = setup();
    const next = session.run(input);
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    worker.reply({ jobId: 1, type: 'failure', reason: 'old' });
    worker.reply({ jobId: 2, type: 'success', report: runTournament(input) });
    expect(await next).toBe(session.report);
    const retry = session.run(input);
    expect(session.report).toBeUndefined();
    session.clear();
    await expect(retry).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.terminate).toHaveBeenCalledTimes(3);
  });

  it.each([null, {}, { jobId: 1, type: 'unexpected' }, { jobId: 1, type: 'success', report: {} },
    { jobId: 1, type: 'progress', progress: { phase: 'main', completed: 8, total: 3 } }])
  ('rejects malformed replies %j', async data => {
    const { worker, pending, checkCleanup } = setup();
    worker.reply(data);
    await expect(pending).rejects.toThrow(/Invalid/);
    checkCleanup();
  });

  it.each(['error', 'messageerror'])('handles %s', async type => {
    const { worker, pending, checkCleanup } = setup();
    worker.dispatchEvent(new Event(type));
    await expect(pending).rejects.toThrow();
    checkCleanup();
  });

  it('propagates the failing match ID and reason', async () => {
    const { request, worker, pending, checkCleanup } = setup();
    processTournament({ ...request, input: { ...request.input, attemptSeed: -1 } }, r => worker.reply(r));
    await expect(pending).rejects.toMatchObject({
      matchId: JSON.stringify([-1, 'main', null, 0, ['ai-1', 'player']]), message: expect.stringContaining('seed'),
    });
    checkCleanup();
  });

  it('skips creation on pre-abort and terminates if posting fails', async () => {
    const worker = new FakeWorker();
    const factory = vi.fn(() => worker);
    const session = new TournamentSessionService(factory);
    await expect(session.run(fixture(), { signal: AbortSignal.abort() })).rejects.toMatchObject({ name: 'AbortError' });
    expect(factory).not.toHaveBeenCalled();
    worker.postMessage.mockImplementation(() => { throw new Error('clone failed'); });
    await expect(session.run(fixture())).rejects.toThrow(/clone failed/);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });
});
