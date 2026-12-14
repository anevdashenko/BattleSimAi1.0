import Phaser from 'phaser';

export function fadeToScene(scene: Phaser.Scene, target: string, fadeMs: number): void {
  scene.cameras.main.fadeOut(fadeMs, 0, 0, 0);
  scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
    scene.scene.start(target);
  });
}

export function fadeOut(scene: Phaser.Scene, fadeMs: number): Promise<void> {
  return new Promise((resolve) => {
    scene.cameras.main.fadeOut(fadeMs, 0, 0, 0);
    scene.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => resolve());
  });
}

export function fadeIn(scene: Phaser.Scene, fadeMs: number): void {
  scene.cameras.main.fadeIn(fadeMs, 0, 0, 0);
}
