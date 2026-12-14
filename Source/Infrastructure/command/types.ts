/** Lifecycle of a command node in the command tree. */
export type CommandStatus = 'idle' | 'running' | 'completed' | 'failed' | 'aborted';

/**
 * Outcome of an async command. Abort is not an error: parents get
 * `{ ok: false, reason: 'aborted' }` and decide what to do next.
 */
export type CommandResult<T = void> =
  | { ok: true; value: T }
  | { ok: false; reason: 'aborted' }
  | { ok: false; reason: 'failed'; error: unknown };

/** Result of `runChild`: failures are thrown as CommandFailedError, abort stays a result. */
export type ChildResult<T = void> =
  | { ok: true; value: T }
  | { ok: false; reason: 'aborted' };

export type ChildOptions = {
  /** Extra abort source for this child (timeout, cancel button); the parent's abort still applies. */
  signal?: AbortSignal;
};
