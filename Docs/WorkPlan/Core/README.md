# Core implementation plan

Follow the numbered files in order. The plan covers [prototype v1.4](../../core.md) and [combat design](../../battle_system.md). Paths and proposed APIs follow the existing [architecture](../../../Architecture.md), [command tree](../../../command_tree_architecture.md) and [ECS inventory](../../../ecs_map.md). The repository uses Source/App for the shared TypeScript domain and Assets for public JSON. Keep the simulation independent of Phaser, DOM, storage and worker globals.

## Simulation
1. [Define configuration contracts](01-define-configuration-contracts.md)

2. [Build isolated combat worlds](02-build-isolated-combat-worlds.md)

3. [Schedule stats and casts](03-schedule-stats-and-casts.md)

4. [Resolve effects and record rounds](04-resolve-effects-and-record-rounds.md)

5. [Run seeded best of series](05-run-seeded-best-of-series.md)

6. [Rank round robin tournaments](06-rank-round-robin-tournaments.md)
## Game and replay
7. [Run tournaments off thread](07-run-tournaments-off-thread.md)

8. [Select levels and save progress](08-select-levels-and-save-progress.md)

9. [Edit and lock loadouts](09-edit-and-lock-loadouts.md)

10. [Present tournament results](10-present-tournament-results.md)

11. [Browse history and replay rounds](11-browse-history-and-replay-rounds.md)
## Level generator
12. [Evolve valid island populations](12-evolve-valid-island-populations.md)

13. [Coordinate workers and select opponents](13-coordinate-workers-and-select-opponents.md)

14. [Build the editor and playtest flow](14-build-the-editor-and-playtest-flow.md)

15. [Persist generated levels locally](15-persist-generated-levels-locally.md)
## Integration
16. [Verify the complete prototype](16-verify-the-complete-prototype.md)

## Confirmed gameplay decisions

- Roll an inclusive integer between DamageMin and DamageMax instead of BaseDamage. Apply bonus, multiplier and stat-driven critical hit in order.
- Resolve all damage before healing surviving units. Double KO gives both a round loss.
- After X rounds the higher win count wins even below the majority threshold. Equal scores give both a series loss.
- Resolve ties with up to three mini-tournaments along each tied group's path, then use a seeded draw for remaining ties.

## Working conventions

Each file describes future work. Schema names, file layout additions, GA defaults and fixture values are implementation proposals. Each step builds on the previous checkpoint. Add Vitest cases beside pure modules and run npm test and npm run build separately at each checkpoint. Stop local servers after checks. Update ecs_map.md alongside each ECS change, architecture and command docs alongside structural changes, and project rules when conventions change. Never import App from Infrastructure.
