import type Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '@App/config/gameConfig';
import { DEPTH } from '@App/view/ui/depth';
import { addGameText } from '@App/view/ui/gameText';
import { createScrollArea } from '@App/view/ui/scrollArea';
import { createTextButton, setButtonEnabled } from '@App/view/ui/textButton';
import { fieldHelp } from '@App/view/ui/editorHelp';
import { tournamentPanel } from '@App/view/ui/tournamentPanel';

/** Skill pool grid: five tiles per row inside the scroll area. */
const COLS = 5;
const TILE_W = 122;
const TILE_H = 86;
const GAP_X = 6;
const GAP_Y = 12;
const GRID_LEFT = (660 - (COLS * TILE_W + (COLS - 1) * GAP_X)) / 2;
const GRID_TOP = 66;
const TIP_W = 340;

export function editorPanel(scene: Phaser.Scene, title: string, onScroll?: () => void) {
  const ui = tournamentPanel(scene);
  ui.label(360, 202, title, 46, '#ffdc87');
  const subtitle = ui.label(360, 258, '', 23, '#bddcff');
  const area = createScrollArea(scene, { x: 30, y: 300, width: 660, height: 696, depth: 1, onScroll });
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
  /** Skill pool cube: id on one line (scaled to fit) plus an ON/OFF status line. */
  function tile(x: number, y: number, label: string) {
    const item = createTextButton(scene, {
      x, y, width: TILE_W, height: TILE_H, fontSize: '17px', color: 0x263855,
      label: label.replaceAll('_', ' '),
    });
    item.label.setY(y - 9);
    if (item.label.width > TILE_W - 12) item.label.setScale((TILE_W - 12) / item.label.width);
    area.container.add([item.bg, item.label]);
    area.clipButton(item.bg);
    return item;
  }
  return { ...ui, area, text, card, buttonInList: button, tile, subtitle, destroy() { area.destroy(); ui.destroy(); } };
}

/** Hover popup over the skill grid and the editor fields; lives outside the scroll mask so it is never clipped. */
function skillTip(scene: Phaser.Scene) {
  const layer = scene.add.container(0, 0).setDepth(DEPTH.modal - 1).setVisible(false);
  const box = scene.add.graphics();
  const title = addGameText(scene, 0, 0, '', { fontSize: '22px', color: '#ffdc87' }).setOrigin(0, 0);
  const body = addGameText(scene, 0, 0, '', { fontSize: '18px', color: '#d6e8ff' })
    .setOrigin(0, 0).setWordWrapWidth(TIP_W - 24, true);
  layer.add([box, title, body]);
  return {
    show(heading: string, text: string, anchorX: number, anchorY: number, anchorHeight = TILE_H) {
      title.setText(heading.replaceAll('_', ' '));
      body.setText(text || 'No description.');
      const height = 14 + title.height + 6 + body.height + 14;
      box.clear().fillStyle(0x0b1933, 0.98).fillRoundedRect(0, 0, TIP_W, height, 14)
        .lineStyle(2, 0x679ed0, 0.9).strokeRoundedRect(0, 0, TIP_W, height, 14);
      title.setPosition(12, 12);
      body.setPosition(12, 12 + title.height + 6);
      const left = Math.max(8, Math.min(GAME_WIDTH - TIP_W - 8, anchorX - TIP_W / 2));
      let top = anchorY + anchorHeight / 2 + 8;
      if (top + height > GAME_HEIGHT - 8) top = anchorY - anchorHeight / 2 - 8 - height;
      layer.setPosition(left, Math.max(8, Math.min(top, GAME_HEIGHT - 8 - height))).setVisible(true);
    },
    hide() { layer.setVisible(false); },
    destroy() { layer.destroy(true); },
  };
}

export function buildEditor(scene: Phaser.Scene, entries: readonly (readonly [string, string])[],
  skills: string[], describe: (id: string) => string) {
  const tip = skillTip(scene);
  const ui = editorPanel(scene, 'Level editor', tip.hide);
  const field = (x: number, y: number, width: number) => ({
    button: ui.buttonInList(x, y, width, ''), error: ui.text(x, y + 45, '', 16, '#ff978b'), y,
  });
  const top = Math.ceil(entries.length / 3) * 125;
  ui.card(0, top);
  const fields = entries.map(([key, label], i) => {
    const x = 113 + 217 * (i % 3);
    const y = 65 + Math.floor(i / 3) * 125;
    ui.text(x, y - 45, label, 20);
    const item = field(x, y, 196);
    const help = fieldHelp(key);
    if (help) {
      // Hovering the input explains the setting; the counter keeps the tip up while the pointer
      // crosses any gap between neighbouring hit areas.
      let hovered = 0;
      const enter = () => {
        hovered++;
        tip.show(label, help, ui.area.container.x + x, ui.area.container.y + y, 59);
      };
      const leave = () => { hovered = Math.max(0, hovered - 1); if (!hovered) tip.hide(); };
      item.button.bg.on('pointerover', enter);
      item.button.bg.on('pointerout', leave);
    }
    return item;
  });
  ui.text(330, top + 32, 'Skill pool', 24, '#ffe29a');
  const rows = skills.map((skill, i) => {
    const x = GRID_LEFT + (i % COLS) * (TILE_W + GAP_X) + TILE_W / 2;
    const y = top + GRID_TOP + Math.floor(i / COLS) * (TILE_H + GAP_Y) + TILE_H / 2;
    const toggle = ui.tile(x, y, skill);
    const status = ui.text(x, y + 26, '', 15, '#9fb3c8');
    toggle.bg.on('pointerover', () => tip.show(skill, describe(skill),
      ui.area.container.x + x, ui.area.container.y + y));
    toggle.bg.on('pointerout', tip.hide);
    return { toggle, status };
  });
  const lines = Math.ceil(skills.length / COLS);
  ui.area.setContentHeight(top + GRID_TOP + lines * (TILE_H + GAP_Y) + 18);
  const note = ui.label(360, 1040, '', 21, '#ffdb95').setWordWrapWidth(646).setAlign('center');
  const estimate = ui.label(360, 1114, '', 24, '#b7dcff');
  const recommend = ui.button(133, 1200, 'Auto params', 206);
  const generate = ui.button(360, 1200, 'Generate tree', 206, 0x128269);
  const review = ui.button(587, 1200, 'View tree', 206);
  for (const item of [recommend, generate, review]) item.label.setFontSize(24);
  recommend.bg.on('pointerover', () => tip.show('Auto params',
    'Fits Points, Radius, Steps, Max links and Extra links to the number of enabled skills, '
    + 'so Generate tree has a layout that actually fits the pool.', 133, 1200, 82));
  recommend.bg.on('pointerout', tip.hide);
  return {
    ...ui, fields, rows, note, estimate, recommend, generate, review,
    destroy() { tip.destroy(); ui.destroy(); },
  };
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
