import type Phaser from 'phaser';
import { arenaBackdrop } from '@App/view/ui/arenaBackdrop';
import { DEPTH } from '@App/view/ui/depth';
import { addGameText } from '@App/view/ui/gameText';
import { createScrollArea } from '@App/view/ui/scrollArea';
import { createTextButton, setButtonEnabled, type TextButton } from '@App/view/ui/textButton';

type Row = { id: string; cost: number; affordable?: boolean };

function column(scene: Phaser.Scene, x: number, equipped: boolean) {
  const width = 300;
  const height = 468;
  const track = scene.add.graphics().setDepth(DEPTH.screen + 1);
  const area = createScrollArea(scene, {
    x, y: 460, width, height, depth: DEPTH.screen + 1,
    onScroll(offset, max) {
      track.clear();
      if (max > 0) {
        const h = Math.max(26, height ** 2 / (height + max));
        track.fillStyle(0x80b9ff).fillRoundedRect(x + width + 5, 460 + offset / max * (height - h), 5, h, 2);
      }
    },
  });
  const buttons = new Map<string, TextButton>();
  const draw = (rows: readonly Row[], locked: boolean) => {
    area.container.removeAll(true);
    buttons.clear();
    if (!rows.length) {
      area.container.add(addGameText(scene, 150, 73, equipped ? 'No skills yet' : 'All equipped', {
        fontSize: '22px', color: '#91add3',
      }).setOrigin(0.5));
    }
    rows.forEach((row, i) => {
      const y = 54 + i * 120;
      const button = createTextButton(scene, {
        x: 150, y, width: 296, height: 104, color: equipped ? 0x16645e : 0x294e89,
        label: row.id.replace(/[_-]/g, ' '), fontSize: '28px',
      });
      button.label.setOrigin(0, 0.5).setPosition(23, y - 18);
      if (button.label.width > 198) button.label.setScale(198 / button.label.width);
      button.bg.setStrokeStyle(3, equipped ? 0x65d4b8 : 0x6593cf);
      const icon = scene.add.graphics();
      icon.fillStyle(0xffaf29).fillCircle(35, y + 21, 12);
      icon.fillStyle(0xffdf70).fillCircle(35, y + 19, 10);
      icon.fillStyle(0xda8520).fillRect(33, y + 13, 4, 12);
      const price = addGameText(scene, 55, y + 20, String(row.cost), {
        color: '#ffe18b', fontSize: '23px',
      }).setOrigin(0, 0.5);
      if (price.width > 164) price.setScale(164 / price.width);
      if (!locked) {
        icon.fillStyle(0x091734, 0.45).fillCircle(255, y, 24);
        icon.fillStyle(0xffffff).fillRoundedRect(243, y - 3, 24, 6, 2);
        if (!equipped) icon.fillRoundedRect(252, y - 12, 6, 24, 2);
      }
      area.container.add([button.bg, button.label, icon, price]);
      area.clipButton(button.bg);
      if (locked) button.bg.disableInteractive();
      else if (row.affordable === false) {
        setButtonEnabled(button, false);
        price.setAlpha(0.55);
        icon.setAlpha(0.35);
      } else buttons.set(row.id, button);
    });
    area.setContentHeight(Math.max(0, rows.length * 120 - 12));
  };
  return { buttons, draw, isTap: area.isTap, destroy() { area.destroy(); track.destroy(); } };
}

export function buildLoadout(scene: Phaser.Scene, levelId: number, units: number, bestOf: number) {
  const backdrop = arenaBackdrop(scene);
  const panel = scene.add.container(0, 0).setDepth(DEPTH.screen);
  const frame = scene.add.graphics();
  panel.add(frame);
  function label(x: number, y: number, text: string, size: number, color = '#fff5db') {
    const item = addGameText(scene, x, y, text, { fontSize: size + 'px', color }).setOrigin(0.5);
    panel.add(item);
    return item;
  }
  const title = label(360, 208, 'Level ' + levelId, 60);
  if (title.width > 620) title.setScale(620 / title.width);
  label(360, 266, units + ' Participants   /   Best of ' + bestOf, 23, '#b9d6ff');
  const close = createTextButton(scene, { x: 647, y: 74, width: 74, height: 74, label: 'X', color: 0x264572 });
  const action = createTextButton(scene, {
    x: 360, y: 1110, width: 400, height: 96, label: 'Start', color: 0x128269, fontSize: '36px',
  });
  panel.add([close.bg, close.label, action.bg, action.label]);
  frame.fillStyle(0x0b162e, 0.8).fillRoundedRect(34, 309, 652, 64, 18);
  const spent = label(192, 341, '', 24, '#c2daff');
  const remaining = label(522, 341, '', 24, '#ffda72');
  for (const x of [192, 528]) {
    frame.fillStyle(0x09142b, 0.85).fillRoundedRect(x - 164, 392, 328, 554, 20);
  }
  label(192, 425, 'Available', 28, '#a7ccff');
  const equippedTitle = label(528, 425, '', 28, '#84f5ce');
  const available = column(scene, 42, false);
  const equipped = column(scene, 378, true);
  const hint = label(360, 1000, '', 23, '#ffdf91');

  function render(data: {
    available: readonly Row[]; equipped: readonly Row[]; spent: number; remaining: number;
    locked: boolean; valid: boolean;
  }) {
    spent.setText('Spent: ' + data.spent);
    remaining.setText('Coins left: ' + data.remaining);
    for (const value of [spent, remaining]) value.setScale(Math.min(1, 295 / value.width));
    equippedTitle.setText('Equipped (' + data.equipped.length + ')');
    available.draw(data.available, data.locked);
    equipped.draw(data.equipped, data.locked);
    hint.setText(data.locked ? 'Loadout locked' : !data.equipped.length ? 'Choose at least one skill'
      : data.valid ? 'Tap an equipped skill to remove it' : 'Invalid skill combination');
    action.label.setText(data.locked ? 'Edit loadout' : 'Start');
    setButtonEnabled(action, data.locked || data.valid);
  }
  return {
    close, action, available, equipped, render,
    destroy() {
      available.destroy();
      equipped.destroy();
      panel.destroy(true);
      backdrop.destroy();
    },
  };
}
