import { createIslandProcessor } from '@App/workers/processIsland';
import type { IslandRequest } from '@App/workers/islandProtocol';

const processRequest = createIslandProcessor(reply => self.postMessage(reply));
self.onmessage = (event: MessageEvent<IslandRequest>) => processRequest(event.data);
