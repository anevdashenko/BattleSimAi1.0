import { createRng, hashString } from '@Infrastructure/random/rng';
import { describe, expect, it } from 'vitest';

const sequence = (seed: number, count: number): number[] => {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng.nextFloat());
};

describe('createRng', () => {
  it('produces the same sequence for the same seed', () => {
    expect(sequence(42, 1000)).toEqual(sequence(42, 1000));
  });

  it('produces different sequences for different seeds', () => {
    expect(sequence(1, 20)).not.toEqual(sequence(2, 20));
  });

  it('nextFloat stays in [0, 1)', () => {
    for (const value of sequence(7, 10_000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it('nextInt covers the whole inclusive range and nothing else', () => {
    const rng = createRng(123);
    const seen = new Set<number>();
    for (let i = 0; i < 10_000; i += 1) {
      const value = rng.nextInt(3, 7);
      expect(value).toBeGreaterThanOrEqual(3);
      expect(value).toBeLessThanOrEqual(7);
      seen.add(value);
    }
    expect([...seen].sort()).toEqual([3, 4, 5, 6, 7]);
  });

  it('nextInt throws on an invalid range', () => {
    expect(() => createRng(1).nextInt(5, 4)).toThrow();
    expect(() => createRng(1).nextInt(0.5, 4)).toThrow();
  });

  it('shuffle returns a permutation without mutating the input', () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const copy = [...input];
    const shuffled = createRng(9).shuffle(input);
    expect(input).toEqual(copy);
    expect([...shuffled].sort((a, b) => a - b)).toEqual(input);
  });

  it('pick throws on an empty array', () => {
    expect(() => createRng(1).pick([])).toThrow();
  });

  it('pickWeighted never picks a zero-weight item', () => {
    const rng = createRng(5);
    const items = [
      { value: 'a', weight: 1 },
      { value: 'never', weight: 0 },
      { value: 'b', weight: 3 },
    ];
    const seen = new Set<string>();
    for (let i = 0; i < 5000; i += 1) {
      seen.add(rng.pickWeighted(items));
    }
    expect(seen).toEqual(new Set(['a', 'b']));
  });

  it('pickWeighted throws when the total weight is not positive', () => {
    expect(() => createRng(1).pickWeighted([{ value: 'a', weight: 0 }])).toThrow();
    expect(() => createRng(1).pickWeighted([])).toThrow();
  });

  it('fork is deterministic and independent of parent consumption', () => {
    const fresh = createRng(77);
    const used = createRng(77);
    for (let i = 0; i < 50; i += 1) {
      used.nextFloat();
    }
    const a = fresh.fork('enemies');
    const b = used.fork('enemies');
    expect(Array.from({ length: 20 }, () => a.nextFloat())).toEqual(
      Array.from({ length: 20 }, () => b.nextFloat()),
    );
  });

  it('fork does not advance the parent', () => {
    const plain = createRng(11);
    const forked = createRng(11);
    forked.fork('x');
    expect(forked.nextFloat()).toBe(plain.nextFloat());
  });

  it('forks with different labels differ', () => {
    const rng = createRng(3);
    const a = rng.fork('a');
    const b = rng.fork('b');
    expect(Array.from({ length: 10 }, () => a.nextFloat())).not.toEqual(
      Array.from({ length: 10 }, () => b.nextFloat()),
    );
  });
});

describe('hashString', () => {
  it('is stable and returns an unsigned 32-bit integer', () => {
    expect(hashString('abc')).toBe(hashString('abc'));
    expect(hashString('abc')).not.toBe(hashString('abd'));
    const value = hashString('anything');
    expect(Number.isInteger(value)).toBe(true);
    expect(value).toBeGreaterThanOrEqual(0);
    expect(value).toBeLessThan(2 ** 32);
  });
});
