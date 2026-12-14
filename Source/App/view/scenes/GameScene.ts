import Phaser from 'phaser';

/** Empty host scene; its UI is built by GameCommand. */
export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }
}
