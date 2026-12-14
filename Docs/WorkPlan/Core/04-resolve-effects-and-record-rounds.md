# 04 — Resolve effects and record rounds

[Previous step](03-schedule-stats-and-casts.md) · [Plan](README.md) · [Next step](05-run-seeded-best-of-series.md)

Implement [battle §§4–5](../../battle_system.md) and [core §4.2](../../core.md) under ecs/features/effects and round. Keep all HP writes in application systems.

1. Snapshot ready effects in cast sequence. Calculate ComponentConfirmedDamage from source CurrentStats using (rolledDamage + BonusDamage) × DamageMultiplier × critFactor. Keep nonnegative fractional values through simulation. Round only UI labels. For each hit use rng.nextInt(DamageMin, DamageMax) inclusive, then rng.chance(CritChance). Use CritMultiplier on success and 1 otherwise. Record roll and critical flag. Test both endpoints with a controlled RNG and force 0% and 100% crit. A roll of 10 plus 5, multiplied by 2 with a 1.5 critical factor, yields 45.
2. Apply confirmed damage in sequence, clamp HP at zero, emit EventDamageApplied with confirmed amount, actual HP delta, source, target, tick and hpAfter. Use a separate event per hit so simultaneous hits cannot overwrite one another. For positive LifestealPercent spawn a self-heal of confirmed damage × fraction, including overkill per the specified formula.
3. Process direct and reactive heals in stable sequence, cap at max HP, record actual changes. Healing cannot recursively trigger another cast. Mark spent payload entities TagDestroyed. Resolve all scheduled damage even from sources killed during this tick. After the entire damage phase only surviving units may receive healing. Discard heals for dead targets. Two zero HP values mean double loss with reason doubleKO.
4. Resolve KO before timeout on the final tick. At max_ticks compare raw remaining HP, award higher HP or double loss for exact equality. Set ComponentRoundOutcome once. Emit a terminal event even for a round with no casts.
5. Collect events before cleanup, including those on spent instances. Append immutable rows {tick, timeMs: tick × tick_ms, sequence, kind, sourceId, targetId, skillId, amount, hpAfter, messageKey} with optional fields by kind. Capture cast, damage, heal, modifier and end events. Use one increasing sequence across phases. Register Event*/Request* keys and mark standalone spent event entities for destruction. End every tick including the last with finishTick(world).
6. Expose pure Source/App/services/CombatService.ts runRound(input) driving a bounded for loop. Return initial snapshots, seed, outcome, reason, final HP, ticks and rows. A summary mode skips row copies while running identical systems and RNG.

## Acceptance

Test damage (10 + 5) × 2 = 30, 20% lifesteal = 6, capped heal, simultaneous lethal hits, lethal final tick and passive-only builds. Check no transient entities survive cleanup. Compare full and summary outcomes.

## Runtime contract

Call `runRound({ left, right, catalog, seed, mode })` with prepared participants and a uint32 seed. The default `full` mode returns frozen replay rows. In `summary` the rows array is empty. Source and target IDs refer to the initial snapshot sides. The skill ID identifies the owned skill instance. Winner IDs identify tournament participants.

Each HP row stores the positive magnitude of the actual change in `amount` and the resulting `hpAfter`. Damage includes `confirmed`, `roll` and `critical`. Healing includes `requested`, even when a living target already has full HP. Discard heals for defeated targets. The replay clock uses `timeMs` and breaks ties by `sequence`.
