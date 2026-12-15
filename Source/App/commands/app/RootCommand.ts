import { ProgressService } from '@App/services/ProgressService';
import { LevelSelectionService } from '@App/services/LevelSelectionService';
import { ContentService } from '@App/services/ContentService';
import { AppStateCommand } from '@App/commands/app/AppStateCommand';
import { EditorKey, ContentKey, ProgressKey, LevelSelectionKey, NavigationKey, PauseKey, SceneServiceKey } from '@App/commands/contextKeys';
import { NavigationService } from '@App/services/navigation';
import { PauseService } from '@App/services/pauseService';
import { SceneService } from '@App/services/sceneService';
import { Command } from '@Infrastructure/command';
import type Phaser from 'phaser';

/** Root of the command tree: registers services, then runs the app state machine. */
export class RootCommand extends Command {
  constructor(private readonly game: Phaser.Game) {
    super();
  }

  protected async execute(): Promise<void> {
    this.context.put(SceneServiceKey, new SceneService(this.game));
    this.context.put(NavigationKey, new NavigationService());
    this.context.put(PauseKey, new PauseService());
    this.context.put(ContentKey, new ContentService());
    this.context.put(LevelSelectionKey, new LevelSelectionService());
    this.context.put(ProgressKey, ProgressService.browser());
    if (import.meta.env.DEV && typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('dev') === '1') {
      const { EditorService } = await this.wait(import('@App/services/EditorService'));
      this.context.put(EditorKey, new EditorService());
      this.addDisposer(() => this.context.remove(EditorKey));
    }
    await this.runChild(new AppStateCommand());
  }
}
