import Phaser from 'phaser';

/** Base UI font for all game text. Project loads `RoundsBlack.ttf`; `BootScene` registers `RoundsBlack`. */
export const FONT_FAMILY = 'RoundsBlack';

export const TEXT_SHADOW: Phaser.Types.GameObjects.Text.TextShadow = {
  offsetX: 2,
  offsetY: 2,
  color: '#000000',
  blur: 0,
  stroke: false,
  fill: true,
};

export type GameTextTheme = {
  defaultColor: string;
  fontFamily?: string;
};

export type GameTextStyle = Phaser.Types.GameObjects.Text.TextStyle & {
  fontSize?: string;
  color?: string;
};

export function gameTextStyle(
  theme: GameTextTheme,
  overrides: GameTextStyle = {},
): Phaser.Types.GameObjects.Text.TextStyle {
  const { shadow, ...rest } = overrides;
  return {
    fontFamily: theme.fontFamily ?? FONT_FAMILY,
    fontSize: '28px',
    color: theme.defaultColor,
    ...rest,
    shadow: shadow ?? TEXT_SHADOW,
  };
}

export function addGameText(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  theme: GameTextTheme,
  style: GameTextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, text, gameTextStyle(theme, style));
}
