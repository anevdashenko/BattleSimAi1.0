import { describe, expect, it } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { maxHealthSystem } from '@App/ecs/features/vitals/maxHealthSystem';
import { createWorld } from '@App/ecs/world';
import { scheduleCombat } from '@App/ecs/tick';

function unit(world: ReturnType<typeof createWorld>, stats: Record<string, number>, hp: number, max: number) {
  return world.add({
    ComponentEntityId: { id: 'u' },
    ComponentHealth: hp,
    ComponentMaxHealth: max,
    ComponentCurrentStats: { ...stats },
  });
}

describe('maxHealthSystem', () => {
  it('applies (MaxHealth + BonusHealth) × (1 + HealthPercent) every tick', () => {
    const world = createWorld();
    const u = unit(world, { MaxHealth: 100, BonusHealth: 25, HealthPercent: 0.5 }, 100, 100);
    maxHealthSystem(world);
    // (100 + 25) × 1.5 = 187.5 → 187, current HP tops up to the new cap.
    expect(u.ComponentMaxHealth).toBe(187);
    expect(u.ComponentHealth).toBe(187);
  });

  it('adds the growth delta to current HP instead of resetting it', () => {
    const world = createWorld();
    const u = unit(world, { MaxHealth: 150, BonusHealth: 0, HealthPercent: 0 }, 60, 100);
    maxHealthSystem(world);
    expect(u.ComponentMaxHealth).toBe(150);
    expect(u.ComponentHealth).toBe(110);
  });

  it('clamps current HP down when the cap shrinks', () => {
    const world = createWorld();
    const hurt = unit(world, { MaxHealth: 80, BonusHealth: 0, HealthPercent: 0 }, 90, 100);
    const healthy = unit(world, { MaxHealth: 80, BonusHealth: 0, HealthPercent: 0 }, 50, 100);
    maxHealthSystem(world);
    expect(hurt.ComponentMaxHealth).toBe(80);
    expect(hurt.ComponentHealth).toBe(80);
    expect(healthy.ComponentHealth).toBe(50);
  });

  it('leaves a damaged unit untouched while the cap stays the same', () => {
    const world = createWorld();
    const u = unit(world, { MaxHealth: 100, BonusHealth: 0, HealthPercent: 0 }, 42, 100);
    maxHealthSystem(world);
    expect(u.ComponentMaxHealth).toBe(100);
    expect(u.ComponentHealth).toBe(42);
  });

  it('never lets the cap drop below 1', () => {
    const world = createWorld();
    const u = unit(world, { MaxHealth: 100, BonusHealth: -150, HealthPercent: -0.5 }, 10, 100);
    maxHealthSystem(world);
    expect(u.ComponentMaxHealth).toBe(1);
    expect(u.ComponentHealth).toBe(1);
  });

  it('raises the cap on the first round tick when the stat exceeds unit.max_hp', () => {
    const parsed = readCatalog({
      game: { max_ticks: 2, tick_ms: 100,
        unit: { max_hp: 50, base_stats: { DamageMin: 0, DamageMax: 0, CritChance: 0, CritMultiplier: 1, MaxHealth: 200 } } },
      effects: {},
      skills: {},
    });
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    const catalog = parsed.value;
    const world = createWorld();
    world.add({
      ComponentEntityId: { id: 'clock' },
      ComponentTick: 0,
      ComponentTickLimit: catalog.game.max_ticks,
      ComponentSeed: 1,
      ComponentNextSequence: 0,
      ComponentNextEventSequence: 0,
    });
    world.add({
      ComponentEntityId: { id: 'u' },
      ComponentHealth: catalog.game.unit.max_hp,
      ComponentMaxHealth: catalog.game.unit.max_hp,
      ComponentBaseStats: { ...catalog.game.unit.base_stats },
      ComponentCurrentStats: { ...catalog.game.unit.base_stats },
      ComponentEffects: { ids: [] },
    });
    const u = world.with('ComponentHealth', 'ComponentMaxHealth').first!;
    expect(u.ComponentMaxHealth).toBe(50);
    // The tick pipeline recomputes stats first, then tops HP up to the new cap.
    scheduleCombat(world, catalog);
    expect(u.ComponentMaxHealth).toBe(200);
    expect(u.ComponentHealth).toBe(200);
  });
});
