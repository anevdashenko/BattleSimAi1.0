import { processTournament } from '@App/workers/processTournament';
import type { RunMessage, WorkerReply } from '@App/workers/protocol';

const scope: {
  onmessage: ((event: MessageEvent<RunMessage>) => void) | null;
  postMessage(message: WorkerReply): void;
} = self;

scope.onmessage = event => processTournament(event.data, reply => scope.postMessage(reply));
