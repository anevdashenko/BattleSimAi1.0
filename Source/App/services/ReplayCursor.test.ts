import { describe, expect, it } from 'vitest';
import { ReplayCursor, type ReplayRound } from '@App/services/ReplayCursor';

const baseStats = {
  DamageMin: 5, DamageMax: 5, CritChance: 1, CritMultiplier: 3,
  BonusDamage: 0, DamageMultiplier: 1, LifestealPercent: 0,
  MaxHealth: 10, BonusHealth: 0, HealthPercent: 0,
  BleedChance: 1, BleedPercent: 0.3, BleedDurationTicks: 30, BleedIntervalTicks: 5,
  ShieldMax: 0, ShieldRegenPerTick: 0, ShieldRechargeTicks: 0, CooldownMultiplier: 1,
};
const unit = { hp: 10, maxHp: 10, baseStats, skillIds: ['strike'], effects: [] };
const hit = {
  tick: 2, timeMs: 200, kind: 'damage', amount: 10, confirmed: 15, roll: 5, critical: true,
  messageKey: 'critical', hpAfter: 0, skillId: 'strike',
} as const;
const round: ReplayRound = {
  initialUnits: [
    { ...unit, id: 'left', participantId: 'ai-1' },
    { ...unit, id: 'right', participantId: 'player' },
  ],
  seed: 1, ticks: 2, outcome: { kind: 'doubleLoss', reason: 'doubleKO' },
  reason: 'doubleKO', finalHp: { left: 0, right: 0 },
  rows: [
    { tick: 1, timeMs: 100, sequence: 0, kind: 'cast', sourceId: 'left', skillId: 'left:skill:strike', messageKey: 'cast' },
    { ...hit, sequence: 1, sourceId: 'left', targetId: 'right' },
    { ...hit, sequence: 2, sourceId: 'right', targetId: 'left' },
    { sequence: 3, tick: 2, timeMs: 200, kind: 'end', messageKey: 'doubleKO' },
  ],
};

describe('ReplayCursor', () => {
  it('rewinds simultaneous hits and restores the log window without the outcome row', () => {
    const cursor = new ReplayCursor(round);
    expect(cursor.seek(200, 2)).toEqual(round.rows.slice(1, 3));
    expect(cursor.hp).toEqual(round.finalHp);
    expect(cursor.seek(100, 2)).toEqual([round.rows[0]]);
    expect(cursor.outcome).toBeUndefined();
    expect(cursor.hp).toEqual({ left: 10, right: 10 });
    expect(cursor.seek(0, 2)).toEqual([]);
    expect(cursor.seek(300, 2)).toEqual(round.rows.slice(1, 3));
    expect(cursor.outcome).toEqual(round.outcome);
  });

  it('consumes every row once including simultaneous lethal hits across different frame sizes', () => {
    for (const frames of [[99, 1, 0, 99, 1], [8000]]) {
      const cursor = new ReplayCursor(round);
      expect(cursor.hp).toEqual({ left: 10, right: 10 });
      expect(frames.flatMap(ms => cursor.advance(ms))).toEqual(round.rows);
      expect(cursor.advance(500)).toEqual([]);
      expect(cursor.elapsed).toBe(200);
      expect(cursor.hp).toEqual(round.finalHp);
      expect(cursor.outcome).toEqual(round.outcome);
      expect(cursor.message(round.rows[1])).toBe('player takes 10.0 critical damage');
    }
  });

  it('waits for the terminal timestamp even with no previous events', () => {
    const cursor = new ReplayCursor({
      ...round, reason: 'timeout', outcome: { kind: 'doubleLoss', reason: 'timeout' },
      finalHp: { left: 10, right: 10 },
      rows: [{ sequence: 0, tick: 2, timeMs: 200, kind: 'end', messageKey: 'timeout' }],
    });
    expect(cursor.advance(199)).toEqual([]);
    expect(cursor.outcome).toBeUndefined();
    expect(cursor.advance(1)).toHaveLength(1);
    expect(cursor.outcome?.reason).toBe('timeout');
    expect(cursor.hp).toEqual({ left: 10, right: 10 });
  });

  it('uses recorded HP for healing and strips internal modifier IDs', () => {
    const cursor = new ReplayCursor({ ...round, rows: [
      { tick: 1, timeMs: 100, sequence: 0, kind: 'modifier', targetId: 'left',
        modifierId: 'left:modifier:drain', messageKey: 'applied' },
      { tick: 1, timeMs: 100, sequence: 1, kind: 'heal', messageKey: 'lifesteal', sourceId: 'left',
        skillId: 'drain', targetId: 'left', requested: 5, amount: 1, hpAfter: 10 },
      ...round.rows.slice(1).map(row => ({ ...row, sequence: row.sequence + 1 })),
    ], initialUnits: [{ ...round.initialUnits[0], hp: 9 }, round.initialUnits[1]] });
    expect(cursor.advance(100).map(row => cursor.message(row))).toEqual(['ai-1 drain applied', 'ai-1 +1.0 lifesteal']);
    expect(cursor.hp.left).toBe(10);
  });

  it('rounds displayed amounts to a single decimal place', () => {
    const cursor = new ReplayCursor(round);
    const row = { ...hit, sequence: 4, sourceId: 'left', targetId: 'right' };
    expect(cursor.message({ ...row, amount: 7.56, critical: false, messageKey: 'damage' }))
      .toBe('player takes 7.6 damage');
    expect(cursor.message({ ...row, sequence: 5, kind: 'dot', messageKey: 'bleed', amount: 0.25 }))
      .toBe('player bleeds 0.3');
  });
});
