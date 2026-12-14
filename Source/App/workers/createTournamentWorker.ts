export function createTournamentWorker(): Worker {
  return new Worker(new URL('./tournament.worker.ts', import.meta.url), { type: 'module' });
}
