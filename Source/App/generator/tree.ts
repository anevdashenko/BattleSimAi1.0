import { createRng } from '@Infrastructure/random/rng';
import { distances, type Draft } from '@App/config/content/levels';

export type Layout = { radius: number; gap: number; steps: number; extra: number; degree: number };
export const layoutDefaults: Layout = { radius: 238, gap: 168, steps: 80, extra: 1, degree: 4 };

type Point = { x: number; y: number };

/** Random restarts before giving up; every restart re-runs relaxation from scratch. */
const ATTEMPTS = 64;
/** Densest possible circle packing (hexagonal); keeps the radius floor below any real layout. */
const PACKING = Math.PI / Math.sqrt(12);

function side(a: Point, b: Point, p: Point) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

/** Skills a graph can hold: the root keeps `degree` links and nobody sits deeper than `points`. */
function capacity(degree: number, points: number): number {
  let total = 1;
  let level = 1;
  for (let depth = 0; depth < points; depth++) {
    const next = depth === 0 ? degree : level * (degree - 1);
    if (next <= 0 || total + next > 1e6) break;
    total += next;
    level = next;
  }
  return total;
}

/** Smallest radius that could still hold `count` nodes `gap` apart; never above the true limit. */
function floorRadius(count: number, gap: number): number {
  return Math.ceil((gap / 2) * (Math.sqrt(count / PACKING) - 1));
}

/** First setting above the current one that would fit `count` skills, when such a setting exists. */
function waysTo(count: number, layout: Layout, points: number) {
  let degree = layout.degree;
  while (degree < 4096 && capacity(degree, points) < count) degree++;
  let depth = points;
  let grown = capacity(layout.degree, depth);
  while (depth < 4096) {
    depth++;
    const now = capacity(layout.degree, depth);
    if (now >= count || now === grown) break;
    grown = now;
  }
  return {
    degree: degree < 4096 && capacity(degree, points) >= count ? degree : undefined,
    points: depth <= 4096 && capacity(layout.degree, depth) >= count ? depth : undefined,
  };
}

/** Why the requested limits make any layout impossible; undefined when one may still exist. */
function impossible(count: number, layout: Layout, points: number): string | undefined {
  const { radius, gap, degree } = layout;
  const room = capacity(degree, points);
  const floor = floorRadius(count, gap);
  const crowded = count > room;
  const tight = floor > radius;
  if (tight && crowded) {
    const ways = waysTo(count, layout, points);
    const shapes = [
      ways.points !== undefined ? `points ≥${ways.points}` : '',
      ways.degree !== undefined ? `degree ≥${ways.degree}` : '',
    ].filter(Boolean).join(' or ');
    return `No layout: ${count} skills need radius ≥${floor} (${radius}) and `
      + `${shapes || 'fewer skills'} (${points}/${degree}). `
      + 'Raise Radius, Points or Degree, or disable skills.';
  }
  if (crowded) {
    const ways = waysTo(count, layout, points);
    const shapes = [
      ways.points !== undefined ? `Points to ${ways.points} (max ${capacity(degree, ways.points)})` : '',
      ways.degree !== undefined ? `Degree to ${ways.degree} (max ${capacity(ways.degree, points)})` : '',
    ].filter(Boolean);
    return `No layout: ${count} skills exceed max ${room} at degree ${degree} / points ${points}. `
      + `Raise ${shapes.join(' or ') || 'the limits'}, or disable skills.`;
  }
  if (tight) {
    return `No layout: spacing ${gap} needs radius ≥${floor} for ${count} skills (${radius}). `
      + 'Raise Radius, lower Spacing, or disable skills.';
  }
  return undefined;
}

/** Field values that fit a pool: build depth, link caps, cross-links, circle size and relaxation. */
export type Recommendation = { points: number; degree: number; extra: number; radius: number; gap: number; steps: number };

/** Link cap the recommendation never exceeds; deeper pools grow `points` instead. */
const RECOMMEND_DEGREE = 12;
/** Relaxation steps the validator allows at most. */
const MAX_STEPS = 500;
/** Radius the validator allows at most. */
const MAX_RADIUS = 1200;
/** Radius margin over the packing floor: the floor assumes perfect hexagonal packing. */
const RADIUS_MARGIN = 1.4;
/** Cross-links per pool size: shortcuts keep every node within `points` hops of strike. */
const EXTRA_STEPS = [6, 12] as const;

/**
 * Settings that fit `count` nodes and generate reliably: build depth grows with the pool
 * (the greedy layout chains a few links deeper on bigger pools), cross-links add the
 * shortcuts that keep the measured depth within `points`, `degree` gets two links of
 * headroom over the capacity minimum, and the radius keeps its packing margin.
 */
export function recommendLayout(count: number, gap: number): Recommendation {
  const points = count <= 9 ? 2 : count <= 18 ? 3 : count <= 30 ? 4 : 5;
  const extra = count <= 6 ? layoutDefaults.extra : count <= 12 ? EXTRA_STEPS[0] : EXTRA_STEPS[1];
  let degree = 1;
  while (degree < RECOMMEND_DEGREE && capacity(degree, points) < count) degree++;
  // A gap the radius ceiling cannot hold would fail the pre-flight, so shrink it first.
  const spread = Math.sqrt(count / PACKING) - 1;
  const ceiling = 2 * MAX_RADIUS / (spread * RADIUS_MARGIN);
  const fitGap = gap <= ceiling ? gap : Math.floor(ceiling / 10) * 10;
  const radius = Math.ceil(floorRadius(count, fitGap) * RADIUS_MARGIN / 10) * 10;
  const steps = Math.min(MAX_STEPS, count * 10);
  return {
    points,
    degree: Math.min(RECOMMEND_DEGREE, degree + 2),
    extra,
    gap: fitGap,
    radius: Math.min(MAX_RADIUS, Math.max(layoutDefaults.radius, radius)),
    steps: Math.max(layoutDefaults.steps, steps),
  };
}

type Stats = { spacing: number; reach: number; depth: number; closest: number; best: number; cut: number };

/** Which gate rejected every attempt, worst first; at most two lines fit the note area. */
function explain(stats: Stats, count: number, gap: number, points: number): string {
  const gates = [
    stats.spacing && { n: stats.spacing, line: `spacing ${stats.spacing}/${ATTEMPTS} (closest ${stats.closest}/${gap}px) → raise Radius/Steps` },
    stats.depth && { n: stats.depth, line: `depth ${stats.depth}/${ATTEMPTS} (deepest ${stats.best} > ${points}) → raise Points/Degree` },
    stats.reach && { n: stats.reach, line: `links ${stats.reach}/${ATTEMPTS} (${stats.cut} cut off) → raise Degree/Extra links` },
  ].filter((gate): gate is { n: number; line: string } => !!gate);
  gates.sort((a, b) => b.n - a.n);
  const lines = [`No layout in ${ATTEMPTS} tries for ${count} skills:`];
  if (gates.length) lines.push(...gates.slice(0, 2).map(gate => gate.line));
  else lines.push(`spacing ${gap} or points ${points} too tight → raise Radius, Steps or Points`);
  return lines.join('\n');
}

export function generateTree(skills: string[], points: number, seed: number, layout = layoutDefaults) {
  const rng = createRng(seed);
  const { radius, gap, steps, extra, degree } = layout;
  const ids = skills.filter(id => id !== 'strike');
  const blocked = impossible(ids.length + 1, layout, points);
  if (blocked) throw new Error(blocked);
  const stats: Stats = { spacing: 0, reach: 0, depth: 0, closest: 0, best: Infinity, cut: 0 };
  let best: Pick<Draft, 'root' | 'nodes' | 'edges'> | undefined;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const nodes = [{ id: 'strike', x: 0, y: 0 }, ...rng.shuffle(ids).map(id => {
      const angle = rng.nextFloat() * Math.PI * 2;
      const r = radius * Math.sqrt(rng.nextFloat());
      return { id, x: Math.cos(angle) * r, y: Math.sin(angle) * r };
    })];
    const pairs = nodes.flatMap((a, i) => nodes.slice(i + 1).map(b => ({
      a, b, distance: () => Math.hypot(a.x - b.x, a.y - b.y),
    })));
    for (let i = 0; i < steps; i++) {
      let moved = false;
      for (const { a, b, distance } of pairs) {
        const d = distance();
        if (d >= gap + 2) continue;
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        const shift = (gap + 3 - d) / (a === nodes[0] ? 1 : 2);
        const dx = Math.cos(angle) * shift, dy = Math.sin(angle) * shift;
        if (a !== nodes[0]) { a.x -= dx; a.y -= dy; }
        b.x += dx; b.y += dy;
        moved = true;
      }
      if (!moved) break;
      for (const node of nodes) {
        const scale = Math.max(1, Math.hypot(node.x, node.y) / radius);
        node.x /= scale; node.y /= scale;
      }
    }
    for (const n of nodes) { n.x = Math.round(n.x); n.y = Math.round(n.y); }
    if (pairs.some(p => p.distance() < gap)) {
      // How close relaxation got: a near miss means more steps, a wide miss means less room.
      stats.spacing++;
      stats.closest = Math.max(stats.closest, Math.round(Math.min(...pairs.map(p => p.distance()))));
      continue;
    }
    pairs.sort((a, b) => a.distance() - b.distance());
    const edges: string[][] = [];
    const tree = { root: 'strike', nodes, edges } as const;
    const positions = new Map(nodes.map(n => [n.id, n]));
    const groups = new Map(nodes.map(n => [n.id, n.id]));
    const count = (id: string) => edges.filter(e => e.includes(id)).length;
    for (const spanning of [true, false]) {
      for (const { a, b, distance } of pairs) {
        if (edges.length >= ids.length + extra) break;
        if (count(a.id) >= degree || count(b.id) >= degree || edges.some(e => e.includes(a.id) && e.includes(b.id))) continue;
        const left = groups.get(a.id)!, right = groups.get(b.id)!;
        if (spanning && left === right) continue;
        if (points === 1 && spanning && a !== nodes[0]) continue;
        const dx = b.x - a.x, dy = b.y - a.y;
        if (nodes.some(n => {
          const t = ((n.x - a.x) * dx + (n.y - a.y) * dy) / distance() ** 2;
          return t > 0 && t < 1 && Math.hypot(n.x - a.x - t * dx, n.y - a.y - t * dy) < 76;
        })) continue;
        if (edges.some(([u, v]) => {
          const c = positions.get(u)!, d = positions.get(v)!;
          return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
        })) continue;
        edges.push([a.id, b.id]);
        for (const [id, group] of groups) if (group === right) groups.set(id, left);
      }
    }
    const depths = distances(tree);
    if (depths.size !== nodes.length) {
      stats.reach++;
      stats.cut = Math.max(stats.cut, nodes.length - depths.size);
      continue;
    }
    const deepest = Math.max(...depths.values());
    if (deepest > points) {
      stats.depth++;
      stats.best = Math.min(stats.best, deepest);
      continue;
    }
    // Prefer the requested link count, then a layout balanced around the fixed root.
    const offset = Math.hypot(nodes.reduce((sum, n) => sum + n.x, 0), nodes.reduce((sum, n) => sum + n.y, 0));
    const score = offset / nodes.length - edges.length * radius;
    if (score < bestScore) {
      best = tree;
      bestScore = score;
    }
    if (attempt >= 12 && best?.edges.length === ids.length + extra) break;
  }
  if (best) return best;
  throw new Error(explain(stats, ids.length + 1, gap, points));
}
