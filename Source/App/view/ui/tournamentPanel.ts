import type Phaser from 'phaser';
import { arenaBackdrop } from '@App/view/ui/arenaBackdrop';
import { DEPTH } from '@App/view/ui/depth';
import { addGameText } from '@App/view/ui/gameText';
import { createTextButton } from '@App/view/ui/textButton';

export function tournamentPanel(scene: Phaser.Scene, depth: number = DEPTH.screen) {
  const backdrop = arenaBackdrop(scene).setDepth(depth - 1);
  const panel = scene.add.container(0, 0).setDepth(depth);
  function label(x: number, y: number, text: string, size: number, color = '#fff5db') {
    const item = addGameText(scene, x, y, text, { fontSize: size + 'px', color }).setOrigin(0.5);
    panel.add(item);
    return item;
  }
  function button(x: number, y: number, text: string, width: number, color = 0x294e89) {
    const item = createTextButton(scene, { x, y, label: text, color, width, height: 82, fontSize: '28px' });
    panel.add([item.bg, item.label]);
    return item;
  }
  return { panel, label, button, destroy() { panel.destroy(true); backdrop.destroy(); } };
}

export function buildSimulation(scene: Phaser.Scene, levelId: number) {
  const ui = tournamentPanel(scene);
  ui.label(360, 218, 'Level ' + levelId, 56);
  const spinner = scene.add.container(360, 526);
  for (let i = 0; i < 12; i++) {
    const angle = i * Math.PI / 6;
    spinner.add(scene.add.circle(80 * Math.cos(angle), 80 * Math.sin(angle), 10, 0xffcf57, (i + 1) / 12));
  }
  ui.panel.add(spinner);
  const tween = scene.tweens.add({ targets: spinner, angle: 360, duration: 1100, repeat: -1 });
  const title = ui.label(360, 718, 'Simulating battles', 40);
  const status = ui.label(360, 790, 'Preparing tournament', 25, '#a7ccff');
  const retry = ui.button(360, 930, 'Retry', 390, 0x128269);
  const edit = ui.button(360, 1035, 'Edit loadout', 390);
  function actions(visible: boolean) {
    for (const item of [retry, edit]) {
      item.bg.setVisible(visible);
      item.label.setVisible(visible);
    }
    spinner.setVisible(!visible);
  }
  actions(false);
  return {
    retry, edit, status,
    failed() {
      actions(true);
      title.setText('Tournament failed');
      status.setText('Retry or change your loadout');
    },
    destroy() { tween.stop(); ui.destroy(); },
  };
}
