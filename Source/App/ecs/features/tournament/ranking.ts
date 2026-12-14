import type { Entity, GameWorld } from '@App/ecs/world';
import { createRng } from '@Infrastructure/random/rng';

export type Participant = Entity & Required<Pick<Entity,
  'ComponentParticipantId' | 'ComponentLoadout' | 'ComponentPoints' | 'ComponentPlayoffPoints'>>;

export type Resolution =
  | { kind: 'playoff'; groupId: string; pass: number; scores: { id: string; points: number }[] }
  | { kind: 'lot'; sortedIds: string[]; label: string; permutation: string[] };

export function* pairs(group: readonly Participant[]) {
  for (let i = 0; i < group.length; i++) {
    for (let j = i + 1; j < group.length; j++) {
      yield [group[i], group[j]] as const;
    }
  }
}

export function partition(group: readonly Participant[], pass: number): Participant[][] {
  const key = pass === 0 ? 'ComponentPoints' : 'ComponentPlayoffPoints';
  const blocks: Participant[][] = [];
  for (const entry of [...group].sort((a, b) => b[key] - a[key])) {
    const previous = blocks.at(-1);
    if (previous && previous[0][key] === entry[key]) previous.push(entry);
    else blocks.push([entry]);
  }
  return blocks;
}

export function resetPlayoffSystem(group: readonly Participant[]) {
  for (const participant of group) participant.ComponentPlayoffPoints = 0;
}

export function drawLots(group: readonly Participant[], seed: number) {
  const sorted = [...group].sort((a, b) =>
    a.ComponentParticipantId < b.ComponentParticipantId ? -1 : a.ComponentParticipantId > b.ComponentParticipantId ? 1 : 0);
  const sortedIds = sorted.map(p => p.ComponentParticipantId);
  const label = JSON.stringify(['lot', sortedIds]);
  const order = createRng(seed).fork(label).shuffle(sorted);
  const permutation = order.map(p => p.ComponentParticipantId);
  return { order, decision: { kind: 'lot' as const, sortedIds, label, permutation } };
}

export function assignRanksSystem(world: GameWorld, ordered: readonly Participant[]) {
  ordered.forEach((entry, i) => world.addComponent(entry, 'ComponentRank', i + 1));
}
