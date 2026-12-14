/** Typed key into CommandContext. Identity is the key object, name is for errors/debug. */
export type ContextKey<T> = {
  readonly name: string;
  /** Phantom field: carries T for type inference only. */
  readonly __type?: T;
};

export function createContextKey<T>(name: string): ContextKey<T> {
  return { name };
}

/**
 * Shared bag of the command tree: services, UI handles, data passed between commands.
 * One instance per tree; commands put / get / take / remove by typed keys.
 */
export class CommandContext {
  private readonly values = new Map<ContextKey<unknown>, unknown>();

  put<T>(key: ContextKey<T>, value: T): void {
    this.values.set(key, value);
  }

  has<T>(key: ContextKey<T>): boolean {
    return this.values.has(key);
  }

  /** Throws when the key is missing: a missing dependency is a wiring bug. */
  get<T>(key: ContextKey<T>): T {
    if (!this.values.has(key)) {
      throw new Error(`CommandContext: missing "${key.name}"`);
    }
    return this.values.get(key) as T;
  }

  tryGet<T>(key: ContextKey<T>): T | undefined {
    return this.values.get(key) as T | undefined;
  }

  /** get + remove. */
  take<T>(key: ContextKey<T>): T {
    const value = this.get(key);
    this.values.delete(key);
    return value;
  }

  remove<T>(key: ContextKey<T>): boolean {
    return this.values.delete(key);
  }
}
