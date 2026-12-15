# 14 — Build the editor and playtest flow

[Previous step](13-coordinate-workers-and-select-opponents.md) · [Plan](README.md) · [Next step](15-persist-generated-levels-locally.md)

Implement the browser half of [core §5](../../core.md) as a development-only branch inside BaseCommand. Use import.meta.env.DEV and ?dev=1 with a guarded dynamic import. Retain the single RootCommand and existing scene keys.

1. OpenEditorCommand owns a draft service and nested Editing, Generating and Preview states. Use Phaser view wrappers for labeled fields, skill toggles, cost rows and actions. Handle numeric keyboard input and focus through command subscriptions. Dispose keyboard listeners when fields close. Show inline errors next to the relevant field.
2. Collect level ID with derived filename, N, budget, optional best_of, selected skills and prices, islands, generations, population size, migration rate and optional reproducible seed. Validate with the draft reader and GA constraints. Show estimated main series count before Generate.
3. Freeze a validated snapshot for GenerateLevelCommand. Disable editing during work, display per-island metrics and expose Cancel via a child abort signal. On cancellation or worker failure preserve the draft. Changing any input invalidates a prior preview. Display boss, other builds, origin islands, costs and win rates for the current result.
4. Playtest passes the validated in-memory level through the selection service with mode playtest. Request Game and use the normal setup, tournament and replay commands. Suppress completion writes. Retain the editor draft and preview in a root-owned development service across scene changes. Route X and Main Menu back to the editor in this mode.
5. Wire Save to Project to the adapter in step 15. Until available, leave Save disabled. Show a separate Save and Playtest action that enters Game only after successful persistence.

## Usage

Run `npm run dev` and append `?dev=1` to the root URL. The editor suggests the next ID after the highest indexed level. Defaults are two islands, two generations, eight competitors per island and zero migration. Click a field and type digits to replace it. Tab changes focus. Delete clears the field. Blank Best of uses the catalog and blank Seed draws a new seed at generation time. Enter migration as a whole percentage.

Generate runs from a frozen snapshot. Cancel returns to the draft. Edit invalidates the preview on the first change. Playtest runs the preview in memory. X and Main Menu restore it. Reloading discards this session. Step 15 enables both save actions on the local dev server.

## Acceptance

Generate, cancel, edit and regenerate. Play an unsaved level and return with the same preview. Verify completion storage and level files are untouched. Opening ?dev=1 in a production build must show the normal level grid.
