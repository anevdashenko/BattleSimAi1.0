import { expect, it } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { readLevel } from '@App/config/content/levels';
import type { Result } from '@App/config/content/schema';
import { runTournament, selectPlayerMainMatches } from '@App/services/TournamentService';
import { processTournament } from '@App/workers/processTournament';
import { ReplayCursor } from '@App/services/ReplayCursor';
import { initializeRound } from '@App/ecs/features/round/initializeRound';
import type { BattleRow } from '@App/ecs/features/round/events';
import { stepCombat } from '@App/ecs/tick';
import { createRng, hashString } from '@Infrastructure/random/rng';

function unwrap<T>(result: Result<T>) {
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.value;
}

const active = (id: string) => ({ components: [
  { component_id: 'Cooldown', params: { ms: 100 } },
  { component_id: 'Effects', params: { ids: [id] } },
] });
const seed = 1601;
const catalog = unwrap(readCatalog({
  game: { best_of: 5, max_ticks: 4, tick_ms: 100,
    unit: { max_hp: 24, base_stats: { DamageMin: 8, DamageMax: 10, CritChance: 0.25, CritMultiplier: 2 } } },
  skills: {
    strike: active('hit'), mend: active('restore'),
    drain: { components: [{ component_id: 'StatModifier', params: { modifiers: { LifestealPercent: 0.2 } } }] },
  },
  effects: {
    hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] },
    restore: { target: 'self', components: [{ component_id: 'HealEffect', params: { amount: 3 } }] },
  },
}));

function fixture(timeout: boolean) {
  // Give the mandatory root the passive effect in the all-timeout regression.
  const fixtureCatalog = timeout ? { ...catalog, skills: { ...catalog.skills, strike: catalog.skills.drain } } : catalog;
  const opponents = timeout ? Array.from({ length: 9 }, () => ['strike']) : [['strike'], ['strike', 'mend']];
  const level = unwrap(readLevel({
    id: 1, participants: opponents.length + 1, opponents, points: 2, best_of: timeout ? undefined : 3,
    root: 'strike', nodes: Object.keys(catalog.skills).map((id, x) => ({ id, x, y: 0 })),
    edges: [['strike', 'drain'], ['strike', 'mend']],
  }, fixtureCatalog, 1));
  return { catalog: fixtureCatalog, level, playerSkillIds: timeout ? ['strike'] : ['strike', 'drain'], attemptSeed: seed };
}

it.each([false, true])('catalog v1 / seed 1601 / timeout %s', timeout => {
  const input = fixture(timeout);
  const report = runTournament(input);
  let worker: unknown;
  processTournament({ jobId: 1, type: 'run', input: structuredClone(input) }, reply => {
    if (reply.type === 'success') worker = structuredClone(reply.report);
  });
  expect(worker).toEqual(report);
  const compact = runTournament({ ...input, mode: 'summary' });
  expect(compact.standings).toEqual(report.standings);
  expect(compact.resolution).toEqual(report.resolution);
  expect(compact.matches.map(m => m.outcome)).toEqual(report.matches.map(m => m.outcome));
  const rounds = report.matches.flatMap(m => m.rounds);
  if (timeout) {
    expect(input.level.best_of).toBe(5);
    expect(selectPlayerMainMatches(report)).toHaveLength(9);
    expect(report.matches).toHaveLength(180);
    expect(rounds).toHaveLength(900);
    expect(report.standings.every(s => s.points === 0)).toBe(true);
    expect(report.resolution.at(-1)).toMatchObject({ kind: 'lot', permutation: report.standings.map(s => s.id) });
  } else {
    expect(input.level.best_of).toBe(3);
    const keys = rounds.flatMap(r => r.rows.map(row => row.messageKey));
    expect(keys).toEqual(expect.arrayContaining(['heal', 'lifesteal', 'critical', 'ko']));
  }
  for (const round of rounds) {
    const cursor = new ReplayCursor(round);
    cursor.advance(10000);
    expect(cursor.hp).toEqual(round.finalHp);
    expect(cursor.outcome).toEqual(round.outcome);
    if (timeout) expect(cursor.elapsed).toBe(400);
  }
  expect(hashString(JSON.stringify(report))).toBe(timeout ? 3301811640 : 228649340);
});

it('expires a one-tick ECS modifier in the v1 fixture', () => {
  const { world } = initializeRound({ participantId: 'a', skillIds: ['strike'] },
    { participantId: 'b', skillIds: ['mend'] }, catalog, seed);
  world.add({ ComponentEntityId: { id: 'temporary' }, ComponentTargetId: 'left', ComponentRemainingTicks: 1,
    ComponentStatModifier: { operation: 'Additive', modifiers: { BonusDamage: 2 } } });
  const rows: BattleRow[] = [];
  stepCombat(world, catalog, createRng(seed), rows);
  expect(rows.some(row => row.messageKey === 'expired')).toBe(true);
  expect(world.with('ComponentRemainingTicks').size).toBe(0);
});
