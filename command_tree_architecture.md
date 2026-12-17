# Command Tree Architecture

The project's architectural pattern: **the whole application is driven by a tree of async commands growing from a single root command**. Layers and stack: [`Architecture.md`](Architecture.md); ECS: [`ecs_map.md`](ecs_map.md).

Code: `Source/Infrastructure/command/` (base, portable), `Source/App/commands/` (project commands), `Source/App/services/` (services).

## 1. Essence

- All top-level logic (startup, navigation, screens, UI, button handling, dialogs) is **commands**.
- A command can start child commands → this forms a **command tree**.
- Commands are **async**, return a **result** and can be **aborted**; an abort cascades and shuts down the whole subtree.
- The application starts with **one root command**, which unfolds everything else. There is always **one tree from one root**.
- Gameplay (simulation) runs in **ECS**, but a command drives it. ECS systems never start commands.

Current project tree:

```
RootCommand                         owns scene, navigation, pause, content, selection and progress services
└── AppStateCommand                 StateCommand<'Base' | 'Game'>: Base ↔ Game
    ├── BaseCommand                 scene Base
    │   ├── SelectLevelCommand   manifest → selection → validation → Game
    │   └── OpenEditorCommand    development only, ?dev=1
    │       ├── EditLevelCommand
    │       ├── ReviewTreeCommand
    │       │   └── InspectSkillCommand
    │       ├── GenerateLevelCommand
    │       └── PreviewLevelCommand
    │           └── SaveLevelCommand
    └── GameCommand                 scene Game → session services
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

Both scene commands show their scene via `SceneService`. `SelectLevelCommand` owns the grid, retries failed loads and requests Game after successful validation. `GameCommand` registers `TournamentSessionKey`, `LoadoutSessionKey` and `GameRequestsKey` for one visit. Start requests Simulating after ECS validation. RunTournamentCommand records normal play completion before Summary. Skip aborts the current clash via an external signal and ends the sequence. Retry clears the report and resets the lock before requesting Setup. Exiting disposes both sessions and removes all three keys. Feature logic is added as child commands of the relevant scene command.

## 2. Principles

1. **One command — one action.** A command is small; its meaning is expressed in its name (`RootCommand`, `AppStateCommand`, `BaseCommand`).
2. **Only one root.** Only the root command is created and started independently (via `startRootCommand`). Starting the root a second time is an error.
3. **The parent is the children's factory.** Any other command is created by its parent and started only through the base class (`runChild` / `startChild` / `tryRunChild`). This way the child receives the context and is embedded in the tree.
4. **Commands do not know the tree.** A command does not look up its parent, siblings or other commands' children. Each works independently.
5. **Communication goes through the context and services.** Need an object — take it from the context. Need to ask another part of the tree to do something — write to a service.
6. **Abort cascades.** An aborted command aborts all its descendants and cleans up everything it created.
7. **UI is driven by commands.** Showing a screen, waiting for clicks and reacting to them happen in commands; the view only builds objects.
8. **Commands are a separate layer.** They live in `Source/App/commands/<feature>/` and are not mixed with scenes, ECS or services.

## 3. Base command `Command<TResult>`

All commands extend `Command` (`Source/Infrastructure/command/Command.ts`).

Lifecycle: `idle → running → completed | failed | aborted`.

| Member | Visibility | Purpose |
|---|---|---|
| `execute(): Promise<TResult>` | protected abstract | The command's work. The return value is the result. |
| `abort()` | public | Abort the command and its whole subtree. |
| `status`, `result` | public | Status and `Promise<CommandResult<TResult>>`. |
| `dumpTree()` | public | Text dump of the live subtree (see § 4.4). |
| `context` | protected | The tree's shared context. |
| `signal` | protected | `AbortSignal` — the command's **lifetime**: fires on any completion of the command. |
| `runChild(child, options?)` | protected | Start a child and wait for it; a child's `failed` is rethrown (§ 4.2). |
| `tryRunChild(child, options?)` | protected | Same, but without throwing: returns the full `CommandResult`. |
| `startChild(child, options?)` | protected | Start a child without waiting (parallel branches, state machine). |
| `waitFor(subscribe)` | protected | Wait for a callback (click, scene event, service signal); unsubscription is guaranteed. |
| `wait(promise)` | protected | Wait for a promise, but exit immediately once the command has finished. |
| `nextFrame()`, `delay(ms)` | protected | Wait for a frame / time, lifetime-aware. |
| `addDisposer(fn)` | protected | Cleanup on any completion of the command. |
| `debugInfo()` | protected | Extra text for the tree dump (e.g. the current state). |

`options` when starting a child: `{ signal?: AbortSignal }` — an additional cancellation source (§ 4.3).

Command completion (success, error or abort) always proceeds in the same order:

1. still-running children are aborted;
2. `signal` fires (end of lifetime);
3. disposers run in reverse order (LIFO);
4. the command detaches from its parent;
5. `result` resolves.

```typescript
export class SomeCommand extends Command {
  protected async execute(): Promise<void> {
    const scene = await this.wait(this.context.get(SceneServiceKey).show('Base'));
    await this.waitFor<void>((resolve) => onButtonClick(button, resolve));
    this.context.get(NavigationKey).request('Game');
  }
}
```

## 4. Result and abort

```typescript
type CommandResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: 'aborted' }
  | { ok: false; reason: 'failed'; error: unknown };
```

### 4.1. Abort and lifetime

- An exception from `execute` → `failed`. An abort is not an error, it is `aborted`.
- `abort()` is synchronous: children are aborted, `signal` fires, disposers run, `result` resolves as `aborted`. Pending `waitFor` / `wait` / `nextFrame` / `delay` inside `execute` throw `CommandAbortedError`, and `execute` exits.
- `signal` is the **lifetime**, not just abort: it fires on `completed` and on `failed` too. Everything bound to `signal` (subscriptions, `fetch`, background waits) shuts down together with the command. Check `status` for the completion reason.
- **Any long wait inside a command goes only through lifetime-aware methods** (`waitFor`, `wait`, `nextFrame`, `delay`, `runChild`, `tryRunChild`). A bare `await somePromise` will not be interrupted in time.
- If a command is aborted while waiting on `runChild` / `tryRunChild`, the wait throws `CommandAbortedError` — code after the `await` will not run.
- Background waits without `await` (`void this.delay(...)`) must catch `CommandAbortedError` themselves, otherwise an unhandled rejection occurs when the command completes.

### 4.2. Error policy

Errors **propagate** up the tree; abort is a **result**:

| Child finished as | `runChild` | `tryRunChild` |
|---|---|---|
| `completed` | `{ ok: true, value }` | `{ ok: true, value }` |
| `aborted` | `{ ok: false, reason: 'aborted' }` | `{ ok: false, reason: 'aborted' }` |
| `failed` | throws `CommandFailedError` | `{ ok: false, reason: 'failed', error }` |

- An uncaught `CommandFailedError` fails the parent too, and so on up to whoever catches it (or up to the root).
- `CommandFailedError` stores the command name and the original error (`error`, `cause`); as it propagates, the message accumulates the path.
- An error is logged **once — where it originated** (`[command] X failed`). Rethrown `CommandFailedError`s are not logged again.
- Catching errors is recommended in the **feature root command**; lower down — only if there is a meaningful fallback.
- `tryRunChild` is for places where a child's failure is an expected branch (optional loading, "try and continue").
- `startChild` does not propagate errors: a background child's failure is logged, and the parent checks `child.result` itself if needed.
- Never swallow `CommandAbortedError` (`catch { if (e instanceof CommandAbortedError) throw e; ... }`).

### 4.3. External cancellation of a child

`runChild` / `tryRunChild` / `startChild` accept `{ signal }` — an additional cancellation source. The child is aborted if the parent is aborted **or** the passed signal fires. For the parent this is an ordinary `aborted` result; the parent itself keeps working.

```typescript
// cancel by button
const cancel = new AbortController();
this.addDisposer(onButtonClick(screen.cancelButton, () => cancel.abort()));
const search = await this.runChild(new SearchCommand(), { signal: cancel.signal });
```

### 4.4. Tree dump

- `command.dumpTree()` — the command's live subtree: name, status, `debugInfo()`, indented children.
- `dumpCommandTree()` — dump of the whole active tree from the root.
- In the dev build, `__commandTree()` is available in the browser console — prints and returns the dump.

```
RootCommand [running]
  AppStateCommand [running] state=Base
    BaseCommand [running]
      SelectLevelCommand [running]
```

Completed commands do not appear in the dump. A command hanging in the tree that should have finished is a sign of a leak. To add your own data to the dump, override `debugInfo()`.

## 5. Context

The `CommandContext` shared by the whole tree is a "dumping ground": you can put into it, get, take (get + remove) and remove.

```typescript
export const NavigationKey = createContextKey<NavigationService>('Navigation');

this.context.put(NavigationKey, service);        // put
this.context.get(NavigationKey);                 // get (missing key → error)
this.context.tryGet(NavigationKey);              // get or undefined
this.context.take(NavigationKey);                // take: get + remove
this.context.remove(NavigationKey);              // remove
```

- Keys are typed and declared in `Source/App/commands/contextKeys.ts`.
- What goes in: services (put by the root at startup), screen UI handles (buttons), data one command prepares for others.
- Whoever put something temporary removes it: `put` + `addDisposer(() => remove)`.
- Simulation game state is **not** put in the context — it lives in ECS components (see [`ecs_map.md`](ecs_map.md)). The context may hold a reference to the ECS world.

## 6. Services

Services are the link between independent commands. A service lives in the context and accepts requests / stores shared data; commands write to it and read from it without knowing anything about each other.

- `NavigationService` (`StateRequests<SceneId>`) — requests to change the application state; `AppStateCommand` polls it.
- `SceneService` — show a Phaser scene (fade out → stop other scenes → start → wait for `create` → `waitForDefaultFont` `RoundsBlack` → fade in); `currentScene`.
- `PauseService` — pause as a set of holders: `acquire(reason)` → release function; `isPaused` while anyone holds it. Any modal dialog over the simulation holds the pause for its whole lifetime: `this.addDisposer(pause.acquire('…'))`.
- Further services under `Source/App/services/`, registered by `RootCommand` (or by the command that owns their lifetime).

Services do not start commands and do not know about the tree. A service without Phaser is portable; a service that needs Phaser (`SceneService`) receives the dependency in its constructor from the root.

Content loading from a command uses `this.wait(loadCatalog(this.signal))` or the corresponding index and level adapters. Handle validation issues in the feature command. The readers never start commands.

## 7. UI in commands

Screen pattern:

1. the command shows a scene / dialog through a service;
2. builds the UI (view function `build*Screen(scene)`, `build*Window(scene)`), receives UI handles;
3. (for screens) puts handles into the context (the screen's child commands may use them) + `addDisposer(remove)`;
4. waits for a click via `waitFor(resolve => onButtonClick(button, resolve))`;
5. handles the click itself or starts a child command.

Separation:

- **View** (`Source/App/view/`) — only builds objects: container scenes, UI wrappers and theme. No logic, no service calls.
- **Command** — when to show, what to wait for, what to do on click.

Objects created in a scene are destroyed together with the scene when it changes. If a command creates UI that outlives the command itself (a dialog over a live scene), it destroys it in `addDisposer`.

Double-click protection is not needed: `waitFor` unsubscribes after the first trigger.

## 8. State machine on commands

`StateCommand<K>` (`Source/Infrastructure/command/StateCommand.ts`):

- selects the child command factory by state key and starts it (`startChild`);
- polls the `StateRequests<K>` service every frame for a change request;
- if there is a request — aborts the current command (with its subtree) and starts the new state's command;
- if there is no request — keeps spinning;
- requesting the current key restarts the state; several requests per frame — the last one wins;
- runs until aborted.

```typescript
export class AppStateCommand extends StateCommand<SceneId> {
  constructor() {
    super({
      initial: 'Base',
      requests: NavigationKey,
      states: {
        Base: () => new BaseCommand(),
        Game: () => new GameCommand(),
      },
    });
  }
}

// any command in the tree:
this.context.get(NavigationKey).request('Game');
```

Nested state machines are built the same way: their own state type, their own requests service, their own context key. The portable table FSM (`Source/Infrastructure/fsm/stateMachine.ts`, `transitionFromTable`) remains available.

### Editor session

The development branch replaces the level grid while `EditorKey` is present. OpenEditorCommand owns EditorRequestsKey and IslandPoolKey. Editing owns keyboard listeners. Tree reviews the graph before Generating. Both ReviewTreeCommand and EditLoadoutCommand await InspectSkillCommand. Only the player can confirm changes. Cancel aborts the Generating child and its worker pool. Preview requests Game through NavigationKey. The root keeps the draft alive across these transitions. PreviewLevelCommand awaits SaveLevelCommand, prompts on conflict and only starts a requested playtest after success. Failure leaves the preview open.

### Tournament session

Game children access `this.context.get(TournamentSessionKey)`. Await `this.wait(session.run(input, { signal: this.signal, onProgress }))`. Calling `session.clear()` at Retry drops the report and cancels any in-flight job. Game exit disposes the session. A successful child leaves its report available to sibling states. Worker code never starts commands.

PlayReplayCommand renders recorded form activations and HP cap changes. ReplayCursor restores both HP values when seeking.

## 9. Relation to ECS

Tournament orchestration uses the pure `runTournament` driver. The UI receives standings and match projections from its report. Playoff groups and individual matches stay inside the simulation. Combat setup stays in the pure model. For Best-of-X, the model calls `runSeries` once per pairing. Rounds are simulation iterations with ECS result events. They do not create child commands. The driver prepares participants once and calls `runRound` from `@App/services/CombatService`. Each call creates an isolated world internally and returns a report with initial snapshots. Replay uses recorded rows. Cast scheduling runs inside the model through `stepCombat`. Individual skill activations are ECS events.

- ECS is the simulation engine; the command tree is the application's control flow.
- A command creates/prepares the world and starts the tick, then waits for the outcome: via a service, an event or polling in `nextFrame()`.
- When the command is aborted, its disposer stops the tick and cleans up the world.
- A command may put `Event*` / `Request*` into the world; inside the world, systems communicate only through components (see [`ecs_map.md`](ecs_map.md)).
- ECS systems do not start commands and do not know about them.
- **`TagDestroyed`; `Event*`; `Request*`.** `Event*`/`Request*` are one-tick in-world signals (not commands); order: feature systems → event consumers → `eventCleanup` (`GAME_EVENT_KEYS`) → **`destroySystem` last**. **Only `TagDestroyed` despawns; no ad-hoc `world.remove`.** `Event*`/`Request*` inside ECS are **not commands**.

The single-island generator is a synchronous computation outside the command tree. The owning command awaits `this.wait(pool.run(input, { signal: this.signal, onProgress }))`. IslandPoolService terminates every worker on cancellation, failure or success. Starting a new job cancels its predecessor.

## 10. Structure and naming

```
Source/
  Infrastructure/command/     # Command, CommandContext, StateCommand, StateRequests, types (no Phaser / no @App)
  App/
    commands/
      contextKeys.ts          # all context keys
      app/                    # RootCommand, AppStateCommand
      <feature>/              # feature commands: scenes/, ...
    services/                 # services (SceneService, NavigationService, PauseService, ...)
    view/
      scenes/                 # empty Phaser host scenes
      ui/                     # text/button wrappers
    ecs/                      # simulation (world, tick, features)
```

- Command: `<Verb><Object>Command` — `BaseCommand`, `GameCommand`. One class — one file.
- Context key: `<Name>Key`. Service: `<Name>Service`.
- State machine states: a string union (`'Base' | 'Game'`).

## 11. Do / Don't

| Do | Don't |
|---|---|
| Start children via `runChild` / `tryRunChild` / `startChild` | Start a command manually or as a second root |
| Wait via `waitFor` / `wait` / `nextFrame` / `delay` | Bare `await` on long promises, `setTimeout` without unsubscription |
| Let errors propagate, catch at the feature root; `tryRunChild` for expected failures | Swallow with `catch {}` in the middle of the tree, swallow `CommandAbortedError` |
| Child timeout / cancellation via `{ signal }` | `startChild` + manual `abort()` for a timeout |
| Bind background subscriptions to `signal` | Subscriptions that outlive the command |
| Share data through the context, requests through services | Search the tree for parent / siblings, pass references to commands |
| Handle buttons in commands | Hang logic on `onClick` in scenes |
| `put` + `addDisposer(remove)` for temporary data | Leave garbage in the context after the command completes |
| Small command with a descriptive name | A "god" command for the whole screen with all the logic |
| View only builds objects | Service calls / domain logic in scenes |

BrowseHistoryCommand holds the pause and keeps its list mounted while awaiting PlayReplayCommand. Each parent suspends input until its child returns. PlayReplayCommand never ends playback by itself: after Skip or the terminal row it binds timeline input to ReplayCursor.seek until Close and disposes the slider on exit.

The step 16 navigation check verifies that closing history leaves ShowResultsCommand active and returning to the grid removes Game session keys.
