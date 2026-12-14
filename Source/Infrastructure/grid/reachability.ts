import { bfsDistances4 } from '@Infrastructure/grid/bfsDistances';
import { cellIndex, type Cell, type PassabilityGrid } from '@Infrastructure/grid/grid';

/** Cells reachable from `from`, as a mask by cell index (1 reachable). */
export type ReachableMask = Uint8Array;

/**
 * Cells reachable by movement from `from`. With no corner cutting (D-005) the 8-direction reachable
 * set equals the 4-connected one, so a 4-neighbourhood BFS is exact.
 * A blocked `from` reaches nothing.
 */
export function computeReachable(grid: PassabilityGrid, from: Cell): ReachableMask {
  const distances = bfsDistances4(grid, [from]);
  return Uint8Array.from(distances, (distance) => (distance >= 0 ? 1 : 0));
}

export function isReachable(mask: ReachableMask, grid: PassabilityGrid, cell: Cell): boolean {
  return (
    cell.x >= 0 && cell.y >= 0 && cell.x < grid.width && cell.y < grid.height && mask[cellIndex(grid, cell.x, cell.y)] === 1
  );
}
