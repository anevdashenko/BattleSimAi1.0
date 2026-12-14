/**
 * Deterministic seeded random number generator (mulberry32).
 * All gameplay randomness goes through an Rng passed explicitly; no global state.
 */
export type Rng = {
  /** Float in [0, 1). */
  nextFloat(): number;
  /** Integer in [min, max] inclusive. */
  nextInt(min: number, max: number): number;
  /** true with probability p. */
  chance(p: number): boolean;
  /** Random element; throws on an empty array. */
  pick<T>(items: readonly T[]): T;
  /** New array shuffled with Fisher–Yates; the input is not mutated. */
  shuffle<T>(items: readonly T[]): T[];
  /** Weighted pick; throws if the weight sum is not positive. */
  pickWeighted<T>(items: readonly { value: T; weight: number }[]): T;
  /**
   * Independent sub-generator derived from this generator's original seed and a label.
   * Does not advance this generator, so a stage's output does not depend on how many
   * numbers earlier stages consumed.
   */
  fork(label: string): Rng;
};

export function createRng(seed: number): Rng {
  const originalSeed = seed >>> 0;
  let state = originalSeed;

  const nextFloat = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const nextInt = (min: number, max: number): number => {
    if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) {
      throw new Error(`Rng.nextInt: invalid range [${min}, ${max}]`);
    }
    return min + Math.floor(nextFloat() * (max - min + 1));
  };

  return {
    nextFloat,
    nextInt,
    chance(p) {
      return nextFloat() < p;
    },
    pick(items) {
      if (items.length === 0) {
        throw new Error('Rng.pick: empty array');
      }
      return items[nextInt(0, items.length - 1)]!;
    },
    shuffle(items) {
      const result = [...items];
      for (let i = result.length - 1; i > 0; i -= 1) {
        const j = nextInt(0, i);
        [result[i], result[j]] = [result[j]!, result[i]!];
      }
      return result;
    },
    pickWeighted(items) {
      let total = 0;
      for (const item of items) {
        if (item.weight < 0) {
          throw new Error('Rng.pickWeighted: negative weight');
        }
        total += item.weight;
      }
      if (total <= 0) {
        throw new Error('Rng.pickWeighted: total weight must be positive');
      }
      let roll = nextFloat() * total;
      for (const item of items) {
        if (item.weight === 0) {
          continue;
        }
        roll -= item.weight;
        if (roll < 0) {
          return item.value;
        }
      }
      // Float rounding: fall back to the last item with weight.
      return [...items].reverse().find((item) => item.weight > 0)!.value;
    },
    fork(label) {
      return createRng(hashString(`${originalSeed}:${label}`));
    },
  };
}

/** 32-bit FNV-1a hash of a string. */
export function hashString(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
