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

## Verification record

- Source/App/services/prototype.test.ts pins catalog v1, seed 1601 and ordered full-report FNV-1a fingerprints 3565063210 (three participants, best of three) and 3335816680 (ten passive participants, inherited best of five). The latter includes 45 main and 135 playoff series, 900 rounds ending at tick four, zero points and a final draw of lots. The temporary modifier is injected into ECS only.
- Compared direct execution with the structured-cloned worker processor and compact scoring. Replayed every round to terminal HP. SeriesService tests cover a 2–1 finish with two mutual losses. CombatService tests cover terminal damage, healing and double KO.
- Chrome 158.0.8127.110 headless, Apple M3 Max, 36 GiB, Node 22.14.0, isolated project copy. Browser fixture used the project catalog with 24 HP, 4 ticks, strike every 100 ms and nine drain opponents. The player used strike or drain. Direct and actual module worker reports matched at seed 1601.
- Played from the grid through the ninth recap, skipped, opened all five rounds of AI-1 vs AI-2, alternated Skip and natural completion, retried and returned to the grid. First place survived reload. The history pause count returned from one to zero and wheel listeners from two to one. The menu retained only root service keys. ProgressService and EditorService tests verify second place and playtest isolation.
- In the temporary editor, cancelled a 100-generation job, regenerated, saved level 13, confirmed overwrite via Save and playtest, returned to the preview and reopened the saved level through the menu content service. The 409 preceding confirmation was expected.

### Baseline before tuning

Two islands, population eight, two generations, seed 71, target N=2, level 1 prices, all skills for normal generation and drain only for timeout. Each job returned the same selection when repeated. Single-run elapsed time covers generation including worker startup. Frame gap and sampled page JS heap cover gameplay worker and generation. Heap excludes worker and native memory. Report bytes refer to the ten-player gameplay fixture, serialized as ASCII JSON.

| Case | Migration | Generation ms | Report bytes | Peak page heap MiB | Max frame gap ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Strike | 0% | 120 | 846478 | 29 | 18 |
| Strike | 25% | 123 | 846478 | 31 | 19 |
| Timeout | 0% | 166 | 997565 | 38 | 18 |
| Timeout | 25% | 171 | 997565 | 37 | 18 |

These short samples do not establish worst-case performance at the full 600-tick limit. Replay serialization remains unchanged.

Cancellation invoked both Worker.terminate calls at the same timestamp and cleared the pool cancellation handle. Chrome still listed two worker targets after 1.5 s. A follow-up check at 6.5 s found none.
