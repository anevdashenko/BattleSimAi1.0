import type Phaser from 'phaser';
import { tournamentPanel } from '@App/view/ui/tournamentPanel';
import { addGameText } from '@App/view/ui/gameText';
import { createTextButton, setButtonEnabled } from '@App/view/ui/textButton';
import { DEPTH } from '@App/view/ui/depth';

type NodeView = { id: string; x: number; y: number; learned: boolean; reason: string; badge?: string };

export function buildLoadout(scene: Phaser.Scene, title: string, subtitle: string,
  edges: readonly (readonly string[])[], editing = false) {
  const ui = tournamentPanel(scene);
  ui.label(360, 193, title, 44, '#ffe29a');
  ui.label(360, 242, subtitle, 21, '#bad6ff');
  const balance = ui.label(360, 288, '', 26, '#ffdc87');
  const close = ui.button(645, 83, 'X', 76);
  const action = ui.button(360, 1150, editing ? 'Generate bots' : 'Start', 430, 0x128269);
  const hint = ui.label(360, 1030, '', 21, '#bddcff').setAlign('center');
  const board = scene.add.graphics().fillStyle(0x081832, 0.9).fillRoundedRect(28, 326, 664, 654, 32);
  ui.panel.add(board);
  const clip = scene.make.graphics({ x: 0, y: 0 }).fillStyle(0xffffff).fillRoundedRect(28, 326, 664, 654, 32);
  clip.setVisible(false);
  const mask = clip.createGeometryMask();
  const map = scene.add.container(360, 653).setDepth(1).setMask(mask);
  const zone = scene.add.zone(360, 653, 664, 654).setInteractive().setDepth(2);
  let rows: readonly NodeView[] = [];
  let active = true;
  let drag: { pointer: Phaser.Input.Pointer; x: number; y: number; moved: boolean } | undefined;
  const start = (pointer: Phaser.Input.Pointer) => {
    if (active) drag = { pointer, x: map.x, y: map.y, moved: false };
  };
  const move = (pointer: Phaser.Input.Pointer) => {
    if (!active || drag?.pointer !== pointer || !pointer.isDown || pointer.getDistance() < 9) return;
    drag.moved = true;
    const dx = Math.max(90, ...rows.map(n => Math.abs(n.x)));
    const dy = Math.max(90, ...rows.map(n => Math.abs(n.y)));
    map.x = Math.min(360 + dx, Math.max(360 - dx, drag.x + pointer.x - pointer.downX));
    map.y = Math.min(653 + dy, Math.max(653 - dy, drag.y + pointer.y - pointer.downY));
  };
  zone.on('pointerdown', start);
  scene.input.on('pointermove', move);
  function onNode(callback: (id: string) => void) {
    const end = (p: Phaser.Input.Pointer) => {
      if (!active || drag?.pointer !== p || drag.moved || p.getDistance() >= 9) return;
      drag = undefined;
      const hit = rows.find(n => Math.hypot(n.x + map.x - p.x, n.y + map.y - p.y) <= 76);
      if (hit) callback(hit.id);
    };
    zone.on('pointerup', end);
    return () => { zone.off('pointerup', end); };
  }
  function render(nodes: readonly NodeView[], caption: string, instructions: string) {
    rows = nodes;
    balance.setText(caption).setScale(1);
    if (balance.width > 640) balance.setScale(640 / balance.width);
    hint.setText(instructions);
    map.removeAll(true);
    const g = scene.add.graphics();
    map.add(g);
    for (const radius of [108, 222, 332]) g.lineStyle(2, 0x335278, 0.4).strokeCircle(0, 0, radius);
    for (const [from, to] of edges) {
      const a = nodes.find(n => n.id === from)!, b = nodes.find(n => n.id === to)!;
      const lit = a.learned && b.learned;
      g.lineStyle(12, 0x091328).lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(5, lit ? 0x5ce8bf : 0x5478a3).lineBetween(a.x, a.y, b.x, b.y);
    }
    for (const { id, x, y, learned, reason, badge } of nodes) {
      const color = learned ? 0x5ce8bf : reason ? 0x597293 : 0xffcb60;
      g.fillStyle(0x040f22).fillCircle(x, y + 6, 74);
      g.fillStyle(learned ? 0x115852 : reason ? 0x172b44 : 0x244878).fillCircle(x, y, 70);
      g.lineStyle(4, color).strokeCircle(x, y, 70);
      g.lineStyle(1, color, 0.5).strokeCircle(x, y, 63);
      const name = addGameText(scene, x, y + 12, id.replaceAll('_', '\n'), {
        fontSize: '21px', color: reason && !learned ? '#a7b9d1' : '#fff5db',
      }).setOrigin(0.5).setAlign('center');
      name.setScale(Math.min(1, 115 / name.width));
      const mark = addGameText(scene, x, y - 28, badge ?? (learned ? 'ON' : reason ? '-' : '+'), {
        fontSize: '20px', color: '#' + color.toString(16),
      }).setOrigin(0.5);
      map.add([name, mark]);
    }
  }
  function card(id: string, description: string, reason: string, choice?: string) {
    active = false;
    const layer = scene.add.container(0, 0).setDepth(DEPTH.modal);
    const shade = scene.add.rectangle(360, 640, 720, 1280, 0x020919, 0.76).setInteractive();
    const box = scene.add.graphics().fillStyle(0x152e50).fillRoundedRect(56, 430, 608, 420, 26);
    box.lineStyle(3, 0x679ed0).strokeRoundedRect(56, 430, 608, 420, 26);
    const line = (y: number, text: string, size: number, color: string) =>
      addGameText(scene, 360, y, text, { fontSize: size + 'px', color }).setOrigin(0.5)
        .setWordWrapWidth(546, true).setAlign('center');
    const cancel = createTextButton(scene, { x: choice ? 222 : 360, y: 776, width: 240, label: 'Close' });
    const confirm = createTextButton(scene, { x: 498, y: 776, width: 252, label: choice ?? '', color: 0x128269 });
    layer.add([shade, box, line(496, id.replaceAll('_', ' '), 34, '#ffdc87'),
      line(580, description, 23, '#ffffff'), line(676, reason, 21, '#bddcff'), cancel.bg, cancel.label,
      confirm.bg, confirm.label]);
    confirm.bg.setVisible(!!choice);
    confirm.label.setVisible(!!choice);
    setButtonEnabled(confirm, !!choice);
    return { cancel, confirm, destroy() { layer.destroy(true); active = true; } };
  }
  return { close, action, render, card, onNode, destroy() {
    scene.input.off('pointermove', move);
    map.clearMask();
    map.destroy(true);
    mask.destroy();
    clip.destroy();
    zone.destroy();
    ui.destroy();
  } };
}
