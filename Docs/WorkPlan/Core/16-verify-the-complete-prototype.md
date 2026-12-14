# 16 — Verify the complete prototype

[Previous step](15-persist-generated-levels-locally.md) · [Plan](README.md)

Validate both source documents together. Keep fixtures under Source alongside pure tests and use a temporary project copy for editor write checks.

1. Create a compact fixture with strike, self-heal, passive lifesteal and a timed modifier. Include one level with a global best_of fallback and another with an override. Pin a seed, catalog version and expected report. Verify identical ordered events in direct and worker execution. Compare summary outcomes separately.
2. Exercise N = 10 from the level grid through selection, loading, nine summaries, skip, standings, every round of an AI match, retry and menu. Verify first place persists after reload, second place never grants completion and playtest never writes progress.
3. Force equal HP for all rounds. With X = 5 expect 180 series and 900 rounds including playoffs. Check all points remain zero, the draw trace accounts for every final rank and replay ends on max_ticks. Repeat with terminal damage, healing, 2–1 after two mutual losses and double KO.
4. Run two islands with and without migration. Cancel mid-generation, reproduce with the same seed, save, reopen and playtest. Measure generation time, report size, peak memory and UI frame gaps for normal and timeout fixtures. Record hardware and inputs before tuning. If logs dominate, compact serialized fields while preserving every replay event.
5. Inspect __commandTree() after repeated navigation and skips. Confirm only the active state and its children remain. Check workers, scroll handlers, pause holders and temporary context keys are released. Run npm test and npm run build separately. Stop all started servers and verify their ports are free.
6. Reconcile ecs_map.md with actual components, systems and pipeline. Check Architecture.md and command_tree_architecture.md against the live tree. Update README with the editor route, level format and verification commands. Keep code_rules.md and AGENTS.md aligned with any changed conventions.

## Exit criteria

Both commands pass. Record fixture seeds, counts and manual results in the implementation change. Resolve any mismatch between engine, replay and generator before accepting the prototype.
