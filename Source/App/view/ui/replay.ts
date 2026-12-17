import type Phaser from 'phaser';
import { arenaUnit } from '@App/view/ui/clash';
import { DEPTH } from '@App/view/ui/depth';
import { createSlider } from '@App/view/ui/zoomSlider';
import { tournamentPanel } from '@App/view/ui/tournamentPanel';
import type { TextButton } from '@App/view/ui/textButton';
import { oneDecimal } from '@Infrastructure/format';

type Fighter = { id: string; participantId: string; hp: number; maxHp: number };

type LogEntry = { text: string; color: string };

function setButtonVisible(button: TextButton, visible: boolean) {
  button.bg.setVisible(visible);
  button.label.setVisible(visible);
}

export function buildReplay(scene: Phaser.Scene, number: number, fighters: Fighter[]) {
  const ui = tournamentPanel(scene, DEPTH.modal + DEPTH.modalStep);
  ui.label(360, 205, 'Round ' + number, 44, '#ffe29a');
  const clock = ui.label(360, 260, '', 24, '#bddcff');
  const status = ui.label(360, 805, '', 32, '#ffdc7f');
  const speeds = [1, 2, 4].map((rate, i) => ({
    rate, button: ui.button(96 + i * 121, 1172, rate + 'x', 108),
  }));
  const skip = ui.button(552, 1172, 'Skip', 245, 0x12665c);
  // Shown only after the simulation ends; the replay never closes by itself.
  const close = ui.button(360, 1172, 'Close replay', 640, 0x12665c);
  setButtonVisible(close, false);

  // Reuse a bounded set of labels even after a large frame jump.
  function labels(count: number, size: number) {
    return Array.from({ length: count }, () => ui.label(0, 0, '', size).setAlpha(0));
  }
  const lines = labels(6, 24);
  const views = new Map(fighters.map((unit, i) => {
    const x = i ? 530 : 190;
    const color = i ? '#ffac98' : '#80f9d4';
    ui.label(x, 325, unit.participantId, 32, color);
    const track = scene.add.rectangle(x, 370, 288, 28, 0x080f28);
    const bar = scene.add.rectangle(x - 140, 370, 280, 20, i ? 0xff7466 : 0x41e0ba).setOrigin(0, 0.5);
    const sprite = arenaUnit(scene, !i).setPosition(x, 620).setScale(i ? -1.25 : 1.25, 1.25);
    ui.panel.add([track, bar, sprite]);
    const hp = ui.label(x, 411, '', 24);
    const deltas = labels(3, 32);
    let maximum = unit.maxHp;
    function health(value: number, animate: boolean, cap = maximum) {
      maximum = cap;
      hp.setText(oneDecimal(value) + ' / ' + oneDecimal(maximum) + ' HP');
      const scaleX = Math.max(0, Math.min(1, value / maximum));
      scene.tweens.killTweensOf(bar);
      if (animate) scene.tweens.add({ targets: bar, scaleX, duration: 130 });
      else bar.scaleX = scaleX;
      sprite.setAlpha(value > 0 ? 1 : 0.45);
    }
    health(unit.hp, false);
    return [unit.id, { x, health, deltas }] as const;
  }));

  function show(lines: Phaser.GameObjects.Text[], x: number, y: number, step: number,
    text: string, color: string, floating: boolean) {
    const label = lines.pop()!;
    lines.unshift(label);
    scene.tweens.killTweensOf(label);
    label.setText(text).setColor(color).setAlpha(1).setScale(1);
    if (label.width > 632) label.setScale(632 / label.width);
    lines.forEach((line, i) => line.setPosition(x, y - step * i));
    scene.tweens.add({ targets: label, alpha: 0, delay: floating ? 350 : 1500, duration: 480,
      ...(floating ? { y: y - 70 } : {}) });
  }

  return {
    skip, speeds, clock, status, close,
    log(text: string, color: string) {
      show(lines, 360, 1060, 36, text, color, false);
    },
    capacity(id: string, hp: number, maxHp: number) {
      views.get(id)!.health(hp, true, maxHp);
    },
    change(id: string, hp: number, text: string, color: string) {
      const view = views.get(id)!;
      view.health(hp, true);
      show(view.deltas, view.x, 562, 42, text, color, true);
    },
    logSize: lines.length,
    review(hp: Record<string, number>, maxHp: Record<string, number>, entries: LogEntry[]) {
      for (const [id, view] of views) view.health(hp[id], false, maxHp[id]);
      lines.forEach((line, i) => {
        const entry = entries[i];
        line.setAlpha(entry ? 1 : 0);
        if (!entry) return;
        line.setPosition(360, 860 + i * 36).setText(entry.text).setColor(entry.color);
        line.setScale(Math.min(1, 632 / line.width));
      });
    },
    finish(onSeek: (progress: number) => void) {
      for (const { button } of speeds) setButtonVisible(button, false);
      setButtonVisible(skip, false);
      scene.tweens.killTweensOf(ui.panel.list);
      for (const view of views.values()) {
        for (const label of view.deltas) label.setAlpha(0);
      }
      setButtonVisible(close, true);
      return createSlider(scene, {
        x: 360, y: 1090, trackWidth: 596, min: 0, max: 1, initial: 1,
        depth: DEPTH.modal + DEPTH.modalStep + 1, onChange: onSeek,
      }).destroy;
    },
    destroy() {
      scene.tweens.killTweensOf(ui.panel.list);
      ui.destroy();
    },
  };
}
