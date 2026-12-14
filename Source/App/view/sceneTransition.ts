import { FADE_MS } from '@App/config/gameConfig';
import type { SceneId } from '@App/services/navigation';
import {
  fadeIn as fadeInInfra,
  fadeOut as fadeOutInfra,
  fadeToScene as fadeToSceneInfra,
} from '@Infrastructure/phaser/sceneTransition';
import type Phaser from 'phaser';

export function fadeToScene(scene: Phaser.Scene, target: SceneId): void {
  fadeToSceneInfra(scene, target, FADE_MS);
}

export function fadeOut(scene: Phaser.Scene): Promise<void> {
  return fadeOutInfra(scene, FADE_MS);
}

export function fadeIn(scene: Phaser.Scene): void {
  fadeInInfra(scene, FADE_MS);
}
