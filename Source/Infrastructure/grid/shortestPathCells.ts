import { bfsDistances4 } from '@Infrastructure/grid/bfsDistances';
import { cellIndex, type Cell, type PassabilityGrid } from '@Infrastructure/grid/grid';

/**
 * `allTargets`: shortest paths from every source to every target.
 * `nearestTarget`: shortest paths from every source to the target set (its nearest targets only).
 */
export type ShortestPathMode = 'allTargets' | 'nearestTarget';

/**
 * Marks (1) every cell lying on at least one shortest 4-neighbour path from a source to a target.
 * Uses distance fields, never enumerates paths: `c` is on a shortest s→t path iff
 * `dist(s, c) + dist(c, t) == dist(s, t)`. Unreachable pairs contribute nothing.
 */
export function shortestPathCells4(
  grid: PassabilityGrid,
  sources: readonly Cell[],
  targets: readonly Cell[],
  mode: ShortestPathMode,
): Uint8Array {
  const marked = new Uint8Array(grid.width * grid.height);
  const targetFields =
    mode === 'allTargets' ? targets.map((target) => bfsDistances4(grid, [target])) : [bfsDistances4(grid, targets)];

  for (const source of sources) {
    if (!grid.isPassable(source.x, source.y)) {
      continue;
    }
    const fromSource = bfsDistances4(grid, [source]);
    const sourceIndex = cellIndex(grid, source.x, source.y);
    for (const toTarget of targetFields) {
      const length = toTarget[sourceIndex]!;
      if (length < 0) {
        continue;
      }
      for (let i = 0; i < marked.length; i += 1) {
        const a = fromSource[i]!;
        const b = toTarget[i]!;
        if (a >= 0 && b >= 0 && a + b === length) {
          marked[i] = 1;
        }
      }
    }
  }
  return marked;
}
