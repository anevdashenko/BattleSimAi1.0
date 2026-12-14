import { segmentCircleEntry } from '@Infrastructure/geometry/segmentCircle';
import { gridFromAscii } from '@Infrastructure/grid/grid';
import {
  circleOverlapsBlocked,
  corridorClear,
  pushCircleOutOfBlocked,
  segmentClear,
} from '@Infrastructure/grid/gridGeometry';
import { describe, expect, it } from 'vitest';

describe('segmentClear', () => {
  const grid = gridFromAscii([
    '....',
    '.#..',
    '....',
  ]);

  it('is clear across open cells, blocked across a wall', () => {
    expect(segmentClear(grid, 0.5, 0.5, 3.5, 0.5)).toBe(true);
    expect(segmentClear(grid, 0.5, 1.5, 3.5, 1.5)).toBe(false);
    expect(segmentClear(grid, 0.5, 2.5, 3.5, 0.5)).toBe(false); // diagonal through (1,1)… (2,1)
  });

  it('a segment through a cell corner touches both side cells', () => {
    const diagonalWalls = gridFromAscii(['.#', '#.']);
    expect(segmentClear(diagonalWalls, 0.5, 0.5, 1.5, 1.5)).toBe(false);
    expect(segmentClear(gridFromAscii(['..', '..']), 0.5, 0.5, 1.5, 1.5)).toBe(true);
  });

  it('is false when the start or the end is blocked or off the grid', () => {
    expect(segmentClear(grid, 1.5, 1.5, 3.5, 1.5)).toBe(false);
    expect(segmentClear(grid, 0.5, 0.5, 5.5, 0.5)).toBe(false);
  });
});

describe('circle vs walls', () => {
  const grid = gridFromAscii(['...', '.#.', '...']);

  it('detects overlap with a blocked cell (and the map edge)', () => {
    expect(circleOverlapsBlocked(grid, 0.5, 0.5, 0.3)).toBe(false);
    expect(circleOverlapsBlocked(grid, 0.8, 1.5, 0.3)).toBe(true);
    expect(circleOverlapsBlocked(grid, 0.1, 0.5, 0.3)).toBe(true); // off the grid counts as wall
  });

  it('pushes a circle out of a wall face and out of a wall corner', () => {
    const face = { x: 0.9, y: 1.5 };
    pushCircleOutOfBlocked(grid, face, 0.3);
    expect(face.x).toBeCloseTo(0.7, 9);
    expect(face.y).toBeCloseTo(1.5, 9);

    const corner = { x: 0.9, y: 0.9 };
    pushCircleOutOfBlocked(grid, corner, 0.3);
    expect(Math.hypot(1 - corner.x, 1 - corner.y)).toBeCloseTo(0.3, 9);
  });

  it('a corridor is clear only when the whole circle fits along it', () => {
    expect(corridorClear(grid, 0.5, 0.5, 2.5, 0.5, 0.3)).toBe(true);
    expect(corridorClear(grid, 0.5, 0.5, 2.5, 2.5, 0.3)).toBe(false);
    expect(corridorClear(gridFromAscii(['...', '...', '...']), 0.5, 0.5, 2.5, 2.5, 0.3)).toBe(true);
  });
});

describe('segmentCircleEntry', () => {
  it('returns the first contact time along the segment', () => {
    expect(segmentCircleEntry(0, 0, 10, 0, 5, 0, 1)).toBeCloseTo(0.4, 9);
  });

  it('catches a thin circle crossed within one step (no tunnelling)', () => {
    expect(segmentCircleEntry(0, 0, 100, 0, 50, 0, 0.01)).not.toBeNull();
  });

  it('is 0 when starting inside, null when missing or out of reach', () => {
    expect(segmentCircleEntry(5, 0, 10, 0, 5, 0, 1)).toBe(0);
    expect(segmentCircleEntry(0, 3, 10, 3, 5, 0, 1)).toBeNull();
    expect(segmentCircleEntry(0, 0, 2, 0, 5, 0, 1)).toBeNull();
  });
});
