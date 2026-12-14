import { fadeIn, fadeOut } from '@App/view/sceneTransition';
import type { SceneId } from '@App/services/navigation';
import { waitForDefaultFont } from '@App/view/visual/waitForDefaultFont';
import Phaser from 'phaser';

export type SceneKey = SceneId; // 'Base' | 'Game'; Boot is bootstrap only, not shown via SceneService.

/**
 * Switches Phaser scenes for commands: fade out the current scene, stop every other
 * running scene, start the target and resolve once its `create` has run.
 */
export class SceneService {
  private current: Phaser.Scene | null = null;

  constructor(private readonly game: Phaser.Game) {}

  /** Currently shown scene, if any. */
  get currentScene(): Phaser.Scene | null {
    return this.current;
  }

  async show(key: SceneKey): Promise<Phaser.Scene> {
    const manager = this.game.scene;
    if (this.current !== null && this.current.sys.isActive()) {
      await fadeOut(this.current);
    }

    for (const running of manager.getScenes(true)) {
      if (running.scene.key !== key) {
        manager.stop(running.scene.key);
      }
    }

    const target = manager.getScene(key);
    const created = new Promise<Phaser.Scene>((resolve) => {
      target.sys.events.once(Phaser.Scenes.Events.CREATE, () => resolve(target));
    });
    manager.start(key);
    await created;

    // Ensure `RoundsBlack` is loaded before callers `scene.add.text` (no first-render fallback).
    await waitForDefaultFont();

    this.current = target;
    fadeIn(target);
    return target;
  }
}
