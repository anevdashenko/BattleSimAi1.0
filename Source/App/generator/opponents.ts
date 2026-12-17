import { readLevel, type Level } from '@App/config/content/levels';
import { genomeKey, type Genome, type Pool } from '@App/generator/population';
import { runTournament } from '@App/services/TournamentService';
import { tournamentLog } from '@App/services/tournamentLog';
import { formatDuration, progressLog } from '@Infrastructure/log';

export type Finalist = { islandId: number; rank: number; skillIds: Genome; key: string; winRate: number };
export type Candidate = { key: string; skillIds: Genome; origins: { islandId: number; rank: number; winRate: number }[] };
export type GenerationResult = { type: 'success'; level: Level; selected: Candidate[] };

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
  if (!opponents.length) return [genomeKey(playerSkillIds)];
  const started = performance.now();
  const report = runTournament({
    catalog, attemptSeed, mode: 'summary', playerSkillIds,
    level: { ...draft, participants: builds.length, best_of: draft.best_of ?? catalog.game.best_of, opponents },
  }, tournamentLog('boss comparison'));
  progressLog('boss comparison', `${builds.length} builds, ${report.matches.length} series, `
    + formatDuration(performance.now() - started));
  return report.standings.map(row => genomeKey(row.skillIds));
}

export function selectOpponents({ draft, catalog }: Pool, candidates: Map<string, Candidate>,
  ranking: string[]): GenerationResult {
  if (!ranking.length || new Set(ranking).size !== candidates.size || ranking.length !== candidates.size) {
    throw new Error('Incomplete ranking');
  }
  const ordered = ranking.map(key => {
    const candidate = candidates.get(key);
    if (!candidate) throw new Error('Unknown finalist');
    return candidate;
  }).sort((a, b) => b.skillIds.length - a.skillIds.length);
  const selected = Array.from({ length: draft.participants - 1 }, (_, i) => ordered[i % ordered.length]);
  const level = readLevel({ ...draft, opponents: selected.map(item => item.skillIds) }, catalog, draft.id);
  if (!level.ok) throw new Error(level.issues[0].message);
  return { type: 'success', level: level.value, selected };
}
