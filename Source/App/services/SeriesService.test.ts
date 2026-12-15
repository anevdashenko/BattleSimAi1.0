import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { prepareUnit } from '@App/ecs/features/round/prepareUnit';
import { scoreRoundSystem } from '@App/ecs/features/series/scoreRoundSystem';
import { createWorld } from '@App/ecs/world';
import { finishTick } from '@App/ecs/tick';
import * as combat from '@App/services/CombatService';
import { runSeries } from '@App/services/SeriesService';
import { createAttemptSeed } from '@App/services/browserAttemptSeed';
import { hashString } from '@Infrastructure/random/rng';

const parsed = readCatalog({
  game: {
    max_ticks: 2, tick_ms: 100,
    unit: { max_hp: 100, base_stats: { DamageMin: 5, DamageMax: 15, CritChance: 0.3, CritMultiplier: 2 } },
  },
  skills: {
    strike: { components: [
      { component_id: 'Cooldown', params: { ms: 100 } },
      { component_id: 'Effects', params: { ids: ['hit'] } },
    ] },
    passive: { components: [{ component_id: 'StatModifier', params: { modifiers: { BonusDamage: 1 } } }] },
  },
  effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
});
if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
const catalog = parsed.value;
const left = prepareUnit('a', ['strike'], catalog);
const right = prepareUnit('b', ['strike'], catalog);
const input = { catalog, left, right, attemptSeed: 0 };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('best-of series', () => {
  it.each([
    ['a-b-a', 5, 5, 2, 1, 'a'],
    ['aaabb', 5, 3, 3, 0, 'a'],
    ['ababa', 5, 5, 3, 2, 'a'],
    ['b', 1, 1, 0, 1, 'b'],
    ['-----', 5, 5, 0, 0, null],
    ['a-a--', 5, 5, 2, 0, 'a'],
    ['b-a-b', 5, 5, 1, 2, 'b'],
    ['a-bab', 5, 5, 2, 2, null],
    ['bbb', 5, 3, 0, 3, 'b'],
  ] as const)('scores %s in best of %i', (script, bestOf, played, a, b, winner) => {
    const base = combat.runRound({ left, right, catalog, seed: 1 });
    const runner = vi.spyOn(combat, 'runRound');
    for (const id of script) {
      runner.mockReturnValueOnce(id === '-'
        ? { ...base, reason: 'timeout', outcome: { kind: 'doubleLoss', reason: 'timeout' } }
        : { ...base, reason: 'ko', outcome: { kind: 'winner', winnerId: id, reason: 'ko' } });
    }
    const result = runSeries({ ...input, bestOf });
    expect(result.score).toEqual({ left: a, right: b });
    expect(result.outcome).toEqual(winner ? { kind: 'winner', winnerId: winner } : { kind: 'doubleLoss' });
    expect(runner).toHaveBeenCalledTimes(played);
    expect(result.roundsPlayed).toBe(played);
    expect(result.rounds).toHaveLength(played);
  });

  it('uses independent seeded worlds and canonical sides across unrelated matches', () => {
    const report = runSeries(input);
    expect(report.bestOf).toBe(5);
    expect(report.participantIds).toEqual(['a', 'b']);
    report.rounds.forEach((round, index) => {
      const seed = hashString(JSON.stringify([0, 'main', null, 0, ['a', 'b'], index]));
      expect(round).toEqual(combat.runRound({ left, right, catalog, seed }));
      expect(round.initialUnits.map(u => u.hp)).toEqual([100, 100]);
      expect(round.rows[0].sequence).toBe(0);
    });
    const other = runSeries({ ...input, attemptSeed: 0xffffffff });
    expect(other.rounds[0].seed).not.toBe(report.rounds[0].seed);
    expect(runSeries({ ...input, left: right, right: left })).toEqual(report);
    const { rounds, ...metadata } = report;
    expect(rounds.length).toBeGreaterThan(0);
    expect(runSeries({ ...input, mode: 'summary' })).toEqual({ ...metadata, mode: 'summary' });
  });

  it('separates playoff groups, passes and main matches for the same pair', () => {
    const playoff = (groupId: string, pass: number) => runSeries({
      ...input, match: { phase: 'playoff', groupId, pass },
    });
    const reports = [runSeries(input), playoff('a:b', 1), playoff('a:b', 2), playoff('c', 1)];
    expect(new Set(reports.map(r => r.matchId)).size).toBe(4);
    expect(new Set(reports.map(r => r.rounds[0].seed)).size).toBe(4);
  });

  it('runs five real passive timeouts with no winner', () => {
    const report = runSeries({
      ...input, left: prepareUnit('a', ['passive'], catalog), right: prepareUnit('b', ['passive'], catalog),
    });
    expect(report.rounds.map(r => r.reason)).toEqual(Array(5).fill('timeout'));
    expect(report.score).toEqual({ left: 0, right: 0 });
    expect(report.outcome).toEqual({ kind: 'doubleLoss' });
  });

  it('consumes an ECS event exactly once', () => {
    const world = createWorld();
    const series = world.add({
      ComponentBestOf: 3, ComponentRoundsPlayed: 0, ComponentPairIds: ['a', 'b'],
      ComponentSeriesScore: { left: 0, right: 0 },
      EventRoundCompleted: { index: 0, outcome: { kind: 'winner', winnerId: 'b', reason: 'ko' } },
    });
    scoreRoundSystem(world);
    scoreRoundSystem(world);
    finishTick(world);
    expect(series.EventRoundCompleted).toBeUndefined();
    expect(series.ComponentRoundsPlayed).toBe(1);
    expect(series.ComponentSeriesScore).toEqual({ left: 0, right: 1 });
  });

  it('rejects invalid limits, seeds, playoff metadata and self matches', () => {
    for (const bestOf of [0, -1, 1.5, 2, Infinity]) expect(() => runSeries({ ...input, bestOf })).toThrow();
    expect(() => runSeries({ ...input, attemptSeed: 2 ** 32 })).toThrow();
    expect(() => runSeries({ ...input, right: left })).toThrow();
    expect(() => runSeries({ ...input, match: { phase: 'playoff', groupId: 'g', pass: 0 } })).toThrow();
  });

  it('draws a fresh unsigned seed at the browser boundary on retry', () => {
    const draws = [0, 0xffffffff];
    const getRandomValues = vi.fn((buffer: Uint32Array) => buffer.fill(draws.shift()!));
    vi.stubGlobal('crypto', { getRandomValues });
    expect(createAttemptSeed(0)).toBe(0xffffffff);
    expect(getRandomValues).toHaveBeenCalledTimes(2);
  });
});
