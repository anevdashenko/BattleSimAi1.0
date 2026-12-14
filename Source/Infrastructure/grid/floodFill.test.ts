import { labelComponents4 } from '@Infrastructure/grid/floodFill';
import { cellIndex, gridFromAscii } from '@Infrastructure/grid/grid';
import { describe, expect, it } from 'vitest';

describe('labelComponents4', () => {
  it('separates rooms divided by a wall', () => {
    const grid = gridFromAscii([
      '..#...',
      '..#...',
      '..#...',
    ]);
    const { labels, sizes } = labelComponents4(grid);
    expect(sizes).toEqual([6, 9]);
    expect(labels[cellIndex(grid, 0, 0)]).toBe(0);
    expect(labels[cellIndex(grid, 5, 2)]).toBe(1);
    expect(labels[cellIndex(grid, 2, 1)]).toBe(-1);
  });

  it('does not connect diagonal-only neighbours', () => {
    const grid = gridFromAscii([
      '.#',
      '#.',
    ]);
    expect(labelComponents4(grid).sizes).toEqual([1, 1]);
  });

  it('returns no components for an all-wall grid', () => {
    expect(labelComponents4(gridFromAscii(['##', '##'])).sizes).toEqual([]);
  });
});
