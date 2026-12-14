# 06 — Rank round robin tournaments

[Previous step](05-run-seeded-best-of-series.md) · [Plan](README.md) · [Next step](07-run-tournaments-off-thread.md)

Implement [core §4.1](../../core.md) in ecs/features/tournament with a pure TournamentService driver. Use a competition world per attempt. Keep participant IDs stable even when two builds match.

1. Create participant entities with ordered loadouts and ComponentPoints initialized to zero. Schedule pairs using indices i < j once each. Assign a main phase and sequence number. Consume each completed series exactly once via a result event. Increment the winner by one or neither on double loss. Clean consumed events via finishTick after each competition update.
2. After main play, freeze points. Group by descending points. Emit singletons immediately. For each tied block run another round robin restricted to that block, resetting separate local scores per pass. Use the same best_of, limits and effects. Partition by descending local score and resolve only the remaining equal subgroups in place. Never merge across a previously resolved boundary.
3. Limit each path to three playoff passes. Carry pass depth across subdivisions. After pass 3 shuffle each unresolved subgroup once using createRng(attemptSeed).fork(JSON.stringify(['lot', sortedIds])).shuffle(sortedIds). Record the input IDs, seed label and permutation. For N = 10 all tied throughout, expect 45 main and 135 playoff matches. Keep all playoff reports with phase, parent group, pass and participants. Record any final ordering decision separately from the series list. Write unique ranks 1…N on participants. Export immutable standings, ordered matches, resolution trace, level ID and attempt seed.
4. Provide selectors for player main matches and full history. Derive player-relative scores by swapping sides for display only. Preserve original IDs and chronology for replay.

## Acceptance

For N = 10 verify 45 main series and 9 player summaries. Script a three-way cycle and an independent two-way tie. Check points never change during playoffs. Run all-passive builds to prove termination and deterministic unique ranks. Total main points must equal decisive main series.
