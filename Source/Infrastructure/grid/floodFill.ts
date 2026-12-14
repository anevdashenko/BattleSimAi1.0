import { cellIndex, DIRECTIONS_4, type PassabilityGrid } from '@Infrastructure/grid/grid';

export type GridComponents = {
  /** Component id per cell index; -1 for blocked cells. */
  labels: Int32Array;
  /** Cell count per component id. */
  sizes: number[];
};

/** Label 4-connected components of passable cells. Ids are assigned in scan order (deterministic). */
export function labelComponents4(grid: PassabilityGrid): GridComponents {
  const labels = new Int32Array(grid.width * grid.height).fill(-1);
  const sizes: number[] = [];
  const stack: number[] = [];

  for (let y = 0; y < grid.height; y += 1) {
    for (let x = 0; x < grid.width; x += 1) {
      const start = cellIndex(grid, x, y);
      if (labels[start] !== -1 || !grid.isPassable(x, y)) {
        continue;
      }
      const id = sizes.length;
      let size = 0;
      labels[start] = id;
      stack.push(start);
      while (stack.length > 0) {
        const index = stack.pop()!;
        size += 1;
        const cx = index % grid.width;
        const cy = (index - cx) / grid.width;
        for (const [dx, dy] of DIRECTIONS_4) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (!grid.isPassable(nx, ny)) {
            continue;
          }
          const next = cellIndex(grid, nx, ny);
          if (labels[next] === -1) {
            labels[next] = id;
            stack.push(next);
          }
        }
      }
      sizes.push(size);
    }
  }
  return { labels, sizes };
}
