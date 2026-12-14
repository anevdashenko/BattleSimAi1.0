# 13 — Coordinate workers and select opponents

[Previous step](12-evolve-valid-island-populations.md) · [Plan](README.md) · [Next step](14-build-the-editor-and-playtest-flow.md)

Implement [core §5](../../core.md) across M islands using one module worker per island. Reuse the transport lifetime rules from step 07.

1. Start a job with positive integer M and a master seed. Send each worker its island ID, derived seed and validated draft. Report {jobId, islandId, generation, bestWinRate, meanWinRate, distinctCount}. Keep progress per island so fast workers cannot overwrite slow workers. Cancel the entire pool on a fatal error or command disposal.
2. Default migration to zero. For positive rate r ≤ 1 pause after each evaluated generation except the last. Collect all M responses by generation. Send the top floor(r × (P−1)) distinct genomes clockwise to the next island, replacing the worst non-elite children after breeding. Validate migrants and skip duplicates. With M = 1 disable migration. Resume only after the barrier to make completion order irrelevant.
3. Gather the top distinct finalists per island, retaining the full ranked pool for backfill. Deduplicate by canonical identity and retain all origin IDs. If fewer than N−1 distinct candidates survive, return a shortage with requested and available counts. Suggest increasing population or available skills. Never save a partial level.
4. Proposed boss comparison uses one shared compact round robin of unique finalists because island win rates reflect different opponents. Rank by main wins then shared tie resolution. A sole candidate wins directly for N = 2. Assign the boss first. For the other N−2 slots cycle island IDs, taking each highest ranked unused candidate. Skip exhausted islands and stop on a full cycle without additions.
5. Build the final level DTO from the original draft and selected ordered builds. Strip fitness, job IDs and GA settings. Run full level validation before making Save or Playtest available.

## Acceptance

Reverse worker arrival order and compare output. Test one island, zero migrants, repeated finalists, N = 2, insufficient diversity and cancellation during a migration barrier. Confirm no worker remains alive after completion.
