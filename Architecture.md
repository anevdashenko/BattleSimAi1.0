# Architecture

Базовый Phaser 3 + Vite + TypeScript шаблон. Source of truth for layers, scene flow, commands, and ECS conventions. High-level coding notes: [`code_rules.md`](code_rules.md). Command tree pattern: [`command_tree_architecture.md`](command_tree_architecture.md). ECS inventory: [`ecs_map.md`](ecs_map.md).

## Stack

- Phaser 3 + Vite + TypeScript at the repo root
- Source split: **App** (this project) depends on **Infrastructure** (portable); aliases `@App/*`, `@Infrastructure/*`
- **Control flow: one tree of async commands from a single root** (`RootCommand`) — see [`command_tree_architecture.md`](command_tree_architecture.md)
- Navigation: state machine as a command (`AppStateCommand`: `Base` ↔ `Game`) + `NavigationService`
- Game logic: ECS via miniplex under `Source/App/ecs/`, driven by commands (изолированные миры раундов, компоненты в `ecs/features/<feature>/`)
- Portable utilities: command tree, FSM, ECS lifecycle / entityId / blueprints / eventCleanup, Phaser UI helpers and scene transitions under `Source/Infrastructure/`
- User intents are **Commands**; Phaser presentation stays in the view; **View → Command → Model/ECS**, commands only through `CommandContext` + services
- Tests: vitest, unit tests for pure logic next to the code (`*.test.ts`), node environment — tested modules must not import Phaser

## Layers

| Layer | Path | Role |
|-------|------|------|
| App | `Source/App/` | Project domain: config, ECS world, commands, services, scenes, UI wrappers. Entry: `main.ts`. |
| Infrastructure | `Source/Infrastructure/` | Reusable code with **no** `@App` imports: `command/` (`Command`, `CommandContext`, `StateCommand`, `StateRequests`, `CommandResult`, `CommandAbortedError`, `CommandFailedError`, `startRootCommand`, `dumpCommandTree`, `createContextKey`), `fsm/`, `ecs/` (lifecycle, entityId, blueprints API, eventCleanup factory), `phaser/` (UI text/button helpers, `onButtonClick`, `setTextButtonEnabled`, sceneTransition `fadeOut`/`fadeIn`/`fadeToScene`), `grid/`, `geometry/`, `noise/`, `random/`, `storage/`. |
| Commands | `Source/App/commands/` | All app logic, navigation and UI handling as a command tree. One small command per file, grouped by feature (`app/`, `scenes/`). Context keys in `contextKeys.ts`. `RootCommand`, `AppStateCommand`. |
| Services | `Source/App/services/` | Glue between independent commands, stored in the command context (`SceneService`, `NavigationService`, `PauseService`). Know nothing about the tree; do not start commands. |
| View | `Source/App/view/` | Phaser only: empty host scenes (`scenes/`), UI wrappers (`ui/`), `waitForDefaultFont`, `sceneTransition`. No logic, no service calls. |
| ECS | `Source/App/ecs/` | Shared app world (`gameWorld`) and isolated combat worlds from `createWorld()`, shared schema in `world.ts`, `tick.ts` (event cleanup → `destroySystem` last). Features under `ecs/features/<name>/` when added. Lifecycle/destroy core lives in Infrastructure; App binds schema. |
| Config (TS) | `Source/App/config/` | Size, colors, fade timing, shared view theme (`gameConfig.ts`). |

Dependency: **App → Infrastructure** only. Path on disk is `Source` (capital S) at the repo root.

### Command tree

Full rules: [`command_tree_architecture.md`](command_tree_architecture.md). In short:

- `main.ts` → `game.events.once(READY, ... Boot CREATE → waitForDefaultFont() -> startRootCommand(new RootCommand(game)))` — the only command created outside the tree; `RoundsBlack` loaded before any `scene.add.text`.
- Every other command is created and started by its parent (`runChild` / `tryRunChild` / `startChild`).
- Commands are async, return `CommandResult`, can be aborted; abort cascades to the whole subtree and runs disposers (LIFO). `signal` is the command lifetime (fires on any end).
- Errors propagate: `runChild` throws `CommandFailedError`, abort is a result; catch in feature root commands, `tryRunChild` for expected failures. `{ signal }` cancels a single child (timeouts, cancel buttons).
- Long waits only via `waitFor` / `wait` / `nextFrame` / `delay` / `runChild`; unsubscription guaranteed; no double-click protection needed.
- Debug: `__commandTree()` in the dev console prints the live tree.
- Commands communicate only through the shared `CommandContext` and services in it; they never inspect the tree.
- UI: a command shows the scene, builds UI, `await`s clicks, reacts.
- Scene changes go through `NavigationService` (`navigation.request(...)`) and `SceneService`, not raw `scene.start`.

```
RootCommand                      owns scene, navigation, pause, content, selection and progress services
└── AppStateCommand              StateCommand<'Base' | 'Game'>, polls NavigationService each frame
    ├── BaseCommand              scene Base
    │   ├── SelectLevelCommand   manifest → selection → validation → Game
    │   └── OpenEditorCommand    development only, ?dev=1
    │       ├── EditLevelCommand
    │       ├── ReviewTreeCommand
    │       │   └── InspectSkillCommand
    │       ├── GenerateLevelCommand
    │       └── PreviewLevelCommand
    │           └── SaveLevelCommand
    └── GameCommand              scene Game → session services
        └── GameStateCommand         Setup → Simulating → Summary → Results
            ├── EditLoadoutCommand
            │   └── InspectSkillCommand
            ├── RunTournamentCommand
            ├── ShowSummaryCommand
            │   └── PlayClashCommand   one per player main series
            └── ShowResultsCommand
                └── BrowseHistoryCommand
                    └── PlayReplayCommand
```

## Scenes

```
Boot → Base ↔ Game
```

- **Boot** — bootstrap / preload; `preload` loads the default font `RoundsBlack` from `Assets/fonts/RoundsBlack.ttf`; root command leaves it.
- **Base** / **Game** — empty host scenes (`BaseScene` / `GameScene`); the Base command opens the English level grid. Game shows setup, tournament progress, skippable clashes and standings. X in setup and Main Menu in results return to Base.
- Transitions: `SceneService.show(key)` — camera fade out → stop other scenes → `scene.start` → wait for `create` → **`waitForDefaultFont` (`RoundsBlack`)** → fade in (Infrastructure `sceneTransition` `fadeOut`/`fadeIn`; `FADE_MS`).
- Not raw `fadeToScene` + view-local `transitioning`; `SceneService` serializes scene switches; scene switching via commands + `navigation.request`.

## UI wrappers

Scenes/screens should not invent ad-hoc text/button styles. Prefer App wrappers over Infrastructure Phaser UI helpers (`gameText`, `textButton`) so theme defaults live in one place under App config/view. **Default font for ALL labels**: `RoundsBlack` (`Assets/fonts/RoundsBlack.ttf`; `BootScene` `load.font('RoundsBlack','fonts/RoundsBlack.ttf','truetype')`); `FONT_FAMILY='RoundsBlack'`; `gameTextStyle`/`GAME_TEXT_THEME`; `scene.add.text` only via `addGameText`.

`createTextButton` returns `TextButton = { bg, label }` (`bg` hit target); clicks are awaited by commands via `onButtonClick(button, …)`; `setButtonEnabled(button, enabled)`; `setButtonSelected`. Commands use `waitFor` + `onButtonClick`. `DEPTH` = `screen` / `modal` / `modalStep` (`view/ui/depth.ts`).

## ECS conventions

- Data in components; logic in systems; feature folders under `ecs/features/<name>/`.
- Naming by capability (`ComponentVelocity`), not entity role (`ComponentHero`).
- Prefer one concern per component; compose entities from small pieces.
- `Tag*` = marker with no payload; `Event*` = one-tick signal, then cleanup (`GAME_EVENT_KEYS` in `tick.ts`).
- Despawn only via `TagDestroyed`; dedicated `destroySystem` runs **last** in the tick pipeline.
- Portable helpers: `Source/Infrastructure/ecs/` (lifecycle, entityId, blueprints, eventCleanup). Each round uses `features/round/initializeRound.ts` with prepared participants, the validated catalog and a uint32 seed. Round-local IDs and the effect counter are independent of global allocation. Only units own stats. See [`ecs_map.md`](ecs_map.md).
- `stepCombat(world, catalog, rng)` advances the clock, recalculates stats (with tick-side `clampStats`), recomputes each unit's max HP from `MaxHealth`/`BonusHealth`/`HealthPercent` (growth tops current HP up to the new cap, shrink clamps it), advances cooldowns against `max(1, ceil(baseTicks × CooldownMultiplier))`, regenerates energy shields, ticks living bleed instances and expands casts in participant/skill ID order. It resolves all damage — shield absorption first, then HP — then checks one-shot forms on survivors before healing them, determines KO before timeout, optionally collects replay rows and calls `finishTick` once. `services/CombatService.ts` exports the pure bounded `runRound` driver. Full and summary modes use identical simulation and RNG.
- Tick order: feature systems → event consumers → event cleanup → **`destroySystem` (last)** (`finishTick`).
- ECS systems do not start commands; a command drives the world and waits for outcomes. Simulation game state lives in ECS components, not in `CommandContext`.

### Second forms

A form pairs one time, remaining HP or cumulative HP loss condition with OnTrigger. Only self-targeted StatModifier blueprints from effects.json can be referenced by OnTrigger. They enter the normal stats pass on the following tick and last for the round. Replay records one activation per form and both HP values whenever the cap changes. See [Second form](Docs/WorkPlan/SecondForm.md).

## Level selection and progress

`ContentService` loads the index and retains the latest validated catalog and level. `LevelSelectionService` stores the selected ID and optional in-memory playtest content. `ProgressService.recordResult(levelId, rank)` adds first-place finishes to a versioned set under `battleSimBuilder.progress`. Storage errors or unsupported saves switch to memory for this session and trigger a warning in the menu. RunTournamentCommand passes the final rank through LevelSelectionService before Summary. Playtest skips progress writes.

## Loadout editing

`LoadoutSessionService` owns one draft world per Game visit. Commands submit one request per update. The draft starts with strike. The view receives graph coordinates, links, point balance and node states. InspectSkillCommand returns a confirmation. ECS checks adjacency and preserves connectivity on refund. `lockedInput()` returns a copy of the ordered picks alongside readonly level and catalog references. Start submits the locked input to the worker. Retry preserves picks and generates a new seed at the next Start. See [skill tree](Docs/WorkPlan/SkillTree.md).

## Gameplay worker

`GameCommand` owns `TournamentSessionService` for one visit. Each run creates a module worker via `workers/createTournamentWorker.ts`. The worker passes normalized data into `processTournament`, which calls the shared synchronous driver. Messages contain plain data only. Series progress is published after scoring. A single full report replaces the pending job on success. Cancellation terminates the worker immediately. See [step 07](Docs/WorkPlan/Core/07-run-tournaments-off-thread.md).

## Development editor

With Vite DEV and `?dev=1`, RootCommand owns EditorService and BaseCommand dynamically loads OpenEditorCommand. The editor keeps its draft and latest preview across Game visits. The editor generates seeded coordinates and undirected links in generator/tree.ts. ReviewTreeCommand displays the persisted graph and build counts before bot generation. Only validated, frozen input reaches IslandPoolService. Playtest uses the regular Game states with in-memory content. Returning to Base restores Preview. See [step 14](Docs/WorkPlan/Core/14-build-the-editor-and-playtest-flow.md).

## Single-island generation

`generator/island.ts` exports `estimateIslandWork`, `evolveIsland` (one evaluation per iterator step) and `runIsland`. The normalized draft retains its target level size. Each compact tournament temporarily uses the population size, with one competitor in the player slot. Main wins determine fitness and the existing tournament rank resolves ties. Sampling, breeding and tournament seeds are independent. See [step 12](Docs/WorkPlan/Core/12-evolve-valid-island-populations.md).

## Local level persistence

Vite dev registers `tools/saveLevel.ts` through configureServer. Its serialized writer validates against the current catalog and stages level and index replacements under Assets/levels. The watcher ignores this directory to preserve the editor session. Dev JSON reads bypass the startup public file list. Preview and production have no writer. See [step 15](Docs/WorkPlan/Core/15-persist-generated-levels-locally.md).

## Multi-island generation

`IslandPoolService.run` snapshots a draft, starts one module worker per island and tracks progress by island ID. When migration is active, workers yield at generation boundaries and receive validated migrants from the preceding island. The coordinator merges finalists in island order, adds missing legal builds and sends every distinct build to worker zero for ranking. Selection prioritizes points spent, then rank, cycling only after exhausting the list. Only a complete selection passing `readLevel` exposes a level. See [step 13](Docs/WorkPlan/Core/13-coordinate-workers-and-select-opponents.md).

## Round-robin tournament

`services/TournamentService.ts` runs one isolated tournament world per attempt. It schedules all pairs, then resolves each tied group independently for up to three playoff passes before seeded lots. `ecs/features/tournament/` owns scoring, partitioning and rank assignment. Full history retains playoff matches. Player summaries project main matches only. See [step 06](Docs/WorkPlan/Core/06-rank-round-robin-tournaments.md).

## Best-of series

`services/SeriesService.ts` exports pure `runSeries`. It keeps score in a series world and calls `runRound` with a fresh combat world and derived seed for each round. The browser draws one attempt seed via `services/browserAttemptSeed.ts`. Main and playoff matches use separate identities. Full reports keep ordered round logs. Summary reports omit the rounds array. See [step 05](Docs/WorkPlan/Core/05-run-seeded-best-of-series.md).

## Content contracts

Pure Zod readers in `Source/App/config/content/` validate external JSON. `readCatalog` checks effect references and converts cooldown milliseconds into ticks. `readIndex`, `readDraft`, `readLevel` and `validateLoadout` return readonly data or issues with file and indexed JSON path. Only `browser.ts` fetches public assets. See [step 01](Docs/WorkPlan/Core/01-define-configuration-contracts.md) for examples.

## Assets and build

- Vite `publicDir` = `Assets/` (files available at `/…` in dev and build); `Assets/fonts/RoundsBlack.ttf`, `Assets/configs/*.json`, `Assets/levels/*.json`.
- Entry HTML: `index.html` → `/Source/App/main.ts`.
- Aliases: `@App/*` → `Source/App/*`, `@Infrastructure/*` → `Source/Infrastructure/*`.
- `Source/vite-env.d.ts` `vite/client`; `import.meta.env.DEV` for `__commandTree`.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # tsc + vite → dist/
npm run preview   # serve production build
npm test          # vitest run (unit, node)
npm run test:watch
```

Tests: `Source/**/*.test.ts`; `vite.config.ts` `test.environment=node`, aliases shared; `tsc` typechecks tests too; tested modules must not import Phaser.

Watch Battles opens a paused history browser over the completed report that lists only matches involving the player. Each replay owns a fresh ReplayCursor and advances it with scaled frame deltas. Only display order changes when the player was on the right. After Skip or the terminal row, the timeline seeks through recorded time. HP and the last six events update immediately without animations or separate log scrolling. Close returns to history. Replay numbers are shown with one decimal place.

[Prototype verification](Docs/WorkPlan/Core/16-verify-the-complete-prototype.md) covers worker parity, replay, editor writes and measured browser performance.
