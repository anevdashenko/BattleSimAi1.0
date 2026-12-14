# 03 — Schedule stats and casts

[Previous step](02-build-isolated-combat-worlds.md) · [Plan](README.md) · [Next step](04-resolve-effects-and-record-rounds.md)

Implement the first three phases of [battle design §3](../../battle_system.md) in ecs/features. Expose one stepCombat(world, catalog, rng) entry point in the model. Advance the clock before processing tick 1.

1. In recalculateStatsSystem reset each current dictionary from its base, dropping obsolete keys. Gather live ComponentStatModifier entities grouped by target for this tick. Sort by stable ID within each operation. Compute (base + sum of additions) × product of factors. Use defaults BonusDamage = 0, DamageMultiplier = 1 and LifestealPercent = 0. Reject undefined stat keys at import.
2. Store optional duration as remaining active ticks on ECS modifiers only. Keep JSON passive skills permanent. Apply a newly spawned modifier from the next recalculation. Decrement after each contributing tick, mark expired entities TagDestroyed. Exclude marked entities from queries before cleanup.
3. In cooldownSystem increment elapsed ticks once per active skill. At threshold reset to zero and add EventActivated through the world API. Collect a snapshot of ready skills before mutating query membership. Sort by stable participant and skill IDs so purchase order cannot decide priority.
4. In instantiateEffectsSystem read owner via ComponentParentId. Concatenate skill effect IDs then native unit effect IDs, preserving repetitions. Spawn one instance per entry with source unit, casting skill, target resolved by self/enemy, and sequence. Consume EventActivated once and register it in GAME_EVENT_KEYS in ecs/tick.ts. Reactive heals bypass cast expansion.
5. While developing this phase, inspect instances before finishTick in tests. Connect the consumers in the next step before exposing any playable round.

## Acceptance

For base 10, addition 5 and factor 2 expect 30, then 20 after the addition expires. At 100 ms ticks a 250 ms cooldown fires on ticks 3 and 6. Verify a heal cast with a native damage trait emits two distinct targets. Reverse purchase order and compare cast order.
