# 08 — Select levels and save progress

[Previous step](07-run-tournaments-off-thread.md) · [Plan](README.md) · [Next step](09-edit-and-lock-loadouts.md)

Implement [core §3.1](../../core.md) in the existing Base scene. Keep RootCommand → AppStateCommand → BaseCommand / GameCommand.

1. Register ContentService, LevelSelectionService and ProgressService in RootCommand with typed keys in commands/contextKeys.ts. Store only selection metadata in the selection service. Inject BrowserLocalStorage via KeyValueStorage and fall back to MemoryStorage with a visible session-only warning if access fails.
2. Persist a versioned set of completed level IDs. Parse defensively, filter invalid entries and union victories. A loss never removes a completion. Separate read and write errors so an inaccessible save cannot silently overwrite existing progress. Use MemoryStorage tests for repeated wins, later defeats and corrupted data.
3. After this.wait(sceneService.show('Base')), run SelectLevelCommand. Load the manifest via this.wait with signal and show retry on failure. Build a clipped square grid in view/ui using createScrollArea. Compute columns as max(1, floor((width + gap)/(side + gap))) and derive row count, content height and completion labels. Disable hits outside the viewport.
4. Await a single intent via waitFor aggregating onButtonClick unsubscribers. Resolve the chosen ID, load and validate its content during the transition, then request Game through NavigationService. Preserve a usable menu on load failure. Dispose containers and scroll areas on exit.
5. For all following UI steps use addGameText with RoundsBlack, createTextButton, DEPTH and view handles. Keep reactions in commands. Put temporary handles in context with matching addDisposer removal. Use one class per command file. Propagate CommandAbortedError.

## Acceptance

Test a grid taller than the viewport and an invalid level. Rapid selection starts one transition. Return to Base after a recorded victory and verify completion survives reload.

## Runtime contract

The English menu lists the 12 shipped demo levels in manifest order. Scroll by wheel or drag. The current Game preview displays the participant count, budget and series format. Replace it with the setup dialog in step 09.

After a successful load, read the selected ID through LevelSelectionKey and obtain the validated catalog and level via ContentKey.get(id) on the service. In step 10 call the ProgressKey service's recordResult(levelId, rank) after a normal tournament. Check storageIssue for session-only persistence. The menu reads completion on each visit.
