import type { Catalog } from '@App/config/content/catalog';
import { readDraft } from '@App/config/content/levels';
import type { GenerationResult } from '@App/generator/opponents';
import { estimateIslandWork, islandDefaults } from '@App/generator/island';
import type { PoolInput } from '@App/services/IslandPoolService';
import { freezeReport } from '@App/services/tournamentReport';
import { createAttemptSeed } from '@App/services/browserAttemptSeed';

export const fields = {
  id: 'Level ID', participants: 'Participants', budget: 'Budget', best: 'Best of',
  islands: 'Islands', generations: 'Generations', population: 'Population', migration: 'Migration %', seed: 'Seed',
};
export type Field = keyof typeof fields | `cost:${string}`;
export type Preview = Extract<GenerationResult, { type: 'success' }> & { seed: number };
export type Check = { errors: Map<Field, string>; input?: PoolInput; estimate?: number };

export class EditorService {
  private values = new Map<Field, string>();
  private enabled = new Set<string>();
  catalog!: Catalog;
  preview?: Preview;
  notice = '';
  scroll = 0;

  initialize(catalog: Catalog, id: number) {
    this.catalog = catalog;
    const defaults = { id, participants: 3, budget: 100, best: '', islands: 2, generations: 2,
      population: islandDefaults.populationSize, migration: 0, seed: '' };
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) this.values.set(key, String(defaults[key]));
    for (const skill of Object.keys(catalog.skills)) {
      this.enabled.add(skill);
      this.values.set(`cost:${skill}`, skill === 'strike' ? '60' : '40');
    }
  }

  value(key: Field) { return this.values.get(key) ?? ''; }
  includes(id: string) { return this.enabled.has(id); }

  edit(key: Field, text: string) {
    if (text === this.value(key)) return;
    this.values.set(key, text);
    this.invalidate();
  }

  toggle(id: string) {
    if (this.enabled.has(id)) this.enabled.delete(id);
    else this.enabled.add(id);
    this.invalidate();
  }

  private invalidate() {
    this.notice = '';
    this.preview = undefined;
  }

  check(): Check {
    const errors = new Map<Field, string>();
    const number = (key: Field, min = 0, max = Number.MAX_SAFE_INTEGER) => {
      const text = this.value(key);
      const value = Number(text);
      if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < min || value > max) {
        errors.set(key, max < Number.MAX_SAFE_INTEGER ? `Use ${min} to ${max}` : `Whole number >= ${min}`);
      }
      return value;
    };
    const pool = Object.keys(this.catalog.skills).filter(id => this.includes(id))
      .map(skill_id => ({ skill_id, cost: number(`cost:${skill_id}`) }));
    const best = this.value('best') ? number('best', 1) : undefined;
    if (best !== undefined && best % 2 === 0) errors.set('best', 'Use an odd number');
    const id = number('id', 1);
    const participants = number('participants', 2);
    const budget = number('budget');
    const islands = number('islands', 1);
    const generations = number('generations', 1);
    const populationSize = number('population', 2);
    const migrationRate = number('migration', 0, 100) / 100;
    const masterSeed = this.value('seed') ? number('seed', 0, 0xffffffff) : 0;
    if (!pool.length) errors.set('budget', 'Select a skill');
    if (errors.size) return { errors };
    const draft = readDraft({ id, participants, budget, best_of: best, pool }, this.catalog);
    if (!draft.ok) return { errors: errors.set('budget', draft.issues[0].message) };
    const input = { draft: draft.value, catalog: this.catalog, islands, generations, populationSize, migrationRate, masterSeed };
    try {
      const work = estimateIslandWork({ ...input, islandId: 0, seed: masterSeed });
      if (!Number.isSafeInteger(work.maxTicks * islands)) throw new Error();
      return { input, estimate: islands * work.mainSeries, errors };
    } catch {
      return { errors: errors.set('population', 'Reduce workload') };
    }
  }

  snapshot() {
    const { input } = this.check();
    if (!input) throw new Error('Invalid editor draft');
    if (!this.value('seed')) input.masterSeed = createAttemptSeed();
    return freezeReport(structuredClone(input));
  }
}
