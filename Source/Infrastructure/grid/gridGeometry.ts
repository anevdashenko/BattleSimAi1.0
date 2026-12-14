import type { PassabilityGrid } from '@Infrastructure/grid/grid';

/**
 * Continuous geometry over a cell grid (cell (cx, cy) spans [cx, cx+1) × [cy, cy+1)): line of sight,
 * circle clearance and pushing circles out of blocked cells. Used by free movement (sim_mechanic.md § 2).
 */

const EPSILON = 1e-9;

/**
 * True when the segment a → b crosses only passable cells (exact grid traversal). Passing exactly
 * through a cell corner counts as touching both side cells, so a segment never slips between two
 * diagonal walls.
 */
export function segmentClear(grid: PassabilityGrid, ax: number, ay: number, bx: number, by: number): boolean {
  let cx = Math.floor(ax);
  let cy = Math.floor(ay);
  const ex = Math.floor(bx);
  const ey = Math.floor(by);
  if (!grid.isPassable(cx, cy)) {
    return false;
  }
  const dx = bx - ax;
  const dy = by - ay;
  const stepX = Math.sign(dx);
  const stepY = Math.sign(dy);
  const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
  const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
  let tMaxX = dx > 0 ? (cx + 1 - ax) / dx : dx < 0 ? (ax - cx) / -dx : Infinity;
  let tMaxY = dy > 0 ? (cy + 1 - ay) / dy : dy < 0 ? (ay - cy) / -dy : Infinity;

  let guard = Math.abs(ex - cx) + Math.abs(ey - cy) + 2;
  while ((cx !== ex || cy !== ey) && guard > 0) {
    guard -= 1;
    if (Math.min(tMaxX, tMaxY) > 1 + EPSILON) {
      break;
    }
    if (tMaxX < tMaxY - EPSILON) {
      cx += stepX;
      tMaxX += tDeltaX;
    } else if (tMaxY < tMaxX - EPSILON) {
      cy += stepY;
      tMaxY += tDeltaY;
    } else {
      if (!grid.isPassable(cx + stepX, cy) || !grid.isPassable(cx, cy + stepY)) {
        return false;
      }
      cx += stepX;
      cy += stepY;
      tMaxX += tDeltaX;
      tMaxY += tDeltaY;
    }
    if (!grid.isPassable(cx, cy)) {
      return false;
    }
  }
  return true;
}

/**
 * True when a circle of `radius` can slide from a to b without touching blocked cells: the centre line
 * and both side lines (offset by `radius`) are clear, and the circle fits at b. Approximation good for
 * radius < 0.5 (what units use).
 */
export function corridorClear(
  grid: PassabilityGrid,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  radius: number,
): boolean {
  if (!segmentClear(grid, ax, ay, bx, by) || circleOverlapsBlocked(grid, bx, by, radius)) {
    return false;
  }
  const length = Math.hypot(bx - ax, by - ay);
  if (length < EPSILON || radius <= 0) {
    return true;
  }
  const nx = (-(by - ay) / length) * radius;
  const ny = ((bx - ax) / length) * radius;
  return (
    segmentClear(grid, ax + nx, ay + ny, bx + nx, by + ny) && segmentClear(grid, ax - nx, ay - ny, bx - nx, by - ny)
  );
}

/** True when a circle overlaps any blocked cell (outside the grid counts as blocked). */
export function circleOverlapsBlocked(grid: PassabilityGrid, x: number, y: number, radius: number): boolean {
  for (let cy = Math.floor(y - radius); cy <= Math.floor(y + radius); cy += 1) {
    for (let cx = Math.floor(x - radius); cx <= Math.floor(x + radius); cx += 1) {
      if (grid.isPassable(cx, cy)) {
        continue;
      }
      const px = clamp(x, cx, cx + 1);
      const py = clamp(y, cy, cy + 1);
      if ((x - px) ** 2 + (y - py) ** 2 < radius * radius - EPSILON) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Pushes a circle out of the blocked cells it overlaps (mutates `position`). Each blocked cell pushes
 * along the shortest way out; a centre inside a blocked cell leaves through the nearest face that
 * borders a passable cell. A few passes settle corners.
 */
export function pushCircleOutOfBlocked(
  grid: PassabilityGrid,
  position: { x: number; y: number },
  radius: number,
  passes = 2,
): void {
  for (let pass = 0; pass < passes; pass += 1) {
    let moved = false;
    for (let cy = Math.floor(position.y - radius); cy <= Math.floor(position.y + radius); cy += 1) {
      for (let cx = Math.floor(position.x - radius); cx <= Math.floor(position.x + radius); cx += 1) {
        if (!grid.isPassable(cx, cy) && pushOutOfCell(grid, position, radius, cx, cy)) {
          moved = true;
        }
      }
    }
    if (!moved) {
      return;
    }
  }
}

function pushOutOfCell(
  grid: PassabilityGrid,
  position: { x: number; y: number },
  radius: number,
  cx: number,
  cy: number,
): boolean {
  const { x, y } = position;
  const inside = x > cx && x < cx + 1 && y > cy && y < cy + 1;
  if (inside) {
    // Exit through the nearest face whose neighbour is passable (fallback: the nearest face).
    const faces = [
      { distance: x - cx, open: grid.isPassable(cx - 1, cy), apply: () => (position.x = cx - radius) },
      { distance: cx + 1 - x, open: grid.isPassable(cx + 1, cy), apply: () => (position.x = cx + 1 + radius) },
      { distance: y - cy, open: grid.isPassable(cx, cy - 1), apply: () => (position.y = cy - radius) },
      { distance: cy + 1 - y, open: grid.isPassable(cx, cy + 1), apply: () => (position.y = cy + 1 + radius) },
    ];
    const open = faces.filter((face) => face.open);
    const candidates = open.length > 0 ? open : faces;
    candidates.reduce((best, face) => (face.distance < best.distance ? face : best)).apply();
    return true;
  }
  const px = clamp(x, cx, cx + 1);
  const py = clamp(y, cy, cy + 1);
  const dx = x - px;
  const dy = y - py;
  const distanceSq = dx * dx + dy * dy;
  if (distanceSq >= radius * radius - EPSILON) {
    return false;
  }
  const distance = Math.sqrt(distanceSq);
  if (distance < EPSILON) {
    return false;
  }
  const push = radius - distance;
  position.x += (dx / distance) * push;
  position.y += (dy / distance) * push;
  return true;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
