import { BinaryHeap } from '@Infrastructure/grid/binaryHeap';
import { createRng } from '@Infrastructure/random/rng';
import { describe, expect, it } from 'vitest';

describe('BinaryHeap', () => {
  it('pops in ascending order', () => {
    const rng = createRng(1);
    const values = Array.from({ length: 500 }, () => rng.nextInt(0, 100));
    const heap = new BinaryHeap<number>((a, b) => a - b);
    values.forEach((value) => heap.push(value));
    const popped: number[] = [];
    while (heap.size > 0) {
      popped.push(heap.pop()!);
    }
    expect(popped).toEqual([...values].sort((a, b) => a - b));
  });

  it('returns undefined when empty', () => {
    expect(new BinaryHeap<number>((a, b) => a - b).pop()).toBeUndefined();
  });

  it('respects a secondary key in the comparator (tie-break)', () => {
    const heap = new BinaryHeap<{ f: number; id: number }>((a, b) => a.f - b.f || a.id - b.id);
    [{ f: 1, id: 3 }, { f: 1, id: 1 }, { f: 0, id: 9 }, { f: 1, id: 2 }].forEach((item) => heap.push(item));
    expect([heap.pop(), heap.pop(), heap.pop(), heap.pop()].map((item) => item!.id)).toEqual([9, 1, 2, 3]);
  });
});
