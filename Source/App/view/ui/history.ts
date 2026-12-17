import type Phaser from 'phaser';
import { tournamentPanel } from '@App/view/ui/tournamentPanel';
import { createScrollArea } from '@App/view/ui/scrollArea';
import { createTextButton } from '@App/view/ui/textButton';
import { DEPTH } from '@App/view/ui/depth';

export type HistoryItem = { id: string; title: string; detail: string; player: boolean; round?: number };

export function buildHistory(scene: Phaser.Scene) {
  const ui = tournamentPanel(scene, DEPTH.modal);
  ui.label(360, 212, 'Match history', 51, '#ffe29a');
  ui.label(360, 269, 'Select one of your matches, then a round to replay', 23, '#bddcff');
  const close = ui.button(360, 1170, 'Back to results', 420);
  const area = createScrollArea(scene, {
    x: 38, y: 310, width: 644, height: 788, depth: DEPTH.modal + 1,
  });

  function render(items: HistoryItem[], selected?: string) {
    area.container.removeAll(true);
    let y = 0;
    let top = 0;
    let bottom = 0;
    const entries = items.map(item => {
      const expanded = item.id === selected;
      const child = item.round !== undefined;
      const height = child ? 90 : 116;
      if (expanded && !child) top = y;
      const button = createTextButton(scene, {
        x: child ? 341 : 322, y: y + height / 2, width: child ? 602 : 640, height: height - 8,
        label: item.title + '\n' + item.detail, fontSize: child ? '21px' : '25px',
        color: child ? 0x11223f : expanded ? 0x765122 : item.player ? 0x12665c : 0x243f69,
      });
      button.label.setAlign('center').setLineSpacing(6);
      if (button.label.width > 575) button.label.setScale(575 / button.label.width);
      area.container.add([button.bg, button.label]);
      area.clipButton(button.bg);
      y += height;
      if (expanded) bottom = y;
      return { item, button };
    });
    area.setContentHeight(y);
    if (selected) area.setScrollY(Math.min(top, Math.max(area.scrollY, bottom - area.viewHeight)));
    return entries;
  }
  return {
    close, render, isTap: area.isTap,
    setEnabled(enabled: boolean) {
      area.setEnabled(enabled);
      close.bg.input!.enabled = enabled;
    },
    destroy() { area.destroy(); ui.destroy(); },
  };
}
