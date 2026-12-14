import { findPath, findRoutePath, pathCost } from '@Infrastructure/grid/aStar';
import {
  DIRECTIONS_4,
  gridFromAscii,
  gridFromBlocked,
  type Cell,
  type PassabilityGrid,
} from '@Infrastructure/grid/grid';
import { computeReachable, isReachable } from '@Infrastructure/grid/reachability';
import { createRng } from '@Infrastructure/random/rng';
import { describe, expect, it } from 'vitest';

/** Every step is one orthogonal move onto a passable cell (4 directions, no diagonals). */
const expectLegalPath = (grid: PassabilityGrid, path: readonly Cell[]): void => {
  for (let i = 1; i < path.length; i += 1) {
    const dx = path[i]!.x - path[i - 1]!.x;
    const dy = path[i]!.y - path[i - 1]!.y;
    expect(Math.abs(dx) + Math.abs(dy)).toBe(1);
    expect(grid.isPassable(path[i]!.x, path[i]!.y)).toBe(true);
  }
};

/** Reference: plain Dijkstra over the same movement rules. Infinity when unreachable. */
const dijkstraCost = (grid: PassabilityGrid, start: Cell, goal: Cell): number => {
  const size = grid.width * grid.height;
  const dist = new Array<number>(size).fill(Infinity);
  const done = new Array<boolean>(size).fill(false);
  dist[start.y * grid.width + start.x] = 0;
  for (;;) {
    let best = -1;
    for (let i = 0; i < size; i += 1) {
      if (!done[i] && dist[i]! < Infinity && (best === -1 || dist[i]! < dist[best]!)) {
        best = i;
      }
    }
    if (best === -1) {
      return Infinity;
    }
    const x = best % grid.width;
    const y = (best - x) / grid.width;
    if (x === goal.x && y === goal.y) {
      return dist[best]!;
    }
    done[best] = true;
    for (const [dx, dy] of DIRECTIONS_4) {
      if (grid.isPassable(x + dx, y + dy)) {
        const next = (y + dy) * grid.width + x + dx;
        dist[next] = Math.min(dist[next]!, dist[best]! + 1);
      }
    }
  }
};

describe('findPath', () => {
  it('returns [start] when start equals goal', () => {
    expect(findPath(gridFromAscii(['...']), { x: 1, y: 0 }, { x: 1, y: 0 })).toEqual([{ x: 1, y: 0 }]);
  });

  it('walks a straight line', () => {
    const path = findPath(gridFromAscii(['.....']), { x: 0, y: 0 }, { x: 4, y: 0 });
    expect(path).toEqual([0, 1, 2, 3, 4].map((x) => ({ x, y: 0 })));
  });

  it('never steps diagonally, even across an open field', () => {
    const grid = gridFromAscii(['.....', '.....', '.....', '.....', '.....']);
    const path = findPath(grid, { x: 0, y: 0 }, { x: 4, y: 4 })!;
    expect(path).toHaveLength(9); // Manhattan distance + 1
    expectLegalPath(grid, path);
    expect(pathCost(path)).toBe(8);
  });

  it('goes around a wall', () => {
    const grid = gridFromAscii([
      '.#...',
      '.#.#.',
      '...#.',
    ]);
    const path = findPath(grid, { x: 0, y: 0 }, { x: 4, y: 0 })!;
    expectLegalPath(grid, path);
    expect(path[0]).toEqual({ x: 0, y: 0 });
    expect(path.at(-1)).toEqual({ x: 4, y: 0 });
    expect(pathCost(path)).toBeCloseTo(dijkstraCost(grid, { x: 0, y: 0 }, { x: 4, y: 0 }));
  });

  it('returns null for an unreachable goal or a blocked start / goal', () => {
    const grid = gridFromAscii(['..#..']);
    expect(findPath(grid, { x: 0, y: 0 }, { x: 4, y: 0 })).toBeNull();
    expect(findPath(grid, { x: 0, y: 0 }, { x: 2, y: 0 })).toBeNull();
    expect(findPath(grid, { x: 2, y: 0 }, { x: 0, y: 0 })).toBeNull();
    expect(findPath(grid, { x: 0, y: 0 }, { x: 9, y: 0 })).toBeNull();
  });

  it('does not squeeze between two diagonal walls', () => {
    const grid = gridFromAscii([
      '.#',
      '#.',
    ]);
    expect(findPath(grid, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
  });

  it('goes around a wall corner orthogonally', () => {
    const grid = gridFromAscii([
      '..',
      '#.',
    ]);
    const path = findPath(grid, { x: 0, y: 0 }, { x: 1, y: 1 })!;
    expect(path).toEqual([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }]);
  });

  it('is deterministic', () => {
    const grid = gridFromAscii(['......', '..##..', '......', '......']);
    const a = findPath(grid, { x: 0, y: 0 }, { x: 5, y: 3 });
    const b = findPath(grid, { x: 0, y: 0 }, { x: 5, y: 3 });
    expect(a).toEqual(b);
  });

  it('matches Dijkstra cost on random grids (optimality)', () => {
    const rng = createRng(2024);
    for (let round = 0; round < 60; round += 1) {
      const width = rng.nextInt(4, 14);
      const height = rng.nextInt(4, 14);
      const blocked = Array.from({ length: width * height }, () => (rng.chance(0.3) ? 1 : 0));
      const grid = gridFromBlocked(width, height, blocked);
      const start = { x: rng.nextInt(0, width - 1), y: rng.nextInt(0, height - 1) };
      const goal = { x: rng.nextInt(0, width - 1), y: rng.nextInt(0, height - 1) };
      blocked[start.y * width + start.x] = 0;
      blocked[goal.y * width + goal.x] = 0;

      const path = findPath(grid, start, goal);
      const reference = dijkstraCost(grid, start, goal);
      if (reference === Infinity) {
        expect(path).toBeNull();
        continue;
      }
      expect(path).not.toBeNull();
      expectLegalPath(grid, path!);
      expect(path![0]).toEqual(start);
      expect(path!.at(-1)).toEqual(goal);
      expect(pathCost(path!)).toBe(reference);
    }
  });
});

describe('findRoutePath', () => {
  const grid = gridFromAscii(['.....', '.###.', '.....']);

  it('joins segments without duplicating joints', () => {
    const route = findRoutePath(grid, [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }])!;
    expect(route[0]).toEqual({ x: 0, y: 0 });
    expect(route.at(-1)).toEqual({ x: 4, y: 2 });
    expectLegalPath(grid, route);
    expect(route.filter((cell) => cell.x === 4 && cell.y === 0)).toHaveLength(1);
  });

  it('returns null when any segment is unreachable', () => {
    expect(findRoutePath(grid, [{ x: 0, y: 0 }, { x: 2, y: 1 }, { x: 4, y: 2 }])).toBeNull();
  });

  it('handles a single point and no points', () => {
    expect(findRoutePath(grid, [{ x: 2, y: 2 }])).toEqual([{ x: 2, y: 2 }]);
    expect(findRoutePath(grid, [])).toEqual([]);
  });
});

describe('computeReachable', () => {
  it('marks cells reachable by movement', () => {
    const grid = gridFromAscii([
      '..#..',
      '..#..',
      '.#...',
    ]);
    const mask = computeReachable(grid, { x: 0, y: 0 });
    expect(isReachable(mask, grid, { x: 1, y: 1 })).toBe(true);
    // The right part touches the left one only by the diagonal (1,1)→(2,2) between walls (2,1) and (1,2).
    expect(isReachable(mask, grid, { x: 2, y: 2 })).toBe(false);
    expect(isReachable(mask, grid, { x: 3, y: 0 })).toBe(false);
    expect(isReachable(mask, grid, { x: 2, y: 0 })).toBe(false);
    expect(isReachable(mask, grid, { x: -1, y: 0 })).toBe(false);
  });

  it('agrees with A* on random grids', () => {
    const rng = createRng(7);
    for (let round = 0; round < 30; round += 1) {
      const blocked = Array.from({ length: 100 }, () => (rng.chance(0.35) ? 1 : 0));
      blocked[0] = 0;
      const grid = gridFromBlocked(10, 10, blocked);
      const mask = computeReachable(grid, { x: 0, y: 0 });
      for (let y = 0; y < 10; y += 1) {
        for (let x = 0; x < 10; x += 1) {
          expect(isReachable(mask, grid, { x, y })).toBe(findPath(grid, { x: 0, y: 0 }, { x, y }) !== null);
        }
      }
    }
  });
});
