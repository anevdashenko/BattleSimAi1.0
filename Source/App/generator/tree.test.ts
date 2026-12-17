import { describe, expect, it } from 'vitest';
import game from '../../../Assets/configs/game_config.json';
import skills from '../../../Assets/configs/skills.json';
import effects from '../../../Assets/configs/effects.json';
import { readCatalog } from '@App/config/content/catalog';
import { builds, distances, readDraft, validateLoadout } from '@App/config/content/levels';
import { generateTree, layoutDefaults, recommendLayout } from '@App/generator/tree';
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

  it('names the exact limit when no layout can exist', () => {
    const many = Array.from({ length: 20 }, (_, i) => `skill_${i}`);
    expect(() => generateTree(many, 2, 1, { ...layoutDefaults, radius: 1200 }))
      .toThrow(/exceed max 17 at degree 4 \/ points 2.*Points to 3 \(max 53\) or Degree to 5 \(max 26\)/);
    expect(() => generateTree(many, 2, 1))
      .toThrow(/radius ≥\d+ \(238\).*points ≥3 or degree ≥5 \(2\/4\).*Raise Radius, Points or Degree/);
    expect(() => generateTree(ids, 2, 1, { ...layoutDefaults, gap: 500 }))
      .toThrow(/spacing 500 needs radius ≥\d+ for 6 skills \(238\)/);
  });

  it('reports the gate that rejected every attempt when the limits still fit', () => {
    // Radius 200 with spacing 156 cannot hold ten nodes, yet both limits pass the pre-flight.
    const few = Array.from({ length: 9 }, (_, i) => `skill_${i}`);
    expect(() => generateTree(few, 2, 1, { ...layoutDefaults, radius: 200, gap: 156 }))
      .toThrow(/No layout in 64 tries for 10 skills:\nspacing 64\/64 \(closest \d+\/156px\) → raise Radius\/Steps/);
  });

  it('recommends settings that fit the enabled pool', () => {
    for (const count of [3, 9, 12, 18, 27]) {
      const fit = recommendLayout(count, layoutDefaults.gap);
      expect(fit.radius).toBeGreaterThanOrEqual(layoutDefaults.radius);
      expect(fit.radius).toBeLessThanOrEqual(1200);
      expect(fit.steps).toBeGreaterThanOrEqual(layoutDefaults.steps);
      expect(fit.steps).toBeLessThanOrEqual(500);
      const pool = Array.from({ length: count }, (_, i) => (i ? `skill_${i}` : 'strike'));
      const tree = generateTree(pool, fit.points, 7, { ...layoutDefaults, ...fit });
      expect(tree.nodes).toHaveLength(count);
      expect(distances(tree).size).toBe(count);
      expect(Math.max(...tree.nodes.map(n => Math.hypot(n.x, n.y)))).toBeLessThanOrEqual(fit.radius + 1);
    }
  });

  it('scales depth, cross-links and the circle with the pool size', () => {
    expect(recommendLayout(9, 168)).toEqual({ points: 2, degree: 5, extra: 6, gap: 168, radius: 260, steps: 90 });
    expect(recommendLayout(18, 168)).toEqual({ points: 3, degree: 5, extra: 12, gap: 168, radius: 410, steps: 180 });
    expect(recommendLayout(27, 168)).toEqual({ points: 4, degree: 5, extra: 12, gap: 168, radius: 530, steps: 270 });
    // A spacing the radius ceiling cannot hold shrinks instead of failing the pre-flight.
    const wide = recommendLayout(27, 600);
    expect(wide.gap).toBeLessThan(600);
    expect(wide.radius).toBeLessThanOrEqual(1200);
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
