import { COLORS } from '@App/config/gameConfig';
import {
  addGameText as addGameTextInfra,
  gameTextStyle as gameTextStyleInfra,
  FONT_FAMILY,
  TEXT_SHADOW,
  type GameTextStyle,
  type GameTextTheme,
} from '@Infrastructure/phaser/ui/gameText';
import type Phaser from 'phaser';

export { FONT_FAMILY, TEXT_SHADOW };
export type { GameTextStyle };

export const GAME_TEXT_THEME: GameTextTheme = {
  defaultColor: COLORS.title,
  // Default font for all labels; `BootScene` loads `RoundsBlack.ttf`.
  fontFamily: FONT_FAMILY,
};

export function gameTextStyle(
  overrides: GameTextStyle = {},
): Phaser.Types.GameObjects.Text.TextStyle {
  return gameTextStyleInfra(GAME_TEXT_THEME, overrides);
}

export function addGameText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  style: GameTextStyle = {},
): Phaser.GameObjects.Text {
  return addGameTextInfra(scene, x, y, text, GAME_TEXT_THEME, style);
}
