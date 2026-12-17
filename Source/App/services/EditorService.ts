import type { Catalog } from '@App/config/content/catalog';
import { generateTree, layoutDefaults, recommendLayout } from '@App/generator/tree';
import { builds, readDraft } from '@App/config/content/levels';
import type { GenerationResult } from '@App/generator/opponents';
import { estimateIslandWork, islandDefaults } from '@App/generator/island';
import type { PoolInput } from '@App/services/IslandPoolService';
import { freezeReport } from '@App/services/tournamentReport';
import { createAttemptSeed } from '@App/services/browserAttemptSeed';

export const fields = {
  id: 'Level ID', participants: 'Participants', points: 'Points', best: 'Best of',
  islands: 'Islands', generations: 'Generations', population: 'Population', migration: 'Migration %', seed: 'Seed',
  radius: 'Radius', gap: 'Spacing', steps: 'Steps', extra: 'Extra links', degree: 'Max links',
};
export type Field = keyof typeof fields;
/** Valid spacing range; the recommendation clamps into it before sizing the radius. */
const gapRange = [156, 600] as const;
export type Preview = GenerationResult & { seed: number };
export type Check = { errors: Map<Field, string>; input?: PoolInput; estimate?: number; layoutError?: string };

export class EditorService {
  private values = new Map<Field, string>();
  private enabled = new Set<string>();
  catalog!: Catalog;
  preview?: Preview;
  notice = '';
  scroll = 0;
  tree?: ReturnType<typeof generateTree>;
  treeSeed = 0;

  initialize(catalog: Catalog, id: number) {
    this.catalog = catalog;
    const defaults = { id, participants: 3, points: 2, ...layoutDefaults, best: '', islands: 2, generations: 2,
      population: islandDefaults.populationSize, migration: 0, seed: '' };
    for (const key of Object.keys(fields) as (keyof typeof fields)[]) this.values.set(key, String(defaults[key]));
    this.enabled = new Set(Object.keys(catalog.skills));
  }

  value(key: Field) { return this.values.get(key) ?? ''; }
  includes(id: string) { return this.enabled.has(id); }

  edit(key: Field, text: string) {
    if (text === this.value(key)) return;
    if (key in layoutDefaults || key === 'seed') this.tree = undefined;
    this.values.set(key, text);
    this.invalidate();
  }

  toggle(id: string) {
    if (id === 'strike') return;
    this.tree = undefined;
    if (this.enabled.has(id)) this.enabled.delete(id);
    else this.enabled.add(id);
    this.invalidate();
  }

  /** Fill Points, Radius, Spacing, Steps, Max links and Extra links with the values that fit the enabled skill count. */
  recommend() {
    const count = Object.keys(this.catalog.skills).filter(id => this.includes(id)).length;
    const wanted = Math.min(gapRange[1], Math.max(gapRange[0], Number(this.value('gap')) || layoutDefaults.gap));
    const fit = recommendLayout(count, wanted);
    const gap = Math.max(gapRange[0], fit.gap);
    this.tree = undefined;
    this.edit('points', String(fit.points));
    this.edit('gap', String(gap));
    for (const key of ['radius', 'steps', 'degree', 'extra'] as const) this.edit(key, String(fit[key]));
    this.notice = `Recommended for ${count} skills (points ${fit.points}, gap ${gap})`;
  }

  private invalidate() {
    this.notice = '';
    this.preview = undefined;
  }

  check(): Check { return this.prepare(false); }
  generateTree(): Check { return this.prepare(true); }

  private prepare(generate: boolean): Check {
    const errors = new Map<Field, string>();
    const number = (key: Field, min = 0, max = Number.MAX_SAFE_INTEGER) => {
      const text = this.value(key);
      const value = Number(text);
      if (!/^\d+$/.test(text) || !Number.isSafeInteger(value) || value < min || value > max) {
        errors.set(key, max < Number.MAX_SAFE_INTEGER ? `Use ${min} to ${max}` : `Whole number >= ${min}`);
      }
      return value;
    };
    const skills = Object.keys(this.catalog.skills).filter(id => this.includes(id));
    const layout = {
      radius: number('radius', 160, 1200), gap: number('gap', ...gapRange), steps: number('steps', 1, 500),
      extra: number('extra', 0, 100), degree: number('degree', 1, 100),
    };
    const best = this.value('best') ? number('best', 1) : undefined;
    if (best !== undefined && best % 2 === 0) errors.set('best', 'Use an odd number');
    const id = number('id', 1);
    const participants = number('participants', 2);
    const points = number('points', skills.length > 1 ? 1 : 0);
    const islands = number('islands', 1);
    const generations = number('generations', 1);
    const populationSize = number('population', 2);
    const migrationRate = number('migration', 0, 100) / 100;
    const masterSeed = this.value('seed') ? number('seed', 0, 0xffffffff) : 0;
    if (errors.size) return { errors };
    if (generate) {
      this.invalidate();
      this.tree = undefined;
      this.treeSeed = this.value('seed') ? masterSeed : createAttemptSeed();
      try {
        this.tree = generateTree(skills, points, this.treeSeed, layout);
      } catch (error) {
        this.notice = error instanceof Error ? error.message : String(error);
      }
    }
    if (!this.tree) return { errors };
    const draft = readDraft({ id, participants, points, best_of: best, ...this.tree }, this.catalog);
    if (!draft.ok) return { errors, layoutError: draft.issues[0].message };
    const input = { draft: draft.value, catalog: this.catalog, islands, generations, populationSize, migrationRate, masterSeed };
    try {
      const work = estimateIslandWork({ ...input, islandId: 0, seed: masterSeed });
      if (!Number.isSafeInteger(work.maxTicks * islands)) throw new Error();
      const count = builds(input.draft, this.catalog).length;
      return { input, estimate: islands * work.mainSeries + count * (count - 1) / 2, errors };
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
