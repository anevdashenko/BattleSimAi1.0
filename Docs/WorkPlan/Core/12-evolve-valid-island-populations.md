# 12 — Evolve valid island populations

[Previous step](11-browse-history-and-replay-rounds.md) · [Plan](README.md) · [Next step](13-coordinate-workers-and-select-opponents.md)

Build a pure single-island engine under Source/App/generator for [core §5](../../core.md). Treat the following GA parameters as tunable prototype choices. Keep combat and ranking in the shared simulation.

1. Define IslandInput with normalized draft, population size P ≥ 2, generation count G ≥ 1, island ID, seed and mutation probability. Start with P = 8, one elite and mutation probability 0.2 for profiling. Represent a genome as ordered skill IDs. Use JSON.stringify of a sorted copy as identity so permutations do not inflate diversity.
2. Shuffle the pool with an island-specific RNG. Sample affordable skills without replacement, subtracting costs. After a greedy pass, try shorter nonempty prefixes only for new identities. Try up to eight shuffles per slot, then reuse a valid competitor. If no first candidate was found, check all single skills before reporting a sampling failure. Require nonempty candidates. Reject invalid effective stats with the shared loadout validator. Bound duplicate retries and report how many distinct builds exist in the sample. Allow repeated competitors with distinct participant IDs for small populations.
3. For each generation run a P-participant tournament using compact reports, the actual level best_of and the same three-pass playoff rule. Evaluate main series wins / (P−1) as fitness. A double loss adds zero to both. Use final rank for equal fitness. Keep GA random streams independent of match RNG.
4. Copy the elite unchanged. For each child select two parents by taking the better of two sampled competitors per parent. Shuffle their deduplicated union and greedily accept affordable entries. Mutate by adding, removing or swapping one skill, falling back to the original child if invalid. Revalidate each child. Stop after evaluating generation G without breeding an unevaluated final cohort.
5. Return ranked distinct finalists, island origin, win rates and generation metrics. Estimate work as G × P(P−1)/2 main series per island, up to four times as many with playoffs, each bounded by best_of × max_ticks.

## Acceptance

Across fixed seeds verify every offspring respects budget and uniqueness, elite survival, reproducible metrics, finite completion with a one-skill pool and equal treatment of stalemates. Compare a compact generation to a full-report run.
