import { allocateEffectIdentity } from '@App/ecs/features/round/blueprints';
import type { GameWorld } from '@App/ecs/world';

/**
 * Advances living bleed instances and spawns a pre-rolled DoT hit when an interval elapses.
 * Pre-seeded `ComponentConfirmedDamage` keeps `calculateDamageSystem` from rolling again,
 * so periodic damage consumes no RNG and never triggers bleed or lifesteal.
 */
export function bleedSystem(world: GameWorld): void {
  const dots = [...world.with('ComponentDamageOverTime', 'ComponentSourceId', 'ComponentTargetId',
    'ComponentOriginSkillId', 'ComponentSequence').without('TagDestroyed')];
  dots.sort((a, b) => a.ComponentSequence - b.ComponentSequence);
  for (const dot of dots) {
    const period = dot.ComponentDamageOverTime;
    if (--period.nextTickTicks <= 0) {
      period.nextTickTicks = period.intervalTicks;
      world.add({
        ...allocateEffectIdentity(world),
        ComponentSourceId: dot.ComponentSourceId,
        ComponentTargetId: dot.ComponentTargetId,
        ComponentOriginSkillId: dot.ComponentOriginSkillId,
        ComponentDamageEffect: {},
        ComponentConfirmedDamage: { confirmed: period.amount, roll: period.amount, critical: false },
        TagDamageOverTime: true,
      });
    }
    if (--period.remainingTicks <= 0) world.addComponent(dot, 'TagDestroyed', true);
  }
}
