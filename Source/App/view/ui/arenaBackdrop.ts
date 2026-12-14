import type Phaser from 'phaser';
import { DEPTH } from '@App/view/ui/depth';

/** Layered mountain skyline and a gold cup drawn in the game palette. */
export function arenaBackdrop(scene: Phaser.Scene) {
  const g = scene.add.graphics().setDepth(DEPTH.screen - 1);
  g.fillStyle(0x101933).fillRect(0, 0, 720, 1280);
  for (let i = 0; i < 80; i++) {
    g.fillStyle(0x3569b3, 0.012).fillCircle(360, 120, 470 - 5 * i);
  }
  for (let i = 0; i < 60; i++) {
    g.fillStyle(0xbdeaff, 0.2 + i % 4 * 0.1).fillCircle((i * 197) % 720, (i * 53) % 300, i % 3 + 0.5);
  }
  for (const [x, y, size] of [[58, 95, 10], [530, 56, 8], [645, 146, 12], [190, 132, 7]]) {
    g.fillStyle(0xd2faff).fillTriangle(x - size, y, x + size, y, x, y - 3);
    g.fillTriangle(x - size, y, x + size, y, x, y + 3);
    g.fillTriangle(x - 3, y, x + 3, y, x, y - size * 1.5);
    g.fillTriangle(x - 3, y, x + 3, y, x, y + size * 1.5);
  }
  for (const [x, y] of [[0, 1050], [120, 1110], [250, 1160], [480, 1130], [660, 1040]]) {
    g.fillStyle(0x203965).fillTriangle(x - 240, 1280, x, y, x + 240, 1280);
    g.fillStyle(0x162b50).fillTriangle(x - 40, 1280, x, y, x + 240, 1280);
  }
  for (let i = 0; i < 34; i++) {
    const x = i * 22;
    const y = 1230 - (i * 37 % 62) - Math.abs(x - 360) * 0.18;
    g.fillStyle(0x0a1229).fillTriangle(x - 36, 1280, x, y, x + 36, 1280);
  }
  for (const sign of [-1, 1]) {
    const x = 360 + sign * 49;
    g.lineStyle(12, 0xffb634).strokeRoundedRect(x - 22, 61, 44, 44, 17);
    for (let i = 0; i < 3; i++) {
      const start = 360 + sign * (91 + i * 18);
      g.fillStyle(0xffc749).fillTriangle(start, 87, start + sign * 10, 87, start + sign * 16, 63 + i * 4);
    }
  }
  g.fillStyle(0xe98b26).fillRect(347, 109, 26, 34).fillRoundedRect(320, 138, 80, 14, 5);
  g.fillStyle(0xffce44).fillRoundedRect(310, 31, 100, 96, 43).fillRect(310, 48, 100, 32);
  g.fillStyle(0xffef91).fillRoundedRect(303, 36, 114, 15, 7).fillRoundedRect(326, 132, 68, 10, 5);
  g.fillStyle(0xe68c24).fillTriangle(360, 59, 377, 81, 360, 105).fillTriangle(360, 59, 343, 81, 360, 105);
  return g;
}
