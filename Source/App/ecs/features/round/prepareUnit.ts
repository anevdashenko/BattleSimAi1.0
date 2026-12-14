import type { Catalog } from '@App/config/content/catalog';
import { validateSkillSelection } from '@App/config/content/levels';

export type PreparedUnit = Readonly<{
  participantId: string;
  skillIds: readonly string[];
}>;

/** Validate a purchased build once, before running a series of rounds. */
export function prepareUnit(
  participantId: string, orderedSkillIds: readonly string[], catalog: Catalog,
): PreparedUnit {
  if (!participantId.trim()) throw new Error('Missing participant ID');
  const result = validateSkillSelection(orderedSkillIds, catalog);
  if (!result.ok) {
    throw new Error(result.issues.map(i => `${i.path}: ${i.message}`).join(', '));
  }
  return Object.freeze({ participantId, skillIds: Object.freeze(result.value) });
}
