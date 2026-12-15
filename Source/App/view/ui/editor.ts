import type Phaser from 'phaser';
import { addGameText } from '@App/view/ui/gameText';
import { createScrollArea } from '@App/view/ui/scrollArea';
import { createTextButton, setButtonEnabled } from '@App/view/ui/textButton';
import { tournamentPanel } from '@App/view/ui/tournamentPanel';

export function editorPanel(scene: Phaser.Scene, title: string) {
  const ui = tournamentPanel(scene);
  ui.label(360, 202, title, 46, '#ffdc87');
  const subtitle = ui.label(360, 258, '', 23, '#bddcff');
  const area = createScrollArea(scene, { x: 30, y: 300, width: 660, height: 696, depth: 1 });
  function text(x: number, y: number, value: string, size = 22, color = '#d6e8ff') {
    const label = addGameText(scene, x, y, value, { fontSize: size + 'px', color }).setOrigin(0.5);
    area.container.add(label);
    return label;
  }
  function card(y: number, height: number, accent = false) {
    const g = scene.add.graphics();
    g.fillStyle(accent ? 0x15525b : 0x0b1933, 0.96).fillRoundedRect(2, y, 656, height, 16);
    area.container.add(g);
  }
  function button(x: number, y: number, width: number, label: string) {
    const item = createTextButton(scene, { x, y, width, height: 59, label, fontSize: '24px', color: 0x254872 });
    area.container.add([item.bg, item.label]);
    area.clipButton(item.bg);
    return item;
  }
  return { ...ui, area, text, card, buttonInList: button, subtitle, destroy() { area.destroy(); ui.destroy(); } };
}

export function buildEditor(scene: Phaser.Scene, names: string[], skills: string[]) {
  const ui = editorPanel(scene, 'Level editor');
  const field = (x: number, y: number, width: number) => ({
    button: ui.buttonInList(x, y, width, ''), error: ui.text(x, y + 45, '', 16, '#ff978b'), y,
  });
  const top = Math.ceil(names.length / 3) * 125;
  ui.card(0, top);
  const fields = names.map((name, i) => {
    const x = 113 + 217 * (i % 3);
    const y = 65 + Math.floor(i / 3) * 125;
    ui.text(x, y - 45, name, 20);
    return field(x, y, 196);
  });
  ui.text(330, top + 32, 'Skill pool', 24, '#ffe29a');
  const rows = skills.map((skill, i) => ({
    toggle: ui.buttonInList(330, top + 92 + i * 87, 600, skill),
  }));
  ui.area.setContentHeight(top + 62 + skills.length * 87);
  const note = ui.label(360, 1040, '', 21, '#ffdb95').setWordWrapWidth(646).setAlign('center');
  const estimate = ui.label(360, 1114, '', 24, '#b7dcff');
  const generate = ui.button(192, 1200, 'Generate tree', 318, 0x128269);
  const review = ui.button(528, 1200, 'View tree', 318);
  return { ...ui, fields, rows, note, estimate, generate, review };
}

export function buildPreview(scene: Phaser.Scene, rows: { title: string; details: string }[]) {
  const ui = editorPanel(scene, 'Level preview');
  let y = 0;
  rows.forEach(({ title, details }, i) => {
    const heading = ui.text(330, y + 18, title, 26, i ? '#cce4ff' : '#ffe29a')
      .setOrigin(0.5, 0).setWordWrapWidth(605, true).setAlign('center');
    const info = ui.text(330, y + 32 + heading.height, details, 21)
      .setOrigin(0.5, 0).setWordWrapWidth(605, true).setAlign('center');
    const height = heading.height + info.height + 54;
    ui.card(y, height, i === 0);
    ui.area.container.bringToTop(heading);
    ui.area.container.bringToTop(info);
    y += height + 14;
  });
  ui.area.setContentHeight(y);
  const status = ui.label(360, 1026, '', 19, '#ffdc87').setWordWrapWidth(650, true).setAlign('center');
  const edit = ui.button(194, 1100, 'Edit', 312);
  const play = ui.button(526, 1100, 'Playtest', 312, 0x128269);
  const save = ui.button(194, 1202, 'Save to project', 312);
  const both = ui.button(526, 1202, 'Save and playtest', 312);
  save.label.setFontSize(22);
  both.label.setFontSize(22);
  function actions(busy: boolean, confirm: boolean) {
    edit.label.setText(confirm ? 'Cancel' : 'Edit');
    play.label.setText(confirm ? 'Overwrite' : 'Playtest');
    for (const button of [edit, play]) setButtonEnabled(button, !busy);
    for (const button of [save, both]) setButtonEnabled(button, !busy && !confirm);
  }
  return { ...ui, edit, play, save, both, actions, status };
}
