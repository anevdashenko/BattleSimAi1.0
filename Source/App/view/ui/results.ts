import type Phaser from 'phaser';
import { tournamentPanel } from '@App/view/ui/tournamentPanel';
import { createScrollArea } from '@App/view/ui/scrollArea';
import { addGameText } from '@App/view/ui/gameText';
import { DEPTH } from '@App/view/ui/depth';

type Row = { id: string; rank: number; points: number; player: boolean; reason: string };

export function buildResults(scene: Phaser.Scene, title: string, subtitle: string, rows: Row[], warning: string) {
  const ui = tournamentPanel(scene);
  ui.label(360, 216, title, 51, '#ffe29a');
  ui.label(360, 281, subtitle, 26, '#c1dfff');
  const board = scene.add.graphics();
  ui.panel.add(board);
  board.fillStyle(0x09142b, 0.94).fillRoundedRect(35, 332, 650, 641, 24);
  for (const [x, text] of [[99, 'Rank'], [240, 'Unit'], [443, 'Tie-break'], [607, 'Pts']] as const) {
    ui.label(x, 372, text, 21, '#a7ccff');
  }
  const area = createScrollArea(scene, {
    x: 48, y: 409, width: 624, height: 548, depth: DEPTH.screen + 1,
  });
  const stride = 68;
  rows.forEach((row, i) => {
    const y = stride * i + 32;
    const bg = scene.add.graphics();
    bg.fillStyle(row.player ? 0x12665c : i % 2 ? 0x162947 : 0x1e375c).fillRoundedRect(0, y - 31, 624, 62, 10);
    if (row.player) bg.lineStyle(2, 0x79f0cd).strokeRoundedRect(1, y - 30, 622, 60, 10);
    area.container.add(bg);
    const color = row.player ? '#adffe2' : '#f0f4ff';
    function cell(x: number, value: string, size: number, tint: string) {
      area.container.add(addGameText(scene, x, y, value, { fontSize: size + 'px', color: tint }).setOrigin(0.5));
    }
    cell(51, String(row.rank), 27, row.rank === 1 ? '#ffda72' : color);
    cell(192, row.id, 26, color);
    cell(395, row.reason, 20, color);
    cell(559, String(row.points), 27, color);
  });
  area.setContentHeight(rows.length * stride);
  const playerIndex = rows.findIndex(row => row.player);
  area.setScrollY((playerIndex + 1) * stride - area.viewHeight);
  if (rows.length * stride > area.viewHeight) ui.label(360, 1000, 'Scroll for all ranks', 20, '#a7ccff');
  const retry = ui.button(199, 1084, 'Retry level', 296, 0x128269);
  const menu = ui.button(521, 1084, 'Main menu', 296);
  const history = ui.button(360, 1184, 'Watch Battles', 618, 0x855228);
  ui.label(360, 1250, warning, 21, '#ffdc87');
  return {
    retry, menu, history,
    setEnabled(enabled: boolean) {
      area.setEnabled(enabled);
      for (const button of [retry, menu, history]) button.bg.input!.enabled = enabled;
    },
    destroy() { area.destroy(); ui.destroy(); },
  };
}
