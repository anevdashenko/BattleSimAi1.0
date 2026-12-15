import type { ProgressService } from '@App/services/ProgressService';
import type { Catalog } from '@App/config/content/catalog';
import type { Level } from '@App/config/content/levels';
import type { ContentService } from '@App/services/ContentService';

export class LevelSelectionService {
  private selected?: number;
  private preview?: { catalog: Catalog; level: Level };

  select(id: number): void {
    this.selected = id;
    this.preview = undefined;
  }

  playtest(level: Level, catalog: Catalog) {
    this.selected = level.id;
    this.preview = { level, catalog };
  }

  get mode() { return this.preview ? 'playtest' : 'normal'; }

  recordResult(progress: ProgressService, levelId: number, rank: number) {
    if (this.mode === 'normal') progress.recordResult(levelId, rank);
  }

  content(source: ContentService) {
    return this.preview ?? source.get(this.levelId);
  }

  get levelId(): number {
    if (this.selected === undefined) throw new Error('No level selected');
    return this.selected;
  }
}
