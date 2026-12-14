import { expect, it } from 'vitest';
import { levelGrid } from '@App/commands/levels/levelGrid';

it('fills three columns, lays out overflow rows and omits the last gap', () => {
  const layout = levelGrid(12, 616, 192, 20);
  expect(layout.position(0)).toEqual({ x: 96, y: 96 });
  expect(layout.position(11)).toEqual({ x: 520, y: 732 });
  expect(layout.height).toBe(828);
  expect(levelGrid(9, 616, 192, 20).height).toBe(616);
});

it('keeps at least one column and handles empty or partial rows', () => {
  expect(levelGrid(0, 100, 192, 20).height).toBe(0);
  expect(levelGrid(2, 100, 192, 20).height).toBe(404);
  expect(levelGrid(4, 616, 192, 20).height).toBe(404);
});
