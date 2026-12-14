import { gridFromAscii, type PassabilityGrid } from '@Infrastructure/grid/grid';
import { shortestPathCells4 } from '@Infrastructure/grid/shortestPathCells';
import { describe, expect, it } from 'vitest';

/** Marked cells as ASCII: '*' marked, '.' free, '#' wall. */
function render(grid: PassabilityGrid, marked: Uint8Array): string[] {
  return Array.from({ length: grid.height }, (_, y) =>
    Array.from({ length: grid.width }, (_, x) => {
      if (!grid.isPassable(x, y)) {
        return '#';
      }
      return marked[y * grid.width + x] === 1 ? '*' : '.';
    }).join(''),
  );
}

describe('shortestPathCells4', () => {
  it('keeps only the shorter of two routes', () => {
    const grid = gridFromAscii([
      '.....',
      '.###.',
      '.###.',
      '.###.',
      '.#...',
    ]);
    // (0,0) → (4,0): top row (length 4) beats the long way round.
    const marked = shortestPathCells4(grid, [{ x: 0, y: 0 }], [{ x: 4, y: 0 }], 'allTargets');
    expect(render(grid, marked)).toEqual([
      '*****',
      '.###.',
      '.###.',
      '.###.',
      '.#...',
    ]);
  });

  it('includes every cell of all equally short paths', () => {
    const grid = gridFromAscii([
      '...',
      '.#.',
      '...',
    ]);
    const marked = shortestPathCells4(grid, [{ x: 0, y: 0 }], [{ x: 2, y: 2 }], 'allTargets');
    expect(render(grid, marked)).toEqual([
      '***',
      '*#*',
      '***',
    ]);
  });

  it('nearestTarget ignores the farther target, allTargets keeps it', () => {
    const grid = gridFromAscii(['.......']);
    const sources = [{ x: 2, y: 0 }];
    const targets = [{ x: 0, y: 0 }, { x: 6, y: 0 }];
    expect(render(grid, shortestPathCells4(grid, sources, targets, 'nearestTarget'))).toEqual(['***....']);
    expect(render(grid, shortestPathCells4(grid, sources, targets, 'allTargets'))).toEqual(['*******']);
  });

  it('marks nothing for an unreachable target', () => {
    const grid = gridFromAscii(['..#..']);
    const marked = shortestPathCells4(grid, [{ x: 0, y: 0 }], [{ x: 4, y: 0 }], 'allTargets');
    expect(render(grid, marked)).toEqual(['..#..']);
  });
});
