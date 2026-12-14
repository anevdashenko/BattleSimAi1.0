import { COLORS, GAME_HEIGHT, GAME_WIDTH } from '@App/config/gameConfig';
import { RootCommand } from '@App/commands/app/RootCommand';
import { BaseScene } from '@App/view/scenes/BaseScene';
import { BootScene } from '@App/view/scenes/BootScene';
import { GameScene } from '@App/view/scenes/GameScene';
import { dumpCommandTree, startRootCommand } from '@Infrastructure/command';
import { waitForDefaultFont } from '@App/view/visual/waitForDefaultFont';
import Phaser from 'phaser';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  backgroundColor: COLORS.background,
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, BaseScene, GameScene],
};

const game = new Phaser.Game(config);

// The whole app is driven by one command tree started from a single root.
// Wait for `RoundsBlack` before creating any Phaser text on `Base` (no first-render fallback).
game.events.once(Phaser.Core.Events.READY, () => {
  void (async (): Promise<void> => {
    // READY starts Boot's asynchronous preload. Wait until Phaser registers the font.
    const boot = game.scene.getScene('Boot');
    await new Promise<void>(resolve => boot.sys.events.once(Phaser.Scenes.Events.CREATE, () => resolve()));
    await waitForDefaultFont();
    await startRootCommand(new RootCommand(game));
  })();
});

// Dev only: `__commandTree()` in the browser console prints the live command tree.
if (import.meta.env.DEV) {
  Object.assign(window, {
    __commandTree: (): string => {
      const tree = dumpCommandTree();
      console.log(tree);
      return tree;
    },
  });
}
