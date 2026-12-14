import Phaser from 'phaser';

/** Empty host scene; its UI is built by BaseCommand. */
export class BaseScene extends Phaser.Scene {
  constructor() {
    super('Base');
  }
}
