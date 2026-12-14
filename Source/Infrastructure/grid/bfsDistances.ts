import { cellIndex, DIRECTIONS_4, type Cell, type PassabilityGrid } from '@Infrastructure/grid/grid';

/**
 * Path length in cells (4-neighbourhood, passable cells only) from the nearest source.
 * -1 for unreachable or blocked cells. Blocked sources are ignored.
 */
export function bfsDistances4(grid: PassabilityGrid, sources: readonly Cell[]): Int32Array {
  const distances = new Int32Array(grid.width * grid.height).fill(-1);
  const queue = new Int32Array(grid.width * grid.height);
  let head = 0;
  let tail = 0;

  for (const source of sources) {
    if (!grid.isPassable(source.x, source.y)) {
      continue;
    }
    const index = cellIndex(grid, source.x, source.y);
    if (distances[index] === -1) {
      distances[index] = 0;
      queue[tail] = index;
      tail += 1;
    }
  }

  while (head < tail) {
    const index = queue[head]!;
    head += 1;
    const x = index % grid.width;
    const y = (index - x) / grid.width;
    for (const [dx, dy] of DIRECTIONS_4) {
      const nx = x + dx;
      const ny = y + dy;
      if (!grid.isPassable(nx, ny)) {
        continue;
      }
      const next = cellIndex(grid, nx, ny);
      if (distances[next] === -1) {
        distances[next] = distances[index]! + 1;
        queue[tail] = next;
        tail += 1;
      }
    }
  }
  return distances;
}
