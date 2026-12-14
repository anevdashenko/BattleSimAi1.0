import { CommandContext } from '@Infrastructure/command/CommandContext';
import type {
  ChildOptions,
  ChildResult,
  CommandResult,
  CommandStatus,
} from '@Infrastructure/command/types';

/** Thrown into `execute` by abort-aware waits when the command ends (usually by abort). */
export class CommandAbortedError extends Error {
  constructor() {
    super('Command aborted');
    this.name = 'CommandAbortedError';
  }
}

/**
 * Thrown by `runChild` when the child failed. Nested failures build a path in the message:
 * "MainMenuCommand failed: StartNewRunCommand failed: <original>".
 */
export class CommandFailedError extends Error {
  constructor(
    readonly command: string,
    readonly error: unknown,
  ) {
    super(`${command} failed: ${error instanceof Error ? error.message : String(error)}`, {
      cause: error,
    });
    this.name = 'CommandFailedError';
  }
}

let launchRoot: <R>(root: Command<R>, context: CommandContext) => Promise<CommandResult<R>>;
let dumpActiveTree: () => string;

/**
 * Base node of the command tree.
 * - Only the root is started from outside (`startRootCommand`); every other command
 *   is created by its parent and started via `runChild` / `tryRunChild` / `startChild`.
 * - `abort()` cascades to all descendants, then runs this command's disposers.
 * - `signal` is the command's lifetime: it fires when the command ends for any reason.
 * - Commands talk to each other only through `context` and services in it,
 *   never by walking the tree.
 */
export abstract class Command<TResult = void> {
  private static activeRoot: Command<unknown> | null = null;

  static {
    launchRoot = <R>(root: Command<R>, context: CommandContext) => {
      if (Command.activeRoot !== null) {
        throw new Error('Command tree: a root command is already running');
      }
      Command.activeRoot = root;
      const result = root.launch(context, null);
      void result.then(() => {
        Command.activeRoot = null;
      });
      return result;
    };
    dumpActiveTree = () => Command.activeRoot?.dumpTree() ?? '(no active command tree)';
  }

  private statusValue: CommandStatus = 'idle';
  private contextValue: CommandContext | null = null;
  private parent: Command<unknown> | null = null;
  private readonly children = new Set<Command<unknown>>();
  private readonly disposers: Array<() => void> = [];
  private readonly controller = new AbortController();
  private resultValue: Promise<CommandResult<TResult>> | null = null;
  private settle: { resolve(result: CommandResult<TResult>): void } | null = null;

  /** Debug name; defaults to the class name. */
  get name(): string {
    return this.constructor.name;
  }

  get status(): CommandStatus {
    return this.statusValue;
  }

  /** Resolves once the command completes, fails or is aborted. */
  get result(): Promise<CommandResult<TResult>> {
    if (this.resultValue === null) {
      throw new Error(`${this.name}: not started`);
    }
    return this.resultValue;
  }

  /** The command's own work. Use abort-aware waits so abort interrupts it promptly. */
  protected abstract execute(): Promise<TResult>;

  protected get context(): CommandContext {
    if (this.contextValue === null) {
      throw new Error(`${this.name}: context is available only after start`);
    }
    return this.contextValue;
  }

  /** Lifetime signal: aborted when this command ends (completed, failed or aborted). */
  protected get signal(): AbortSignal {
    return this.controller.signal;
  }

  /** Extra text for `dumpTree` (e.g. current state). */
  protected debugInfo(): string {
    return '';
  }

  /** Live subtree from this command: name, status and debug info, children indented. */
  dumpTree(): string {
    const lines: string[] = [];
    this.scanTree(lines, '');
    return lines.join('\n');
  }

  /** Abort this command and its whole subtree. No-op when already finished. */
  abort(): void {
    if (this.statusValue === 'idle') {
      this.statusValue = 'aborted';
      return;
    }
    this.finish({ ok: false, reason: 'aborted' });
  }

  /**
   * Start a child and wait for it. The parent acts as the child's factory.
   * A failed child throws CommandFailedError (propagates up to whoever catches it);
   * an aborted child returns `{ ok: false, reason: 'aborted' }`.
   */
  protected async runChild<R>(child: Command<R>, options?: ChildOptions): Promise<ChildResult<R>> {
    const result = await this.tryRunChild(child, options);
    if (result.ok || result.reason === 'aborted') {
      return result;
    }
    throw new CommandFailedError(child.name, result.error);
  }

  /** Like `runChild`, but never throws for the child: returns the full CommandResult. */
  protected tryRunChild<R>(child: Command<R>, options?: ChildOptions): Promise<CommandResult<R>> {
    return this.wait(this.startChild(child, options).result);
  }

  /**
   * Start a child without waiting (parallel branches, state machines).
   * Its failure is not propagated automatically: check `child.result` if it matters.
   */
  protected startChild<R>(child: Command<R>, options: ChildOptions = {}): Command<R> {
    if (this.statusValue !== 'running') {
      throw new Error(`${this.name}: cannot start a child while ${this.statusValue}`);
    }
    void child.launch(this.context, this);

    const external = options.signal;
    if (external !== undefined) {
      if (external.aborted) {
        child.abort();
      } else {
        const onAbort = (): void => child.abort();
        external.addEventListener('abort', onAbort, { once: true });
        void child.result.then(() => external.removeEventListener('abort', onAbort));
      }
    }
    return child;
  }

  /**
   * Wait for a callback-style event (button click, scene event, service notification).
   * `subscribe` returns an unsubscribe function; it is always called on resolve or abort.
   */
  protected waitFor<T>(subscribe: (resolve: (value: T) => void) => () => void): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const signal = this.signal;
      if (signal.aborted) {
        reject(new CommandAbortedError());
        return;
      }
      let done = false;
      let unsubscribe = (): void => {};
      const cleanup = (): void => {
        done = true;
        signal.removeEventListener('abort', onAbort);
        unsubscribe();
      };
      const onAbort = (): void => {
        cleanup();
        reject(new CommandAbortedError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      const off = subscribe((value) => {
        if (done) {
          return;
        }
        cleanup();
        resolve(value);
      });
      if (done) {
        off();
      } else {
        unsubscribe = off;
      }
    });
  }

  /** Await a promise, but reject with CommandAbortedError as soon as the command ends. */
  protected wait<T>(promise: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const signal = this.signal;
      if (signal.aborted) {
        reject(new CommandAbortedError());
        return;
      }
      const onAbort = (): void => reject(new CommandAbortedError());
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        (value) => {
          signal.removeEventListener('abort', onAbort);
          resolve(value);
        },
        (error: unknown) => {
          signal.removeEventListener('abort', onAbort);
          reject(error);
        },
      );
    });
  }

  protected nextFrame(): Promise<void> {
    return this.waitFor<void>((resolve) => {
      const id = requestAnimationFrame(() => resolve());
      return () => cancelAnimationFrame(id);
    });
  }

  protected delay(ms: number): Promise<void> {
    return this.waitFor<void>((resolve) => {
      const id = setTimeout(() => resolve(), ms);
      return () => clearTimeout(id);
    });
  }

  /** Cleanup run once when the command ends for any reason (LIFO, after children are aborted). */
  protected addDisposer(dispose: () => void): void {
    if (this.statusValue !== 'running') {
      dispose();
      return;
    }
    this.disposers.push(dispose);
  }

  private launch(context: CommandContext, parent: Command<unknown> | null): Promise<CommandResult<TResult>> {
    if (this.statusValue !== 'idle') {
      throw new Error(`${this.name}: already started (${this.statusValue})`);
    }
    this.contextValue = context;
    this.parent = parent;
    parent?.children.add(this);
    this.statusValue = 'running';
    this.resultValue = new Promise<CommandResult<TResult>>((resolve) => {
      this.settle = { resolve };
    });
    void this.runExecute();
    return this.resultValue;
  }

  private async runExecute(): Promise<void> {
    try {
      const value = await this.execute();
      this.finish({ ok: true, value });
    } catch (error) {
      this.finish(
        error instanceof CommandAbortedError
          ? { ok: false, reason: 'aborted' }
          : { ok: false, reason: 'failed', error },
      );
    }
  }

  /** Order: children aborted → lifetime signal fired → disposers (LIFO) → detach → result. */
  private finish(result: CommandResult<TResult>): void {
    if (this.statusValue !== 'running') {
      return;
    }
    this.statusValue = result.ok ? 'completed' : result.reason;

    for (const child of [...this.children]) {
      child.abort();
    }
    this.controller.abort();
    while (this.disposers.length > 0) {
      const dispose = this.disposers.pop()!;
      try {
        dispose();
      } catch (error) {
        console.error(`[command] ${this.name}: disposer failed`, error);
      }
    }
    this.parent?.children.delete(this);

    // Log once at the origin; propagated failures arrive wrapped in CommandFailedError.
    if (!result.ok && result.reason === 'failed' && !(result.error instanceof CommandFailedError)) {
      console.error(`[command] ${this.name} failed`, result.error);
    }
    this.settle?.resolve(result);
  }

  private scanTree(lines: string[], indent: string): void {
    const info = this.debugInfo();
    lines.push(`${indent}${this.name} [${this.statusValue}]${info === '' ? '' : ` ${info}`}`);
    for (const child of this.children) {
      child.scanTree(lines, `${indent}  `);
    }
  }
}

/** The only way to start a command without a parent. One tree, one root at a time. */
export function startRootCommand<R>(
  root: Command<R>,
  context: CommandContext = new CommandContext(),
): Promise<CommandResult<R>> {
  return launchRoot(root, context);
}

/** Text dump of the running command tree (for debugging). */
export function dumpCommandTree(): string {
  return dumpActiveTree();
}
