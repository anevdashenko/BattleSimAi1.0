/**
 * Game pause as a set of holders: paused while anyone holds it.
 * A counter, not a flag, so one dialog closing does not unpause another.
 */
export class PauseService {
  private readonly holders: { reason: string }[] = [];

  get isPaused(): boolean {
    return this.holders.length > 0;
  }

  /** Current holders, for debugging. */
  get reasons(): readonly string[] {
    return this.holders.map((holder) => holder.reason);
  }

  /** Take the pause; returns an idempotent release (fits `Command.addDisposer`). */
  acquire(reason: string): () => void {
    const holder = { reason };
    this.holders.push(holder);
    return () => {
      const index = this.holders.indexOf(holder);
      if (index !== -1) {
        this.holders.splice(index, 1);
      }
    };
  }
}
