import { Command } from '@Infrastructure/command/Command';
import type { ContextKey } from '@Infrastructure/command/CommandContext';

/**
 * Service through which any command asks a StateCommand to switch state.
 * Last request in a frame wins.
 */
export class StateRequests<K extends string> {
  private pending: K | null = null;

  request(key: K): void {
    this.pending = key;
  }

  take(): K | null {
    const key = this.pending;
    this.pending = null;
    return key;
  }
}

export type StateCommandDef<K extends string> = {
  /** State key → factory of the command that runs while in that state. */
  states: Record<K, () => Command<unknown>>;
  initial: K;
  /** Context key of the StateRequests service this machine listens to. */
  requests: ContextKey<StateRequests<K>>;
};

/**
 * State machine inside the command tree: runs the state's command as a child,
 * polls StateRequests every frame, aborts the current child and starts the requested one.
 * Requesting the current key restarts it. Runs until aborted.
 */
export class StateCommand<K extends string> extends Command {
  private currentKey: K;

  constructor(private readonly def: StateCommandDef<K>) {
    super();
    this.currentKey = def.initial;
  }

  get state(): K {
    return this.currentKey;
  }

  protected override debugInfo(): string {
    return `state=${this.currentKey}`;
  }

  protected async execute(): Promise<void> {
    const requests = this.context.get(this.def.requests);
    let current = this.enter(this.def.initial);
    for (;;) {
      await this.nextFrame();
      const next = requests.take();
      if (next === null) {
        continue;
      }
      current.abort();
      current = this.enter(next);
    }
  }

  private enter(key: K): Command<unknown> {
    this.currentKey = key;
    return this.startChild(this.def.states[key]());
  }
}
