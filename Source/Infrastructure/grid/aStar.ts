import { BinaryHeap } from '@Infrastructure/grid/binaryHeap';
import { cellIndex, DIRECTIONS_4, type Cell, type PassabilityGrid } from '@Infrastructure/grid/grid';

type OpenEntry = { index: number; g: number; f: number; h: number };

/**
 * A* on a grid: 4 directions (no diagonal steps, sim_mechanic.md § 2.4), Manhattan heuristic, cost 1 per step.
 * Returns cells from start to goal inclusive; [start] when start equals goal; null when unreachable
 * or start / goal is blocked. Deterministic: fixed neighbour order and tie-break by h, then cell index.
 */
export function findPath(grid: PassabilityGrid, start: Cell, goal: Cell): Cell[] | null {
  if (!grid.isPassable(start.x, start.y) || !grid.isPassable(goal.x, goal.y)) {
    return null;
  }
  if (start.x === goal.x && start.y === goal.y) {
    return [{ x: start.x, y: start.y }];
  }

  const { width } = grid;
  const size = width * grid.height;
  const g = new Float64Array(size).fill(Infinity);
  const cameFrom = new Int32Array(size).fill(-1);
  const closed = new Uint8Array(size);
  const goalIndex = cellIndex(grid, goal.x, goal.y);
  const startIndex = cellIndex(grid, start.x, start.y);

  // Lazy deletion: an index may be queued several times; stale entries are skipped on pop.
  const open = new BinaryHeap<OpenEntry>((a, b) => a.f - b.f || a.h - b.h || a.index - b.index);
  g[startIndex] = 0;
  const startH = manhattan(start.x, start.y, goal.x, goal.y);
  open.push({ index: startIndex, g: 0, f: startH, h: startH });

  for (let entry = open.pop(); entry !== undefined; entry = open.pop()) {
    const { index } = entry;
    if (closed[index] === 1 || entry.g > g[index]!) {
      continue;
    }
    if (index === goalIndex) {
      return reconstruct(cameFrom, goalIndex, width);
    }
    closed[index] = 1;

    const x = index % width;
    const y = (index - x) / width;
    for (const [dx, dy] of DIRECTIONS_4) {
      if (!grid.isPassable(x + dx, y + dy)) {
        continue;
      }
      const next = index + dy * width + dx;
      if (closed[next] === 1) {
        continue;
      }
      const tentative = g[index]! + 1;
      if (tentative < g[next]!) {
        g[next] = tentative;
        cameFrom[next] = index;
        const h = manhattan(x + dx, y + dy, goal.x, goal.y);
        open.push({ index: next, g: tentative, f: tentative + h, h });
      }
    }
  }
  return null;
}

/**
 * Path through `points` in order; joints are not duplicated. null if any segment is unreachable.
 * A single point → [point]; no points → [].
 */
export function findRoutePath(grid: PassabilityGrid, points: readonly Cell[]): Cell[] | null {
  if (points.length <= 1) {
    return points.map((point) => ({ x: point.x, y: point.y }));
  }
  const result: Cell[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const segment = findPath(grid, points[i]!, points[i + 1]!);
    if (segment === null) {
      return null;
    }
    result.push(...(i === 0 ? segment : segment.slice(1)));
  }
  return result;
}

/** Total movement cost of a path (1 per step). */
export function pathCost(path: readonly Cell[]): number {
  return Math.max(0, path.length - 1);
}

function manhattan(x1: number, y1: number, x2: number, y2: number): number {
  return Math.abs(x1 - x2) + Math.abs(y1 - y2);
}

function reconstruct(cameFrom: Int32Array, goalIndex: number, width: number): Cell[] {
  const path: Cell[] = [];
  for (let index = goalIndex; index !== -1; index = cameFrom[index]!) {
    const x = index % width;
    path.push({ x, y: (index - x) / width });
  }
  return path.reverse();
}
