import { loadCatalog, loadIndex, loadLevel } from '@App/config/content/browser';
import type { Catalog } from '@App/config/content/catalog';
import type { Level } from '@App/config/content/levels';
import type { Result } from '@App/config/content/schema';

type LevelContent = Readonly<{ catalog: Catalog; level: Level }>;

export class ContentService {
  private loaded?: LevelContent;

  loadIndex(signal: AbortSignal) {
    return loadIndex(signal);
  }

  async load(id: number, signal: AbortSignal): Promise<Result<LevelContent>> {
    const catalog = await loadCatalog(signal);
    if (!catalog.ok) return catalog;
    const level = await loadLevel(id, catalog.value, signal);
    if (!level.ok) return level;
    signal.throwIfAborted();
    this.loaded = { catalog: catalog.value, level: level.value };
    return { ok: true, value: this.loaded };
  }

  invalidate() { this.loaded = undefined; }

  get(id: number): LevelContent {
    if (this.loaded?.level.id !== id) throw new Error('Level content unavailable');
    return this.loaded;
  }
}
