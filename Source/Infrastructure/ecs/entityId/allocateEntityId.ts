let nextEntityId = 1;

/** Allocate a new stable entity id string (e.g. for ComponentEntityId). */
export function allocateEntityId(): string {
  const id = `e_${nextEntityId}`;
  nextEntityId += 1;
  return id;
}

/** Test-only / reset helper. */
export function resetEntityIdCounter(next = 1): void {
  nextEntityId = next;
}
