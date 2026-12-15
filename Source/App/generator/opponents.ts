import { readLevel, type Level } from '@App/config/content/levels';
import { genomeKey, type Genome, type Pool } from '@App/generator/population';
import { runTournament } from '@App/services/TournamentService';

export type Finalist = { islandId: number; rank: number; skillIds: Genome; key: string; winRate: number };
export type Candidate = { key: string; skillIds: Genome; origins: { islandId: number; rank: number; winRate: number }[] };
export type GenerationResult =
  | { type: 'success'; level: Level; selected: Candidate[] }
  | { type: 'shortage'; requested: number; available: number; suggestion: string };

export function collectCandidates(pools: readonly Finalist[][]) {
  const unique = new Map<string, Candidate>();
  for (const pool of pools) {
    for (const { key, skillIds, islandId, rank, winRate } of pool) {
      let candidate = unique.get(key);
      if (!candidate) {
        candidate = { key, skillIds, origins: [] };
        unique.set(key, candidate);
      }
      candidate.origins.push({ islandId, rank, winRate });
    }
  }
  return unique;
}

export function compareFinalists({ draft, catalog }: Pool, builds: Genome[], attemptSeed: number) {
  const [playerSkillIds, ...opponents] = builds;
  if (!opponents.length) return genomeKey(playerSkillIds);
  const report = runTournament({
    catalog, attemptSeed, mode: 'summary', playerSkillIds,
    level: { ...draft, participants: builds.length, best_of: draft.best_of ?? catalog.game.best_of, opponents },
  });
  return genomeKey(report.standings[0].skillIds);
}

export function selectOpponents({ draft, catalog }: Pool, pools: Finalist[][],
  candidates: Map<string, Candidate>, boss: string): GenerationResult {
  const remaining = new Map(candidates);
  const winner = remaining.get(boss);
  if (!winner) throw new Error('Unknown boss');
  const selected = [winner];
  remaining.delete(boss);
  const cursors = pools.map(() => 0);
  const requested = draft.participants - 1;
  while (selected.length < requested) {
    const before = selected.length;
    for (const [id, pool] of pools.entries()) {
      while (cursors[id] < pool.length) {
        const key = pool[cursors[id]++].key;
        const candidate = remaining.get(key);
        if (!candidate) continue;
        selected.push(candidate);
        remaining.delete(key);
        break;
      }
      if (selected.length === requested) break;
    }
    if (before === selected.length) throw new Error('Inconsistent finalist pool');
  }
  const level = readLevel({ ...draft, opponents: selected.map(item => item.skillIds) }, catalog, draft.id);
  if (!level.ok) throw new Error(level.issues[0].message);
  return { type: 'success', level: level.value, selected };
}
