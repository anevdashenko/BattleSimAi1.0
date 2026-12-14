# 02 — Build isolated combat worlds

[Previous step](01-define-configuration-contracts.md) · [Plan](README.md) · [Next step](03-schedule-stats-and-casts.md)

Implement [battle design §2](../../battle_system.md) with miniplex. A round owns its world. Reuse the schema in `Source/App/ecs/world.ts` and call createWorld() for each round. Keep the existing gameWorld singleton out of simulations.

1. Add optional component fields to Entity with data definitions under ecs/features/vitals, stats, skills, effects and round. Use ComponentHealth, ComponentMaxHealth, ComponentBaseStats, ComponentCurrentStats, ComponentEffects, ComponentParentId, ComponentCooldown, ComponentSelectionIndex and ComponentTargetId. Keep elapsed time and threshold together as a cooldown timer.
2. Build prepareUnit(participantId, orderedSkillIds, catalog) as immutable input. In initializeRound create a clock entity (tick 0, limit, seed), two units at full HP with separate copies of the same defaults, then their owned skills. Resolve references by ComponentEntityId. Use round-local IDs derived from side and skill ID and a local sequence for transient entities. The existing allocateEntityId counter spans worlds and would change replay IDs between runs.
3. Adapt validated component arrays to the {components: [{ComponentCooldown: value}, …]} form expected by @Infrastructure/ecs/blueprints/createBlueprintApi. Supply knownComponentKeys and getBlueprint, namespace skill and effect keys separately. Clone nested data per spawn. Attach owner, stable ID and original selection index through trusted overrides.
4. Instantiate passive modifiers once per owner, retaining origin skill ID for removal. Only units own base/current stat dictionaries for now. Skill-local stats are deferred. Only skills with cooldowns participate in automatic casts. Keep a plain snapshot of each starting unit for replay.

## Acceptance

Initialize identical inputs twice, mutate HP, nested stats, effect lists and timers in one world. Assert the other world and catalog are unchanged. Resolve identical skill IDs on opposite sides to different owners. Rebuild after an unrelated round and compare IDs.
