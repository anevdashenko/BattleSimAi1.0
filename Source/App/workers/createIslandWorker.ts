export function createIslandWorker(): Worker {
  return new Worker(new URL('./island.worker.ts', import.meta.url), { type: 'module' });
}
