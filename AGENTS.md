# AGENTS.md

Project instructions for OpenCode. This file summarizes the current project rules; it does not replace the source-of-truth docs.

## Source of truth

- [`Architecture.md`](Architecture.md) — layers, scene flow, command tree, services, windows, ECS conventions, build. Read before architectural, game-logic, ECS, or layering tasks.
- [`command_tree_architecture.md`](command_tree_architecture.md) — full command-tree pattern. Read before any app logic, navigation, screen, dialog, or UI-handling task.
- [`code_rules.md`](code_rules.md) — short coding principles.
- [`ecs_map.md`](ecs_map.md) — ECS inventory. Update in the same change as any ECS component/system change.
- `.cursor/rules/*.mdc` — original Cursor rules (`architecture-md`, `command-tree`, `ecs-game-logic`, `stop-local-servers`); this `AGENTS.md` mirrors them for OpenCode. Keep facts short; do not duplicate full API docs.
- `README.md` — setup/usage.

## Project shape

- Phaser 3 + Vite + TypeScript + miniplex.
- `Source/App/` = app domain, depends on `Source/Infrastructure/` only; `Source/Infrastructure/` = portable, **no `@App` imports**.
- Path aliases `@App/*` → `Source/App/*`, `@Infrastructure/*` → `Source/Infrastructure/*`.
- `Source` is capital `S`. `Assets/` is Vite `publicDir`. Entry `index.html` → `/Source/App/main.ts`. `dist/` build output.
- Game engine is Phaser. Use state machine pattern for state management; separate visual part from logical model; component-based units/model; ECS (miniplex) for game logic; services for state/saving; Phaser only in View; `@App`/`@Infrastructure` only.

Original short rules from `code_rules.md` (kept verbatim):

```text
для управления состоянием используй паттерн стейт машина
разделяй визуальную часть и логическую модель.
для юнитов и модели используй компонентный подход для будущей расширяемости
для игровой логики используй подход ECS например библиотеку miniplex
для логики как сохранение состояния — используй сервисы

вся логика, навигация и обработка UI — через дерево async-команд от единственного root-команды (см. command_tree_architecture.md); команды общаются только через `CommandContext` и сервисы; ECS — симуляция, которую драйвят команды; Phaser только во View

ИГРОВОЙ ДВИЖОК Phaser
```

- Boot CREATE precedes the root command. Level selection uses ContentKey, LevelSelectionKey and ProgressKey. Only first place completes a level.

## Content

- JSON lives in `Assets/configs/` and `Assets/levels/`. Reuse `Source/App/config/content/` readers and `validateLoadout` for submitted builds. Keep browser I/O in `browser.ts`. Project saves use the loopback Vite dev plugin in tools/saveLevel.ts. Test writes against temporary directories.

## Command tree

- All app-level logic (startup, navigation, screens, button handling, game flow, dialogs) is a **command** extending `Command` from `@Infrastructure/command`.
- **One tree, one root.** Only `RootCommand` is started from outside: `startRootCommand(...)` in `main.ts`. Never start a second root.
- **Parent is the factory.** Any other command is created by its parent and started via `this.runChild(new X())` (await result), `this.tryRunChild(...)`, or `this.startChild(new X())` (no wait).
- Commands are small and named by what they do: `<Verb><Object>Command`, one class per file under `Source/App/commands/<feature>/`. `app/RootCommand`, `app/AppStateCommand`, feature commands; context keys in `Source/App/commands/contextKeys.ts`.
- Commands **never inspect the tree**: no parent/sibling lookup, no passing command references. Communicate only through `this.context` and services in it. Services do not start commands and do not know about the tree.
- Long waits only via lifetime-aware helpers: `waitFor`, `wait(promise)`, `nextFrame`, `delay`, `runChild`, `tryRunChild`. No bare `await` of long promises.
- `this.signal` is the command lifetime: fires on `completed`, `failed`, and `aborted`. Bind background subscriptions to it.
- Errors propagate: `runChild` throws `CommandFailedError` for a failed child; abort is `{ ok: false, reason: 'aborted' }`. Catch in the feature root command; use `tryRunChild` where failure is an expected branch. **Never swallow `CommandAbortedError`.** `startChild` does not propagate failure; check `child.result`.
- Timeout / cancel a child: `runChild(child, { signal })`, e.g. `AbortSignal.timeout(ms)` or `AbortController` bound to a cancel button.
- Temporary context entries: `context.put(Key, v)` + `addDisposer(() => context.remove(Key))`. `put` + `addDisposer(remove)`.
- Gameplay state lives in ECS components, not in context or command fields. Simulation game state is not put in context. A command may enqueue `Event*` / `Request*`; systems never start commands.
- `StateCommand<K>` + `StateRequests<K>` for state machines on commands; switch with `context.get(RequestsKey).request(key)`. Requesting current key restarts; several per frame — last wins. `SceneService`, `NavigationService`, `PauseService`. `NavigationService.request('Base' | 'Game')`.
- Debug: `__commandTree()` in dev browser console dumps live tree; override `debugInfo()`. `dumpCommandTree()`.
- **Adding a command:** create `Source/App/commands/<feature>/<Name>Command.ts`; implement `protected async execute()`; new keys → `contextKeys.ts`; new services → `Source/App/services/`, registered by `RootCommand` or owning command; start from parent; update `command_tree_architecture.md` § tree when top-level tree changes; update `command_tree_architecture.md` + `Architecture.md` in same change when pattern changes.

### View / UI

- History holds a pause while open and lists only the player's matches. Replay runs on a separate visual clock over frozen round rows, shows numbers with one decimal, and stays open until Close. After Skip or completion, the timeline controls HP, time and the static log without direct log scrolling or animations.

- View (`Source/App/view/`) only builds Phaser objects: empty host scenes, UI wrappers (`ui/`). No logic, no service calls, no `onClick` handlers with logic.
- Screen command pattern: `wait(sceneService.show(...))` → build UI → put handles in context → `await this.waitFor(r => onButtonClick(button, r))` → react / `runChild` / `navigation.request(...)`.
- `onButtonClick` returns unsubscribe; `waitFor` guarantees unsubscription; no double-click protection needed.
- **Default font for ALL labels**: `RoundsBlack` (`Assets/fonts/RoundsBlack.ttf`, `BootScene` `load.font`, `FONT_FAMILY='RoundsBlack'`, `gameTextStyle`); `scene.add.text` only via `addGameText`.
- Services: `Source/App/services/`, stored in context, registered by `RootCommand`; know nothing about tree; do not start commands. `SceneService`, `NavigationService`, `PauseService`; keys in `Source/App/commands/contextKeys.ts`.

- Gameplay commands use `TournamentSessionKey` with their lifetime signal. Clear on retry. The session owns the gameplay worker and the latest report.

- Game owns the loadout world through LoadoutSessionKey. Start with free strike and keep selected nodes connected on edits. Preserve picks on reset and discard the draft on scene exit.

- Record the final rank before Summary. Skip cancels only the clash sequence. Retry keeps the ordered draft and clears the tournament report.

- Guard editor imports with Vite DEV and `?dev=1`. Playtest uses in-memory selection and never records completion.

## ECS conventions

- `runTournament` owns the competition world. Keep main points fixed during playoffs. Use player selectors for presentation and retain canonical match order for replay.

- Use `runSeries` for Best-of-X. Pass the same attempt seed to all pairings in a tournament. Keep scoring in `scoreRoundSystem` and tournament points separate.

- Second forms trigger once per round after damage and before healing. Apply their modifiers on the next tick. Replay both current and maximum HP.

- Combat uses a fresh world via `initializeRound` and round-local IDs. Only units currently carry base/current stats. Timed modifiers are ECS-only. JSON passives are permanent. `stepCombat` owns `finishTick`, including on the terminal tick.

- Simulation logic lives in ECS (miniplex under `Source/App/ecs/`), not views. Portable helpers under `Source/Infrastructure/ecs/` (no `@App` imports).
- **Data only in components**: plain interfaces/types with no methods. **Logic only in systems**: exported functions taking world/params and mutating component data.
- Feature-driven: colocate related components + systems under `ecs/features/<feature>/`. No mega `components.ts` / flat `systems` dump.
- Wire new systems into existing tick pipeline from the model, **not** from views. Commands drive the world; systems don't start commands; view never sees the world; ECS systems communicate only through components.
- **Document every ECS change** in `ecs_map.md` (feature → components → systems, what each does), in same change. Update `Architecture.md` for architecture changes.
- Naming — function, not role: capability names (`ComponentVelocity`, `ComponentHealth`), not entity roles (`ComponentHero`, `ComponentEnemy`).
- **One component = one value**: prefer one scalar/one concern per component; compose entities.
- `Tag*` marker no payload (name starts `Tag`, e.g. `TagDestroyed`, `TagPlayerControlled`). `Event*` one tick/frame/cycle then cleanup (name starts `Event`, e.g. `EventCollided`, `EventDamageApplied`). Event cleanup removes spent `Event*`.
- **Entity deletion only via `TagDestroyed`**: never `world.remove`/despawn ad hoc. Add `TagDestroyed`; dedicated `destroySystem` runs **last**. Order: normal systems → event consumers → event cleanup → `destroySystem`. `GAME_EVENT_KEYS` in `Source/App/ecs/tick.ts`; `finishTick` = event cleanup → `destroySystem` last.
- **Game data lives on entity components**: score, HP, inventory, cooldowns, spawns, timers, flags, session progress affecting simulation → components on right entities, not ad-hoc maps/services/views/god objects. Prefer plain values. No second source of truth.
- ECS systems do not start commands; a command drives the world and waits for outcomes.

- Keep island evolution in `Source/App/generator/` independent of Phaser and commands. Reuse shared loadout validation and compact tournaments. Bind IslandPoolService.run to the owning command signal and exhaust all unique legal builds before repeating opponents.

## Docs synchronization

- Before architecture work read `Architecture.md`; before command-tree work read `command_tree_architecture.md`.
- After architecture changes update `Architecture.md` in same change; ECS inventory update `ecs_map.md`; command pattern update `command_tree_architecture.md`; keep factual and short; align `code_rules.md`.

## Step verification + doc sync

- vitest for pure logic + ECS systems + command helpers; `*.test.ts`; tested modules **no Phaser**; `StateRequests`, `PauseService`, `TagDestroyed`, `Event*`, `Request*`, `destroySystem`.
- `npm run build`, `npm test` (`npm.cmd` on Windows; no `&&`); `__commandTree`; **no swallow `CommandAbortedError`**; `noUnusedLocals`, `noUnusedParameters`, strict.
- `TagDestroyed`; `Event*`; `Request*`; `destroySystem` last; event cleanup; **no ad-hoc `world.remove`**; `TagDestroyed` only despawn. `Event*`/`Request*` inside ECS are not commands.
- Update in same change: `ecs_map.md`, `Architecture.md`, `command_tree_architecture.md`, `code_rules.md`, `AGENTS.md`.
- No servers left running.

## Build / verification

- Package scripts: `npm run dev`, `npm run build` (`tsc && vite build` → `dist/`, typechecks tests), `npm run preview`, `npm test` (`vitest run`), `npm run test:watch`.
- `npm run build` clean; `npm test` green. Tests `Source/**/*.test.ts`, vitest node env; tested modules must not import Phaser. `tsc` typechecks tests too; tests not bundled.
- `Source/vite-env.d.ts` `vite/client`; `import.meta.env.DEV` for `__commandTree`. `tsconfig` strict, `noUnusedLocals`, `noUnusedParameters`, ES2022, `@App/*`/`@Infrastructure/*` paths.
- Windows PowerShell: use `npm.cmd` if `npm.ps1` execution policy blocks; avoid `&&` in PowerShell (`;` or separate calls).

## Stop local servers after use

When starting any local server for verification or demos (`npm run dev`, Vite, `python -m http.server`, `npx serve`, webpack-dev-server, etc.), **stop it before ending the turn**.

- Prefer short-lived checks; do not leave background servers running.
- Stop by killing PID from shell session or port owner. Do not assume user will Ctrl+C agent-started background servers.
- If server was started earlier in same conversation and no longer needed, stop before finishing.

PowerShell example:

```powershell
Stop-Process -Id <pid> -Force
# or by port:
Get-NetTCPConnection -LocalPort 5173 |
  Select-Object -ExpandProperty OwningProcess -Unique |
  ForEach-Object { Stop-Process -Id $_ -Force }
```

## Working in this repo

- Do not modify `node_modules`, `dist`, generated outputs, or assets unless the task explicitly requires it. Do not delete files without need; preserve unrelated user changes. `AGENTS.md` is OpenCode persistent instruction; `.cursor/rules` remains source/original Cursor rules.

Run editor write checks on temporary copies. Keep seeded prototype regression tests in Source/App/services/prototype.test.ts.
