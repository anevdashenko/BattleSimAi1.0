import { afterEach, describe, expect, it, vi } from 'vitest';
import { readCatalog } from '@App/config/content/catalog';
import { readLevel } from '@App/config/content/levels';
import { scoreSeriesSystem } from '@App/ecs/features/tournament/scoreSeriesSystem';
import { createWorld } from '@App/ecs/world';
import { finishTick } from '@App/ecs/tick';
import { createRng } from '@Infrastructure/random/rng';
import * as series from '@App/services/SeriesService';
import { runTournament, selectHistory, selectPlayerMainMatches } from '@App/services/TournamentService';

function fixture(n: number, bestOf = 1) {
  const parsed = readCatalog({
    game: { max_ticks: 1, tick_ms: 100, unit: { max_hp: 10, base_stats: { DamageMin: 10, DamageMax: 10 } } },
    skills: {
      strike: { components: [{ component_id: 'StatModifier', params: { modifiers: { BonusDamage: 1 } } }] },
      attack: { components: [
        { component_id: 'Cooldown', params: { ms: 100 } },
        { component_id: 'Effects', params: { ids: ['hit'] } },
      ] },
    },
    effects: { hit: { target: 'enemy', components: [{ component_id: 'DamageEffect', params: {} }] } },
  });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  const catalog = parsed.value;
  const level = readLevel({
    id: 7, participants: n, points: 2, best_of: bestOf,
    root: 'strike', nodes: [{ id: 'strike', x: 0, y: 0 }, { id: 'attack', x: 1, y: 0 }], edges: [['strike', 'attack']],
    opponents: Array.from({ length: n - 1 }, () => ['strike']),
  }, catalog, 7);
  if (!level.ok) throw new Error(JSON.stringify(level.issues));
  return { catalog, level: level.value, playerSkillIds: ['strike'], attemptSeed: 42 };
}

// Keep real scheduling, seeds and match metadata, substituting only the scripted series results.
function script(decide: (a: string, b: string, pass: number) => string | undefined) {
  const original = series.runSeries;
  vi.spyOn(series, 'runSeries').mockImplementation(input => {
    const report = original(input);
    const [a, b] = report.participantIds;
    const winnerId = decide(a, b, report.pass);
    if (!winnerId) return report;
    return {
      ...report, outcome: { kind: 'winner', winnerId },
      score: { left: Number(winnerId === a), right: Number(winnerId === b) },
    };
  });
}

afterEach(() => vi.restoreAllMocks());

describe('round robin tournament', () => {
  it('bounds ten identical passive builds at 45 main and 135 playoff matches', () => {
    const input = fixture(10, 5);
    const report = runTournament(input);
    const history = selectHistory(report);
    expect(history).toHaveLength(180);
    const main = history.filter(m => m.phase === 'main');
    expect(main).toHaveLength(45);
    expect(new Set(main.map(m => JSON.stringify(m.participantIds))).size).toBe(45);
    expect(new Set(history.map(m => m.matchId)).size).toBe(180);
    expect(history.every((m, i) => m.sequence === i && m.bestOf === 5 && m.rounds.length === 5)).toBe(true);
    expect(selectPlayerMainMatches(report)).toHaveLength(9);
    expect(selectPlayerMainMatches(report).every(m => m.result === 'doubleLoss')).toBe(true);
    expect(report.standings.every((p, i) => p.points === 0 && p.rank === i + 1)).toBe(true);
    const sortedIds = report.standings.map(p => p.id).sort();
    const label = JSON.stringify(['lot', sortedIds]);
    const permutation = createRng(42).fork(label).shuffle(sortedIds);
    expect(report.resolution.at(-1)).toEqual({ kind: 'lot', sortedIds, label, permutation });
    expect(report.standings.map(p => p.id)).toEqual(permutation);
    expect(runTournament(input)).toEqual(report);
    expect(Object.isFrozen(report.standings[0].skillIds)).toBe(true);
    expect(Object.isFrozen(history[0].rounds[0].finalHp)).toBe(true);
    expect(Object.isFrozen(input.playerSkillIds)).toBe(false);
  });

  it('resolves a three-way cycle and an independent two-way tie without changing main points', () => {
    const top = ['ai-1', 'ai-2', 'ai-3'];
    script((a, b, pass) => {
      if (pass) return a;
      if (!top.includes(a)) return undefined;
      if (!top.includes(b)) return a;
      return a === 'ai-1' && b === 'ai-3' ? b : a;
    });
    const report = runTournament(fixture(5));
    expect(report.standings.map(p => [p.id, p.points])).toEqual([
      ['ai-1', 3], ['ai-2', 3], ['ai-3', 3], ['ai-4', 0], ['player', 0],
    ]);
    const decisive = report.matches.filter(m => m.phase === 'main' && m.outcome.kind === 'winner');
    expect(report.standings.reduce((sum, p) => sum + p.points, 0)).toBe(decisive.length);
    expect(report.matches.filter(m => m.pass === 1).map(m => m.participantIds)).toEqual([
      ['ai-1', 'ai-2'], ['ai-1', 'ai-3'], ['ai-2', 'ai-3'], ['ai-4', 'player'],
    ]);
    expect(report.resolution).toHaveLength(2);
  });

  it('inherits pass depth and draws lots only within the unresolved subgroup', () => {
    script((a, b, pass) => pass === 2 && b === 'player' ? a : undefined);
    const report = runTournament(fixture(3));
    expect(report.matches.map(m => m.pass)).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3]);
    expect(report.standings[2]).toMatchObject({ id: 'player', rank: 3, points: 0 });
    expect(report.resolution[2]).toMatchObject({ pass: 3, scores: [{ points: 0 }, { points: 0 }] });
    expect(report.resolution[3]).toMatchObject({ kind: 'lot', sortedIds: ['ai-1', 'ai-2'] });
  });

  it('preserves canonical replay sides and presents scores relative to the player', () => {
    const input = { ...fixture(2), playerSkillIds: ['strike', 'attack'] };
    const report = runTournament(input);
    expect(report.matches).toHaveLength(1);
    expect(report.standings[0]).toEqual({ id: 'player', rank: 1, points: 1, skillIds: ['strike', 'attack'] });
    expect(selectPlayerMainMatches(report)[0]).toMatchObject({
      result: 'victory', opponentId: 'ai-1', playerScore: 1, opponentScore: 0,
    });
    expect(selectHistory(report)[0].score).toEqual({ left: 0, right: 1 });
    const compact = runTournament({ ...input, mode: 'summary' });
    expect(compact.standings).toEqual(report.standings);
    expect(compact.matches[0]).not.toHaveProperty('rounds');
  });

  it('displays the player on the left without changing the order of the history', () => {
    const report = runTournament({ ...fixture(2), playerSkillIds: ['strike', 'attack'] });
    const opponentView = selectPlayerMainMatches({ ...report, playerId: 'ai-1' });
    expect(opponentView[0]).toMatchObject({
      result: 'defeat', opponentId: 'player', playerScore: 0, opponentScore: 1,
    });
    expect(report.matches[0].participantIds).toEqual(['ai-1', 'player']);
  });

  it('rejects invalid builds before simulating', () => {
    expect(() => runTournament({ ...fixture(2), playerSkillIds: [] })).toThrow(/player/);
  });

  it('consumes a series once and rejects main scoring after playoff entry', () => {
    const world = createWorld();
    const player = world.add({ ComponentEntityId: { id: 'p' }, ComponentPoints: 0 });
    const tournament = world.add({ ComponentSeriesCount: 0 });
    const event = {
      sequence: 0, phase: 'main', participantIds: ['p', 'q'], outcome: { kind: 'winner', winnerId: 'p' },
    } as const;
    world.addComponent(tournament, 'EventSeriesCompleted', event);
    scoreSeriesSystem(world);
    scoreSeriesSystem(world);
    finishTick(world);
    expect(player.ComponentPoints).toBe(1);
    expect(tournament.EventSeriesCompleted).toBeUndefined();
    world.addComponent(tournament, 'TagMainComplete', true);
    world.addComponent(tournament, 'EventSeriesCompleted', { ...event, sequence: 1 });
    expect(() => scoreSeriesSystem(world)).toThrow(/phase/);
    expect(player.ComponentPoints).toBe(1);
  });
});
