# 07 — Run tournaments off thread

[Previous step](06-rank-round-robin-tournaments.md) · [Plan](README.md) · [Next step](08-select-levels-and-save-progress.md)

Keep the overlay responsive during [core §3](../../core.md) simulation. Add a dedicated gameplay worker under Source/App/workers and a browser adapter under services. Both worker and Node tests import the same pure tournament driver.

1. Define a discriminated message protocol. Run carries jobId, normalized config snapshot, level, player build and seed. Progress carries phase and completed series count. Success carries TournamentReport. Failure carries a short reason and failing match ID if available. Send plain structured-clone data only. Reconstruct the blueprint registry and RNG inside the worker.
2. Instantiate a module Worker via new Worker(new URL('./tournament.worker.ts', import.meta.url), {type:'module'}) from a sibling factory. Bind message, error and messageerror before posting. Ignore mismatched IDs. Settle once and remove listeners on every exit. Terminate on abort because synchronous loops cannot read cancellation messages mid-run.
3. For main play show completed / N(N−1)/2. During playoffs display pass and completed matches without promising a fixed total. Publish at series boundaries. Transfer the full report once at completion. Keep only the current attempt in a session-scoped report service. Discard it on retry or exit.
4. Inject a fake transport in Vitest to cover late success after cancellation, malformed replies, worker errors and disposal. Keep the worker entry out of Node imports by factoring message processing into a pure function.

## Acceptance

Compare worker and direct reports for a fixed seed including event order. Run a forced timeout tournament while animating the overlay. Abort mid-run and confirm zero live workers and no late report.
