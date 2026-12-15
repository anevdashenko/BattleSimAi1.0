import { describe, expect, it } from 'vitest';
import { createWorld, type GameWorld } from '@App/ecs/world';
import { eventCleanup } from '@App/ecs/tick';
import { cooldownSystem } from './cooldownSystem';

function setup(ticks = 10, stats: Record<string, number> = {}) {
  const world = createWorld();
  world.add({ ComponentEntityId: { id: 'u' }, ComponentCurrentStats: { ...stats } });
  const skill = world.add({
    ComponentEntityId: { id: 'u:skill:s' },
    ComponentParentId: 'u',
    ComponentCooldown: { elapsedTicks: 0, ticks },
  });
  return { world, skill };
}

function run(world: GameWorld, times: number, onTick?: (n: number) => void) {
  for (let n = 1; n <= times; n++) {
    cooldownSystem(world);
    onTick?.(n);
    eventCleanup(world);
  }
}

describe('cooldownSystem', () => {
  it('fires on the base tick count without a multiplier', () => {
    const { world, skill } = setup(10);
    run(world, 9, n => expect(skill.EventActivated, `tick ${n}`).toBeUndefined());
    cooldownSystem(world);
    expect(skill.EventActivated).toBeDefined();
    expect(skill.ComponentCooldown!.elapsedTicks).toBe(0);
  });

  it('scales the limit by the owner CooldownMultiplier', () => {
    const { world, skill } = setup(10, { CooldownMultiplier: 0.9 });
    run(world, 8, n => expect(skill.EventActivated, `tick ${n}`).toBeUndefined());
    cooldownSystem(world);
    // ceil(10 × 0.9) = 9 real ticks.
    expect(skill.EventActivated).toBeDefined();
  });

  it('never lets the scaled limit drop below one tick', () => {
    const { world, skill } = setup(1, { CooldownMultiplier: 0.1 });
    run(world, 3, () => expect(skill.EventActivated).toBeDefined());
    expect(skill.ComponentCooldown!.elapsedTicks).toBe(0);
  });

  it('treats a missing owner as the default multiplier', () => {
    const { world, skill } = setup(4);
    const stray = world.add({
      ComponentEntityId: { id: 'stray' },
      ComponentParentId: 'ghost',
      ComponentCooldown: { elapsedTicks: 0, ticks: 4 },
    });
    run(world, 3, () => {
      expect(skill.EventActivated).toBeUndefined();
      expect(stray.EventActivated).toBeUndefined();
    });
    cooldownSystem(world);
    expect(skill.EventActivated).toBeDefined();
    expect(stray.EventActivated).toBeDefined();
  });

  it('skips destroyed skills and re-arms after the activation flag is consumed', () => {
    const { world, skill } = setup(2);
    world.addComponent(skill, 'TagDestroyed', true);
    run(world, 3, () => expect(skill.EventActivated).toBeUndefined());
    world.removeComponent(skill, 'TagDestroyed');
    cooldownSystem(world);
    expect(skill.EventActivated).toBeUndefined();
    cooldownSystem(world);
    expect(skill.EventActivated).toBeDefined();
  });
});
