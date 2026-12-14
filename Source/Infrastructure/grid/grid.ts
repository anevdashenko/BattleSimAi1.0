/** Integer cell coordinates; y grows downward. */
export type Cell = { x: number; y: number };

export type GridSize = {
  readonly width: number;
  readonly height: number;
};

/** Read-only passability view of a cell grid. */
export interface PassabilityGrid extends GridSize {
  /** false outside the grid. */
  isPassable(x: number, y: number): boolean;
}

/** Orthogonal neighbour offsets: N, E, S, W. */
export const DIRECTIONS_4: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export function inBounds(size: GridSize, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < size.width && y < size.height;
}

export function cellIndex(size: GridSize, x: number, y: number): number {
  return y * size.width + x;
}

export function cellFromIndex(size: GridSize, index: number): Cell {
  return { x: index % size.width, y: Math.floor(index / size.width) };
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.x === b.x && a.y === b.y;
}

/** Euclidean distance between cells, in cells. */
export function cellDistance(a: Cell, b: Cell): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** PassabilityGrid over a flat array (index y*width+x), where non-zero means blocked. */
export function gridFromBlocked(
  width: number,
  height: number,
  blocked: ArrayLike<number>,
): PassabilityGrid {
  if (blocked.length !== width * height) {
    throw new Error(`gridFromBlocked: expected ${width * height} cells, got ${blocked.length}`);
  }
  return {
    width,
    height,
    isPassable: (x, y) => x >= 0 && y >= 0 && x < width && y < height && blocked[y * width + x] === 0,
  };
}

/** Test/debug helper: '#' is blocked, anything else passable. Rows must be equal length. */
export function gridFromAscii(rows: readonly string[]): PassabilityGrid {
  const width = rows[0]?.length ?? 0;
  const blocked: number[] = [];
  for (const row of rows) {
    if (row.length !== width) {
      throw new Error('gridFromAscii: rows must have equal length');
    }
    for (const char of row) {
      blocked.push(char === '#' ? 1 : 0);
    }
  }
  return gridFromBlocked(width, rows.length, blocked);
}
