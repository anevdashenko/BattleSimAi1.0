# Architecture

Базовый Phaser 3 + Vite + TypeScript шаблон. Source of truth for layers, scene flow, commands, and ECS conventions. High-level coding notes: [`code_rules.md`](code_rules.md). Command tree pattern: [`command_tree_architecture.md`](command_tree_architecture.md). ECS inventory: [`ecs_map.md`](ecs_map.md).

## Stack

- Phaser 3 + Vite + TypeScript at the repo root
- Source split: **App** (this project) depends on **Infrastructure** (portable); aliases `@App/*`, `@Infrastructure/*`
- **Control flow: one tree of async commands from a single root** (`RootCommand`) — see [`command_tree_architecture.md`](command_tree_architecture.md)
- Navigation: state machine as a command (`AppStateCommand`: `Base` ↔ `Game`) + `NavigationService`
- Game logic: ECS via miniplex under `Source/App/ecs/`, driven by commands (пустой каркас; фичи добавляются в `ecs/features/<feature>/`)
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
| ECS | `Source/App/ecs/` | Simulation world (`gameWorld`); `world.ts` entity schema (минимальный: `TagDestroyed`, `ComponentEntityId`), `tick.ts` (event cleanup → `destroySystem` last). Features under `ecs/features/<name>/` when added. Lifecycle/destroy core lives in Infrastructure; App binds schema. |
| Config (TS) | `Source/App/config/` | Size, colors, fade timing, shared view theme (`gameConfig.ts`). |

Dependency: **App → Infrastructure** only. Path on disk is `Source` (capital S) at the repo root.

### Command tree

Full rules: [`command_tree_architecture.md`](command_tree_architecture.md). In short:

- `main.ts` → `game.events.once(READY, ... waitForDefaultFont() -> startRootCommand(new RootCommand(game)))` — the only command created outside the tree; `RoundsBlack` loaded before any `scene.add.text`.
- Every other command is created and started by its parent (`runChild` / `tryRunChild` / `startChild`).
- Commands are async, return `CommandResult`, can be aborted; abort cascades to the whole subtree and runs disposers (LIFO). `signal` is the command lifetime (fires on any end).
- Errors propagate: `runChild` throws `CommandFailedError`, abort is a result; catch in feature root commands, `tryRunChild` for expected failures. `{ signal }` cancels a single child (timeouts, cancel buttons).
- Long waits only via `waitFor` / `wait` / `nextFrame` / `delay` / `runChild`; unsubscription guaranteed; no double-click protection needed.
- Debug: `__commandTree()` in the dev console prints the live tree.
- Commands communicate only through the shared `CommandContext` and services in it; they never inspect the tree.
- UI: a command shows the scene, builds UI, `await`s clicks, reacts.
- Scene changes go through `NavigationService` (`navigation.request(...)`) and `SceneService`, not raw `scene.start`.

```
RootCommand                      puts SceneService, NavigationService, PauseService into context
└── AppStateCommand              StateCommand<'Base' | 'Game'>, polls NavigationService each frame
    ├── BaseCommand              ПУСТАЯ заготовка: scene Base → idle до abort
    └── GameCommand              ПУСТАЯ заготовка: scene Game → idle до abort
```

## Scenes

```
Boot → Base ↔ Game
```

- **Boot** — bootstrap / preload; `preload` loads the default font `RoundsBlack` from `Assets/fonts/RoundsBlack.ttf`; root command leaves it.
- **Base** / **Game** — empty host scenes (`BaseScene` / `GameScene`); currently no UI — `BaseCommand` / `GameCommand` показывают сцену и ждут. Add screens under `view/` + feature commands as needed.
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
- Portable helpers: `Source/Infrastructure/ecs/` (lifecycle, entityId, blueprints, eventCleanup). App world schema starts minimal — see [`ecs_map.md`](ecs_map.md).
- Tick order: feature systems → event consumers → event cleanup → **`destroySystem` (last)** (`finishTick`).
- ECS systems do not start commands; a command drives the world and waits for outcomes. Simulation game state lives in ECS components, not in `CommandContext`.

## Assets and build

- Vite `publicDir` = `Assets/` (files available at `/…` in dev and build); сейчас только `Assets/fonts/RoundsBlack.ttf`.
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
