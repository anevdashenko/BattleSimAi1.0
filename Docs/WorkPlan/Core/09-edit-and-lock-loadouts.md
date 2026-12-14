# 09 — Edit and lock loadouts

[Previous step](08-select-levels-and-save-progress.md) · [Plan](README.md) · [Next step](10-present-tournament-results.md)

Implement [core §3.2](../../core.md) in GameCommand after showing Game. Introduce a nested StateCommand with session-scoped StateRequests for Setup, Simulating, Summary and Results. Register the requests key for the lifetime of GameCommand. Add states as their commands become available.

1. Initialize a session ECS world owned by the game feature. Put ordered skill IDs and lock state on a draft entity. Keep the validated level immutable. Expose read-only projections and request submission through a session service. The view receives only row data. Destroy the draft via TagDestroyed and finishTick on exit.
2. Implement RequestEquip, RequestUnequip and RequestLock in ecs/features/loadout. Process one intent per update, validate against the shared pool and budget, then consume via finishTick. Append new picks and splice removals. Derive spent, remaining and available rows from IDs and prices on each change. Reject edits while locked.
3. In EditLoadoutCommand await one row, X or Start intent at a time. Display two independent scroll areas. Update scrollArea.ts to check pointer bounds in onWheel before changing scrollY, since it currently listens scene-wide. Rebuild changed rows, clip input and clamp offsets. Disable unaffordable picks. Show spent and remaining amounts.
4. X requests Base. Disable Start for empty or invalid builds. Start validates again, locks and creates a copied input for simulation. Transition only after success. On retry unlock the same draft through a reset request, preserving selection order. A newly selected level starts clean. Until the simulation state exists, test the lock boundary with a fake consumer.

## Acceptance

With budget 10, equip costs 6 and 4, reject another 1 and duplicate 4, remove 6 and re-add it last. Verify a locked draft rejects stale clicks. Scroll one column and check the other stays still.

## Implemented stage boundary

The current flow is Setup → Locked → Setup. Start validates and locks the draft. ConfirmLoadoutCommand reads the locked input and shows a read-only confirmation. Edit loadout unlocks the existing draft. X exits either state. No worker starts and no completion is awarded here.

In step 10 replace Locked with Simulating, Summary and Results as their commands become available. Add the attempt seed to the copied input from LoadoutSessionService.lockedInput(). Retry should clear the tournament session and reset the draft before requesting Setup.
