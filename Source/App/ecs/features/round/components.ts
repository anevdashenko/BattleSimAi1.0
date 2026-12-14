export type ComponentParticipantId = string;
export type ComponentTick = number;
export type ComponentTickLimit = number;
export type ComponentSeed = number;
export type ComponentNextSequence = number;
export type ComponentNextEventSequence = number;
export type ComponentRoundOutcome =
  | { kind: 'winner'; winnerId: string; reason: 'ko' | 'timeout' }
  | { kind: 'doubleLoss'; reason: 'doubleKO' | 'timeout' };
