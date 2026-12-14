import { describe, expect, it, vi } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { initializeRound } from '@App/ecs/features/round/initializeRound';
import { prepareUnit } from '@App/ecs/features/round/prepareUnit';
import type { BattleRow } from '@App/ecs/features/round/events';
import { GAME_EVENT_KEYS, stepCombat } from '@App/ecs/tick';
import { createRng } from '@Infrastructure/random/rng';
import { runRound } from '@App/services/CombatService';

function active(ms: number, ...ids: string[]) {
  return { components: [
    { component_id: 'Cooldown', params: { ms } },
    { component_id: 'Effects', params: { ids } },
  ] };
}

function passive(modifiers: Record<string, number>) {
  return { components: [{ component_id: 'StatModifier', params: { modifiers } }] };
}

function fixture(left: string[], right: string[], options: {
  hp?: number; ticks?: number; stats?: Record<string, number>;
} = {}) {
  const result = readCatalog({
    game: {
      tick_ms: 100, max_ticks: options.ticks ?? 1,
      unit: { max_hp: options.hp ?? 100, base_stats: { DamageMin: 10, DamageMax: 10, ...options.stats } },
    },
    skills: {
      strike: active(100, 'hit'), slow: active(200, 'hit'), twice: active(100, 'hit', 'hit'),
      mend: active(100, 'restore'), drain: passive({ LifestealPercent: 0.2 }),
      boost: passive({ BonusDamage: 5, DamageMultiplier: 1 }),
    },
    effects: {
      hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] },
      restore: { target: 'self', components: [{ component_id: 'HealEffect', params: { amount: 20 } }] },
    },
  });
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  const catalog = result.value;
  return {
    left: prepareUnit('player', left, catalog), right: prepareUnit('cpu', right, catalog),
    catalog, seed: 123,
  };
}

describe('round resolution', () => {
  it('resolves simultaneous damage before healing and credits confirmed damage', () => {
    const report = runRound(fixture(['strike', 'boost', 'drain'], ['strike']));
    expect(report.finalHp).toEqual({ left: 96, right: 70 });
    expect(report.outcome).toEqual({ kind: 'winner', winnerId: 'player', reason: 'timeout' });
    expect(report.rows.filter(e => e.kind === 'damage')).toMatchObject([
      { confirmed: 10, amount: 10, critical: false }, { confirmed: 30, amount: 30, roll: 10 },
    ]);
    expect(report.rows.find(e => e.kind === 'heal')).toMatchObject({
      requested: 6, amount: 6, hpAfter: 96, messageKey: 'lifesteal',
    });
  });

  it('caps direct heals without recursion', () => {
    const report = runRound(fixture(['mend'], ['strike']));
    expect(report.rows.filter(e => e.kind === 'heal')).toMatchObject([
      { requested: 20, amount: 10, hpAfter: 100 },
    ]);
    expect(report.finalHp).toEqual({ left: 100, right: 100 });
  });

  it('records attempted healing at full HP and clamps negative damage to zero', () => {
    const report = runRound(fixture(['mend'], ['strike'], { stats: { BonusDamage: -12 } }));
    expect(report.rows.find(e => e.kind === 'damage')).toMatchObject({ confirmed: 0, amount: 0 });
    expect(report.rows.find(e => e.kind === 'heal')).toMatchObject({ requested: 20, amount: 0, hpAfter: 100 });
  });

  it('keeps overkill and actual HP loss separate even for repeated hits', () => {
    const report = runRound(fixture(['twice', 'boost', 'drain'], ['strike'], { hp: 15 }));
    const hits = report.rows.filter(e => e.kind === 'damage' && e.sourceId === 'left');
    expect(hits).toMatchObject([{ confirmed: 30, amount: 15 }, { confirmed: 30, amount: 0 }]);
    expect(report.rows.filter(e => e.kind === 'heal')).toMatchObject([
      { requested: 6, amount: 6 }, { requested: 6, amount: 4 },
    ]);
    expect(report.outcome).toEqual({ kind: 'winner', winnerId: 'player', reason: 'ko' });
  });

  it('discards all heals after mutual lethal hits and ends early', () => {
    const report = runRound(fixture(['strike', 'mend', 'drain'], ['strike', 'drain'], { hp: 10, ticks: 9 }));
    expect(report.ticks).toBe(1);
    expect(report.outcome).toEqual({ kind: 'doubleLoss', reason: 'doubleKO' });
    expect(report.finalHp).toEqual({ left: 0, right: 0 });
    expect(report.rows.some(e => e.kind === 'heal')).toBe(false);
  });

  it('prioritizes KO on the last tick and preserves fractional HP on timeout', () => {
    const lethal = runRound(fixture(['slow'], ['drain'], { hp: 10, ticks: 2 }));
    expect(lethal.reason).toBe('ko');
    expect(lethal.ticks).toBe(2);
    const partial = runRound(fixture(['strike'], ['drain'], { stats: { DamageMultiplier: 0.025 } }));
    expect(partial.finalHp.right).toBe(99.75);
    expect(partial.outcome).toMatchObject({ winnerId: 'player', reason: 'timeout' });
  });

  it('records passive modifiers once and emits a terminal event without casts', () => {
    const report = runRound(fixture(['drain'], ['boost'], { ticks: 3 }));
    expect(report.rows.map(e => e.kind)).toEqual(['modifier', 'modifier', 'end']);
    expect(report.rows.at(-1)).toMatchObject({ tick: 3, timeMs: 300, messageKey: 'timeout' });
    expect(report.outcome).toEqual({ kind: 'doubleLoss', reason: 'timeout' });
  });

  it.each([0, 1])('uses inclusive endpoints then rolls critical chance %i', CritChance => {
    const { left, right, catalog, seed } = fixture(['twice', 'boost'], ['drain'], {
      stats: { DamageMax: 12, CritChance, CritMultiplier: 1.5 },
    });
    const { world } = initializeRound(left, right, catalog, seed);
    const rng = createRng(seed);
    const roll = vi.spyOn(rng, 'nextInt').mockReturnValueOnce(10).mockReturnValueOnce(12);
    const rows: BattleRow[] = [];
    stepCombat(world, catalog, rng, rows);
    expect(roll).toHaveBeenCalledWith(10, 12);
    expect(rows.filter(e => e.kind === 'damage')).toMatchObject([
      { roll: 10, confirmed: CritChance ? 45 : 30, critical: !!CritChance },
      { roll: 12, confirmed: CritChance ? 51 : 34, critical: !!CritChance },
    ]);
  });

  it('cleans events, expired modifiers and payloads and prevents a second end', () => {
    const { left, right, catalog, seed } = fixture(['twice', 'drain'], ['mend']);
    const { world } = initializeRound(left, right, catalog, seed);
    const count = world.size;
    world.add({
      ComponentEntityId: { id: 'temporary' }, ComponentTargetId: 'left', ComponentRemainingTicks: 1,
      ComponentStatModifier: { operation: 'Additive', modifiers: { DamageMax: 1 } },
    });
    const rows: BattleRow[] = [];
    const rng = createRng(seed);
    stepCombat(world, catalog, rng, rows);
    expect(world.size).toBe(count);
    expect(world.with('ComponentSequence').size).toBe(0);
    for (const entity of world) {
      for (const key of GAME_EVENT_KEYS) expect(entity).not.toHaveProperty(key);
    }
    expect(rows.some(e => e.messageKey === 'expired')).toBe(true);
    expect(() => stepCombat(world, catalog, rng, rows)).toThrow(/finished/);
    expect(rows.filter(e => e.kind === 'end')).toHaveLength(1);
  });

  it('replays a seed exactly and returns the same result without event copies', () => {
    const input = fixture(['strike', 'drain'], ['strike', 'mend'], {
      ticks: 8, stats: { DamageMax: 15, CritChance: 0.4, CritMultiplier: 2 },
    });
    const full = runRound(input);
    expect(runRound(input)).toEqual(full);
    expect(runRound({ ...input, mode: 'summary' })).toEqual({ ...full, rows: [] });
    expect(full.rows.every((e, i) => e.sequence === i && e.timeMs === e.tick * 100
      && Object.isFrozen(e) && (!i || full.rows[i - 1].tick <= e.tick))).toBe(true);
  });
});
