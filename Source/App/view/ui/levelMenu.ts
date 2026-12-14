import type Phaser from 'phaser';
import { arenaBackdrop } from '@App/view/ui/arenaBackdrop';
import { DEPTH } from '@App/view/ui/depth';
import { createScrollArea } from '@App/view/ui/scrollArea';
import { addGameText } from '@App/view/ui/gameText';
import { createTextButton, type TextButton } from '@App/view/ui/textButton';

export const grid = { x: 52, y: 354, width: 616, height: 616, side: 192, gap: 20 };

export function buildLevelMenu(scene: Phaser.Scene, warning: string) {
  const backdrop = arenaBackdrop(scene);
  const panel = scene.add.container(0, 0).setDepth(DEPTH.screen);
  const label = (y: number, text: string, size: number, color: string) => {
    const obj = addGameText(scene, 360, y, text, { fontSize: size + 'px', color }).setOrigin(0.5);
    panel.add(obj);
    return obj;
  };
  label(214, 'SELECT LEVEL', 68, '#fff5db').setStroke('#101633', 10);
  const progress = label(291, '', 25, '#a5cdff');
  const message = label(1034, '', 25, '#ffdc87');
  label(1224, warning, 21, '#ffdb91');
  const retry = createTextButton(scene, { x: 360, y: 1114, label: 'Retry', width: 218, height: 68 });
  panel.add([retry.bg, retry.label]);
  function status(text: string, canRetry = false) {
    message.setText(text);
    retry.bg.setVisible(canRetry);
    retry.label.setVisible(canRetry);
  }
  status('Loading levels...');
  const track = scene.add.graphics();
  panel.add(track);
  const area = createScrollArea(scene, {
    ...grid, depth: DEPTH.screen + 1,
    onScroll(offset, max) {
      track.clear();
      if (!max) return;
      const h = Math.max(28, grid.height ** 2 / (grid.height + max));
      track.fillStyle(0x080f22).fillRoundedRect(688, grid.y, 8, grid.height, 4);
      track.fillStyle(0x80b9ff).fillRoundedRect(688, grid.y + offset / max * (grid.height - h), 8, h, 4);
    },
  });
  const buttons = new Map<number, TextButton>();
  function tile(id: number, x: number, y: number, completed: boolean) {
    const ink = completed ? 0x167568 : 0x294e89;
    const edge = completed ? 0x74f4c9 : 0x699ce6;
    const button = createTextButton(scene, {
      x, y, label: String(id).padStart(2, '0'), width: grid.side, height: grid.side,
      fontSize: '76px', color: ink,
    });
    button.bg.setStrokeStyle();
    button.label.setY(y - 17).setStroke('#11284a', 7);
    if (button.label.width > 164) button.label.setScale(164 / button.label.width);
    const frame = scene.add.graphics();
    frame.lineStyle(4, edge).strokeRect(x - 94, y - 94, 188, 188);
    frame.fillStyle(0x091734, 0.5).fillRect(x - 92, y + 42, 184, 50);
    frame.fillStyle(0xffffff, 0.1).fillTriangle(x - 92, y - 92, x + 51, y - 92, x - 92, y + 6);
    for (const sign of [-1, 1]) {
      frame.fillStyle(edge).fillCircle(x + sign * 78, y - 78, 4);
    }
    const state = addGameText(scene, x, y + 67, completed ? 'Completed' : 'Not completed', {
      fontSize: '18px', color: completed ? '#96ffcd' : '#c8ddff',
    }).setOrigin(0.5);
    area.container.add([button.bg, frame, button.label, state]);
    area.clipButton(button.bg);
    buttons.set(id, button);
  }
  return {
    buttons, retry, tile, status, progress, area,
    isTap: area.isTap,
    destroy() {
      area.destroy();
      panel.destroy(true);
      backdrop.destroy();
    },
  };
}
