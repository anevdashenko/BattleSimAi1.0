import type Phaser from 'phaser';
import { addGameText } from '@App/view/ui/gameText';
import { tournamentPanel } from '@App/view/ui/tournamentPanel';

export function buildSummary(scene: Phaser.Scene) {
  const ui = tournamentPanel(scene);
  ui.label(360, 221, 'Battle recap', 53);
  const count = ui.label(360, 296, '', 26, '#b9d6ff');
  const skip = ui.button(360, 1114, 'Skip', 282);
  return { count, skip, destroy: ui.destroy };
}

/** A mirrored pair of small arena golems, with separate armour and visor colours. */
export function arenaUnit(scene: Phaser.Scene, player: boolean) {
  const g = scene.add.graphics();
  const base = player ? 0x128787 : 0xb63c54;
  const light = player ? 0x56edcd : 0xff8465;
  const shade = player ? 0x125065 : 0x682f54;
  const ink = 0x080f28;
  function plate(x: number, y: number, w: number, h: number, r: number) {
    g.fillStyle(ink).fillRoundedRect(x - 5, y - 5, w + 10, h + 10, r + 4);
    g.fillStyle(shade).fillRoundedRect(x, y, w, h, r);
    g.fillStyle(base).fillRoundedRect(x, y, w, h - 9, r);
    g.fillStyle(light).fillRoundedRect(x + 5, y + 3, w - 10, 8, 4);
  }
  g.fillStyle(ink, 0.6).fillEllipse(0, 100, 206, 35);
  plate(-68, 61, 58, 41, 12);
  plate(13, 61, 58, 41, 12);
  plate(-64, -5, 125, 80, 20);
  g.fillStyle(0xffcb50).fillTriangle(-20, 33, 25, 33, 3, 57);
  g.fillStyle(0xffdf72).fillTriangle(-63, -49, -93, -122, -22, -86);
  g.fillStyle(0xe18b33).fillTriangle(-63, -49, -93, -122, -53, -72);
  plate(-72, -96, 153, 113, 35);
  g.fillStyle(ink).fillRoundedRect(-43, -58, 120, 53, 18);
  g.fillStyle(0xffed9b).fillTriangle(-30, -46, 10, -33, 9, -19);
  g.fillTriangle(65, -46, 37, -33, 38, -19);
  g.fillStyle(0xffcb50).fillTriangle(6, -91, 40, -91, 23, -61);
  plate(-94, 1, 49, 56, 13);
  plate(51, -5, 54, 60, 14);
  g.setScale(player ? 1 : -1, 1);
  return g;
}

export function buildClash(scene: Phaser.Scene, opponent: string, outcome: string, score: string, color: string) {
  const panel = scene.add.container(0, 0);
  const left = arenaUnit(scene, true).setPosition(138, 560);
  const right = arenaUnit(scene, false).setPosition(582, 560);
  const names = [addGameText(scene, 158, 386, 'Player', { color: '#80f9d4' }),
    addGameText(scene, 562, 386, opponent, { color: '#ffac98' })];
  const burst = scene.add.graphics().setPosition(360, 584).setAlpha(0);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const length = i % 2 ? 103 : 165;
    burst.fillStyle(i % 2 ? 0xffb028 : 0xffef99).fillTriangle(
      26 * Math.cos(a - 0.5), 26 * Math.sin(a - 0.5),
      length * Math.cos(a), length * Math.sin(a),
      26 * Math.cos(a + 0.5), 26 * Math.sin(a + 0.5));
  }
  burst.fillStyle(0xffffff).fillCircle(0, 0, 43);
  const result = scene.add.container(360, 817).setAlpha(0);
  result.add([
    addGameText(scene, 0, -49, outcome, { color, fontSize: '56px' }).setOrigin(0.5),
    addGameText(scene, 0, 53, score, { fontSize: '83px' }).setOrigin(0.5),
  ]);
  panel.add([...names.map(label => label.setOrigin(0.5)), left, right, burst, result]);
  function animate(done: () => void) {
    const tweens = [
      ...[left, right].map((unit, i) => scene.tweens.add({
        targets: unit, x: i ? 462 : 258, duration: 170, ease: 'Quad.easeIn', yoyo: true,
      })),
      scene.tweens.add({
        targets: burst, delay: 165, alpha: { from: 1, to: 0 }, scale: { from: 0.45, to: 1.4 }, duration: 185,
      }),
      scene.tweens.add({
        targets: result, delay: 175, alpha: 1, scale: { from: 0.75, to: 1 },
        duration: 125, ease: 'Back.easeOut', completeDelay: 500, onComplete: done,
      }),
    ];
    return () => tweens.forEach(tween => tween.stop());
  }
  return { animate, destroy: () => panel.destroy(true) };
}
