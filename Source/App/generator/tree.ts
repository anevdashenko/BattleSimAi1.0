import { createRng } from '@Infrastructure/random/rng';
import { distances, type Draft } from '@App/config/content/levels';

export type Layout = { radius: number; gap: number; steps: number; extra: number; degree: number };
export const layoutDefaults: Layout = { radius: 238, gap: 168, steps: 80, extra: 1, degree: 4 };

type Point = { x: number; y: number };

function side(a: Point, b: Point, p: Point) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

export function generateTree(skills: string[], points: number, seed: number, layout = layoutDefaults) {
  const rng = createRng(seed);
  const { radius, gap, steps, extra, degree } = layout;
  const ids = skills.filter(id => id !== 'strike');
  let best: Pick<Draft, 'root' | 'nodes' | 'edges'> | undefined;
  let bestScore = Infinity;
  for (let attempt = 0; attempt < 64; attempt++) {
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
    if (pairs.some(p => p.distance() < gap)) continue;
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
    if (depths.size !== nodes.length || Math.max(...depths.values()) > points) continue;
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
  throw new Error('No reachable layout. Increase radius, links, degree or points.');
}
