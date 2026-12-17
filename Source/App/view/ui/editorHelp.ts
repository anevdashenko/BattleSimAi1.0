import type { Field } from '@App/services/EditorService';

/** Hover help for every level-editor input, keyed by `EditorService` field. */
export const FIELD_HELP: Record<Field, string> = {
  id: 'Level ID — saved as levels/level_<id>.json and listed in the level menu. '
    + 'Whole number from 1; pick a free one, otherwise the save asks before overwriting.',
  participants: 'How many fighters take part: you plus bot opponents. The finished level stores '
    + 'participants − 1 opponent builds picked from the generated tree, and every generation plays '
    + 'a round robin of this size. Minimum 2 — each extra player multiplies the matches to simulate.',
  points: 'Unlock depth: the longest path from strike may have Points links, so a build equips up to '
    + 'Points + 1 skills (strike included) and every skill must sit within Points links of strike. '
    + 'Raise it for deeper trees and bigger builds — the number of possible builds then grows fast.',
  best: 'Rounds per duel — an odd number (1, 3, 5 …); the side with the majority of round wins takes '
    + 'the series. Blank keeps the catalog default. Longer series are more decisive, but every duel '
    + 'then simulates more rounds.',
  islands: 'Separate evolution islands: each keeps its own bot population, and after every generation '
    + 'the islands exchange their best builds (see Migration %). 1 island = plain evolution; more '
    + 'islands explore more strategies in parallel and cost proportionally more work.',
  generations: 'Breeding rounds per island. Each generation plays a full round robin, scores it, then '
    + 'crosses and mutates the best builds into the next population. More generations make stronger '
    + 'bots, but the tournament count grows linearly.',
  population: 'Bots per island per generation (minimum 2). Every generation runs population × '
    + '(population − 1) / 2 main duels plus playoffs — together with Generations this is the main '
    + 'cost of the whole generation run.',
  migration: 'Percent (0–100) of an island population replaced by the best builds from the other '
    + 'islands after each generation. 0 = islands evolve in isolation, high values mix the pools '
    + 'quickly. Ignored when Islands is 1.',
  seed: 'Master random seed for the run: the same seed with the same settings always produces the '
    + 'same level. Blank = a fresh random seed each run — it is shown while generating and stored '
    + 'in the level.',
  radius: 'Layout only — no effect on gameplay. Skill nodes are placed inside a circle of this radius '
    + 'around strike and then pushed apart. Increase it when the error says the spacing needs a '
    + 'bigger radius.',
  gap: 'Layout only — no effect on gameplay. Minimum distance in pixels between any two skill nodes, '
    + 'which keeps the tree readable. Generation fails when the radius cannot fit every enabled skill '
    + 'this far apart.',
  steps: 'Layout only — no effect on gameplay. Relaxation iterations that push overlapping nodes '
    + 'apart. Increase it when the error reports a "closest" spacing only slightly below the required '
    + 'gap: the nodes were still moving.',
  extra: 'Cross-links beyond the spanning tree, so a skill can unlock through more than one path (the '
    + 'graph gets cycles). 0 = a plain tree. The total is capped at (skills − 1) + Extra links and '
    + 'still obeys Max links per node.',
  degree: 'Maximum links allowed on one node — it caps how large the tree can grow. Together with '
    + 'Points it sets the ceiling: depth 2 with Max links 4 fits at most 17 skills, so raise one of '
    + 'them for a big skill pool.',
};

/** Help text for a field key; `undefined` when the key is unknown. */
export function fieldHelp(key: string): string | undefined {
  return FIELD_HELP[key as Field];
}
