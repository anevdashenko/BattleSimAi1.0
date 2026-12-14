/** Draw once per tournament attempt, before sending the job to a worker. */
export function createAttemptSeed(previous?: number): number {
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] === previous);
  return buffer[0];
}
