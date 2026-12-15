import type { GenerationMetrics, IslandInput } from '@App/generator/island';
import type { Finalist } from '@App/generator/opponents';
import type { Genome } from '@App/generator/population';

type Envelope = { jobId: number; islandId: number };
export type IslandRequest = Envelope & (
  | { type: 'start'; input: IslandInput; migrantCount: number }
  | { type: 'resume'; generation: number; migrants: Genome[] }
  | { type: 'compare'; builds: Genome[]; seed: number }
);
export type IslandReply = Envelope & (
  | { type: 'progress'; metrics: GenerationMetrics; finalists: Finalist[] }
  | { type: 'ranking'; keys: string[] }
  | { type: 'failure'; reason: string; matchId?: string }
);
