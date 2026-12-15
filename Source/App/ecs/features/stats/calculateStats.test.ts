import { describe, expect, it } from 'vitest';
import { calculateStats, clampStats } from './calculateStats';

describe('calculateStats', () => {
  it('supplies neutral defaults including the cooldown multiplier', () => {
    expect(calculateStats({ DamageMin: 8, DamageMax: 12 }, [])).toMatchObject({
      DamageMultiplier: 1, LifestealPercent: 0, MaxHealth: 100,
      CooldownMultiplier: 1, BleedIntervalTicks: 5, ShieldMax: 0,
    });
  });
});

describe('clampStats', () => {
  it('keeps chance stats inside 0..1', () => {
    expect(clampStats({ CritChance: 1.4, BleedChance: -0.2 })).toEqual({ CritChance: 1, BleedChance: 0 });
  });

  it('applies floors for ranges, shields, bleed timing and multipliers', () => {
    expect(clampStats({
      DamageMin: -3, DamageMax: -2, DamageMultiplier: -1, LifestealPercent: -0.5,
      BleedPercent: -0.1, BleedDurationTicks: -10, ShieldMax: -5, ShieldRegenPerTick: -1,
      ShieldRechargeTicks: -2, BleedIntervalTicks: 0, CritMultiplier: 0.4,
      MaxHealth: 0, CooldownMultiplier: 0,
    })).toEqual({
      DamageMin: 0, DamageMax: 0, DamageMultiplier: 0, LifestealPercent: 0,
      BleedPercent: 0, BleedDurationTicks: 0, ShieldMax: 0, ShieldRegenPerTick: 0,
      ShieldRechargeTicks: 0, BleedIntervalTicks: 1, CritMultiplier: 1,
      MaxHealth: 1, CooldownMultiplier: 0.1,
    });
  });

  it('keeps the damage range inside out after stacked modifiers', () => {
    expect(clampStats({ DamageMin: 14, DamageMax: 9 })).toEqual({ DamageMin: 9, DamageMax: 9 });
  });

  it('leaves legal values untouched', () => {
    const legal = {
      DamageMin: 8, DamageMax: 12, CritChance: 0.15, CritMultiplier: 1.5,
      BleedIntervalTicks: 5, MaxHealth: 75, CooldownMultiplier: 0.85,
    };
    expect(clampStats({ ...legal })).toEqual(legal);
  });
});
