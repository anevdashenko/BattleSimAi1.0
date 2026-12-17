import type { ComponentConfirmedDamage } from '@App/ecs/features/effects/components';
import type { ComponentRoundOutcome } from '@App/ecs/features/round/components';
import type { Entity, GameWorld } from '@App/ecs/world';

type Order = { tick: number; sequence: number };
type Cast = { sourceId: string; skillId: string };
type Change = Cast & { targetId: string; amount: number; hpAfter: number };
type Damage = Change & ComponentConfirmedDamage & { kind: 'damage'; messageKey: 'damage' | 'critical' };
type Other =
  | (Cast & { kind: 'form'; messageKey: 'triggered' })
  | { kind: 'capacity'; messageKey: 'maxHp'; targetId: string; hpAfter: number; maxHp: number }
  | (Cast & { kind: 'cast'; messageKey: 'cast' })
  | (Change & ComponentConfirmedDamage & { kind: 'dot'; messageKey: 'bleed' })
  | (Change & { kind: 'shield'; messageKey: 'shield' })
  | (Change & { kind: 'heal'; messageKey: 'heal' | 'lifesteal'; requested: number })
  | { kind: 'modifier'; messageKey: 'applied' | 'expired'; targetId: string; modifierId: string; skillId?: string }
  | { kind: 'end'; messageKey: ComponentRoundOutcome['reason']; winnerId?: string };

export type EventDamageApplied = Order & Damage;
export type EventCombat = Order & Other;
export type BattleRow = Readonly<(EventCombat | EventDamageApplied) & { timeMs: number }>;

export function emitCombat(world: GameWorld, event: Damage | Other, carrier?: Entity) {
  const clock = world.with('ComponentTick', 'ComponentNextEventSequence').first;
  if (!clock) throw new Error('Missing combat clock');
  const order = { tick: clock.ComponentTick, sequence: clock.ComponentNextEventSequence++ };
  const entity = carrier ?? world.add({ TagDestroyed: true });
  if (event.kind === 'damage') {
    world.addComponent(entity, 'EventDamageApplied', { ...order, ...event });
  } else {
    world.addComponent(entity, 'EventCombat', { ...order, ...event });
  }
}

/** Spent payloads still carry events until finishTick. */
export function collectEventsSystem(world: GameWorld, tickMs: number, rows: BattleRow[]) {
  const events: (EventDamageApplied | EventCombat)[] = [];
  for (const entity of world.with('EventCombat')) events.push(entity.EventCombat);
  for (const entity of world.with('EventDamageApplied')) events.push(entity.EventDamageApplied);
  events.sort((a, b) => a.sequence - b.sequence);
  for (const event of events) rows.push(Object.freeze({ ...event, timeMs: event.tick * tickMs }));
}
