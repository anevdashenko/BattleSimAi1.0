import { describe, expect, it } from 'vitest';
import game from '../../../Assets/configs/game_config.json';
import skills from '../../../Assets/configs/skills.json';
import effects from '../../../Assets/configs/effects.json';
import { readCatalog } from '@App/config/content/catalog';
import { builds, distances, readDraft, validateLoadout } from '@App/config/content/levels';
import { generateTree, layoutDefaults } from '@App/generator/tree';
import { genomeKey } from '@App/generator/population';
import { selectOpponents } from '@App/generator/opponents';

const parsed = readCatalog({ game, effects, skills });
if (!parsed.ok) throw new Error('Invalid catalog');
const catalog = parsed.value;
// Layout capacity (radius 238, gap 168) fits about nine nodes, so the reproduction
// checks run on a fixed prefix instead of the whole catalog.
const ids = Object.keys(skills).slice(0, 6);
const draft = { id: 1, participants: 10, points: 2, root: 'strike' as const,
  nodes: ['strike', 'mend', 'bleed', 'drain'].map((id, i) => ({ id, x: i * 180, y: 0 })),
  edges: [['strike', 'mend'], ['strike', 'bleed'], ['mend', 'drain'], ['bleed', 'drain']] };

describe('skill tree', () => {
  it.each([0, 1, 42, 0xffffffff])('reproduces a reachable layout with seed %i', seed => {
    const tree = generateTree(ids, 2, seed);
    expect(generateTree(ids, 2, seed)).toEqual(tree);
    expect(readDraft({ ...draft, ...tree }, catalog).ok).toBe(true);
    expect(tree.nodes[0]).toEqual({ id: 'strike', x: 0, y: 0 });
    expect(distances(tree).size).toBe(ids.length);
    for (const a of tree.nodes) {
      expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(layoutDefaults.radius + 1);
      for (const b of tree.nodes) {
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(layoutDefaults.gap);
      }
    }
  });

  it('rejects impossible spacing, unreachable nodes and malformed links', () => {
    expect(() => generateTree(ids, 2, 1, { ...layoutDefaults, gap: 500 })).toThrow(/layout/);
    expect(readDraft({ ...draft, points: 1 }, catalog).ok).toBe(false);
    for (const edge of [['mend', 'strike'], ['drain', 'drain'], ['strike', 'unknown']]) {
      expect(readDraft({ ...draft, edges: [...draft.edges, edge] }, catalog).ok).toBe(false);
    }
  });

  it('requires a selected path in either direction and ignores pick order', () => {
    for (const via of ['mend', 'bleed']) {
      expect(validateLoadout(['drain', via, 'strike'], draft, catalog).ok).toBe(true);
    }
    expect(validateLoadout(['strike', 'drain'], draft, catalog).ok).toBe(false);
    expect(validateLoadout(['mend', 'drain'], draft, catalog).ok).toBe(false);
  });

  it('uses all six builds before repeating the three full builds', () => {
    const options = builds(draft, catalog);
    const candidates = new Map(options.map(skillIds => {
      const key = genomeKey(skillIds);
      return [key, { key, skillIds, origins: [] }];
    }));
    const { level } = selectOpponents({ draft, catalog }, candidates, [...candidates.keys()]);
    expect(new Set(level.opponents.slice(0, 6).map(genomeKey)).size).toBe(6);
    expect(level.opponents.map(ids => ids.length)).toEqual([3, 3, 3, 2, 2, 1, 3, 3, 3]);
    expect(level.opponents.slice(6)).toEqual(level.opponents.slice(0, 3));
  });
});
