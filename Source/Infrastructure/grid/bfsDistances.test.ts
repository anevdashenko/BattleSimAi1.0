import { bfsDistances4 } from '@Infrastructure/grid/bfsDistances';
import { cellIndex, gridFromAscii } from '@Infrastructure/grid/grid';
import { describe, expect, it } from 'vitest';

describe('bfsDistances4', () => {
  it('measures path length around walls, not straight-line distance', () => {
    const grid = gridFromAscii([
      '.#.',
      '.#.',
      '...',
    ]);
    const distances = bfsDistances4(grid, [{ x: 0, y: 0 }]);
    expect(distances[cellIndex(grid, 0, 0)]).toBe(0);
    expect(distances[cellIndex(grid, 2, 0)]).toBe(6);
    expect(distances[cellIndex(grid, 1, 0)]).toBe(-1);
  });

  it('uses the nearest of several sources', () => {
    const grid = gridFromAscii(['.....']);
    const distances = bfsDistances4(grid, [{ x: 0, y: 0 }, { x: 4, y: 0 }]);
    expect(Array.from(distances)).toEqual([0, 1, 2, 1, 0]);
  });

  it('marks unreachable cells and ignores blocked sources', () => {
    const grid = gridFromAscii(['..#..']);
    const distances = bfsDistances4(grid, [{ x: 0, y: 0 }, { x: 2, y: 0 }]);
    expect(Array.from(distances)).toEqual([0, 1, -1, -1, -1]);
  });
});
