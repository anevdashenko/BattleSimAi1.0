/**
 * Generic finite state machine driven by a transition table.
 * States and events are provided by the host app.
 */
export type TransitionTable<S extends string, E extends string> = Record<
  S,
  Partial<Record<E, S>>
>;

export function transitionFromTable<S extends string, E extends string>(
  table: TransitionTable<S, E>,
  from: S,
  eventType: E,
): S | null {
  return table[from][eventType] ?? null;
}

export class StateMachine<S extends string, E extends { type: string }> {
  private current: S;
  private readonly table: TransitionTable<S, E['type'] & string>;

  constructor(table: TransitionTable<S, E['type'] & string>, initial: S) {
    this.table = table;
    this.current = initial;
  }

  get state(): S {
    return this.current;
  }

  send(event: E): S | null {
    const next = transitionFromTable(this.table, this.current, event.type as E['type'] & string);
    if (next === null) {
      return null;
    }
    this.current = next;
    return next;
  }

  reset(to: S): void {
    this.current = to;
  }
}
