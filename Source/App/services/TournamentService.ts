import type { Catalog } from '@App/config/content/catalog';
import { validateLoadout, type Level } from '@App/config/content/levels';
import type { Immutable } from '@App/config/content/schema';
import { createWorld } from '@App/ecs/world';
import { finishTick } from '@App/ecs/tick';
import {
  assignRanksSystem, drawLots, pairs, partition, resetPlayoffSystem,
  type Participant, type Resolution,
} from '@App/ecs/features/tournament/ranking';
import { scoreSeriesSystem } from '@App/ecs/features/tournament/scoreSeriesSystem';
import { matchIdentity, runSeries, type SeriesInput, type SeriesReport, type SeriesSummary } from '@App/services/SeriesService';

export type TournamentProgress =
  | { phase: 'main'; completed: number; total: number }
  | { phase: 'playoff'; completed: number; pass: number };

export class TournamentMatchError extends Error {
  constructor(readonly matchId: string, cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

type ProgressListener = (progress: TournamentProgress) => void;

export type TournamentInput = {
  catalog: Catalog;
  level: Level;
  playerSkillIds: readonly string[];
  attemptSeed: number;
  mode?: 'full' | 'summary';
};

type Standing = { id: string; rank: number; points: number; skillIds: readonly string[] };
type Report<T extends SeriesReport | SeriesSummary> = Immutable<{
  levelId: number;
  attemptSeed: number;
  playerId: string;
  standings: Standing[];
  matches: (T & { sequence: number })[];
  resolution: Resolution[];
}>;

export type TournamentReport = Report<SeriesReport>;
export type TournamentSummary = Report<SeriesSummary>;

function freezeReport<T>(value: T): Immutable<T> {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freezeReport(child);
    Object.freeze(value);
  }
  return value as Immutable<T>;
}

export function runTournament(input: TournamentInput & { mode?: 'full' }, progress?: ProgressListener): TournamentReport;
export function runTournament(input: TournamentInput & { mode: 'summary' }, progress?: ProgressListener): TournamentSummary;
export function runTournament(input: TournamentInput, progress?: ProgressListener): TournamentReport | TournamentSummary;
export function runTournament(input: TournamentInput, progress?: ProgressListener) {
  const { level, catalog, attemptSeed, playerSkillIds, mode = 'full' } = input;
  const world = createWorld();
  const tournament = world.add({ ComponentSeriesCount: 0 });
  const playerId = 'player';
  const builds = [playerSkillIds, ...level.opponents];
  if (builds.length !== level.participants || builds.length < 2) throw new Error('Invalid tournament roster');
  const participants = builds.map((ids, i) => {
    const id = i === 0 ? playerId : `ai-${i}`;
    const checked = validateLoadout(ids, level, catalog);
    if (!checked.ok) throw new Error(`${id}: ${checked.issues[0].message}`);
    const entry: Participant = {
      ComponentEntityId: { id }, ComponentParticipantId: id, ComponentLoadout: checked.value,
      ComponentPoints: 0, ComponentPlayoffPoints: 0,
    };
    world.add(entry);
    return entry;
  });
  const matches: ((SeriesReport | SeriesSummary) & { sequence: number })[] = [];
  const resolution: Resolution[] = [];

  const mainTotal = participants.length * (participants.length - 1) / 2;

  function playGroup(group: Participant[], match: NonNullable<SeriesInput['match']>) {
    for (const [a, b] of pairs(group)) {
      let report: SeriesReport | SeriesSummary;
      try {
        report = runSeries({
          left: { participantId: a.ComponentParticipantId, skillIds: a.ComponentLoadout },
          right: { participantId: b.ComponentParticipantId, skillIds: b.ComponentLoadout },
          catalog, bestOf: level.best_of, attemptSeed, match, mode,
        });
      } catch (error) {
        const pair = [a.ComponentParticipantId, b.ComponentParticipantId] as const;
        throw new TournamentMatchError(JSON.stringify(matchIdentity(attemptSeed, match, pair)), error);
      }
      const sequence = matches.length;
      world.addComponent(tournament, 'EventSeriesCompleted', {
        sequence, phase: report.phase, participantIds: report.participantIds, outcome: report.outcome,
      });
      scoreSeriesSystem(world);
      finishTick(world);
      matches.push({ ...report, sequence });
      progress?.(match.phase === 'main'
        ? { phase: 'main', completed: matches.length, total: mainTotal }
        : { phase: 'playoff', completed: matches.length - mainTotal, pass: match.pass });
    }
  }

  // Resolve each consecutive block in place. A split inherits its parent's pass count.
  function resolve(group: Participant[], pass: number): Participant[] {
    if (group.length === 1) return group;
    if (pass === 3) {
      const { order, decision } = drawLots(group, attemptSeed);
      resolution.push(decision);
      return order;
    }
    const groupId = JSON.stringify(group.map(p => p.ComponentParticipantId).sort());
    resetPlayoffSystem(group);
    playGroup(group, { phase: 'playoff', groupId, pass: pass + 1 });
    resolution.push({
      kind: 'playoff', groupId, pass: pass + 1,
      scores: group.map(p => ({ id: p.ComponentParticipantId, points: p.ComponentPlayoffPoints })),
    });
    return partition(group, pass + 1).flatMap(block => resolve(block, pass + 1));
  }

  playGroup(participants, { phase: 'main', groupId: null, pass: 0 });
  world.addComponent(tournament, 'TagMainComplete', true);
  const ordered = partition(participants, 0).flatMap(block => resolve(block, 0));
  assignRanksSystem(world, ordered);
  const standings = ordered.map(p => ({
    id: p.ComponentParticipantId, rank: p.ComponentRank!, points: p.ComponentPoints, skillIds: p.ComponentLoadout,
  }));
  return freezeReport({ levelId: level.id, attemptSeed, playerId, standings, matches, resolution });
}

export function selectHistory(report: TournamentReport) {
  return report.matches;
}

export function selectPlayerMainMatches({ matches, playerId }: TournamentReport) {
  return matches.filter(m => m.phase === 'main' && m.participantIds.includes(playerId)).map(m => {
    const playerLeft = m.participantIds[0] === playerId;
    return {
      matchId: m.matchId,
      opponentId: m.participantIds[playerLeft ? 1 : 0],
      playerScore: playerLeft ? m.score.left : m.score.right,
      opponentScore: playerLeft ? m.score.right : m.score.left,
      result: m.outcome.kind === 'doubleLoss' ? 'doubleLoss' :
        m.outcome.winnerId === playerId ? 'victory' : 'defeat',
    } as const;
  });
}
