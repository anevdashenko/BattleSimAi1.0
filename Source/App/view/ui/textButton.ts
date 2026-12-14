import { COLORS } from '@App/config/gameConfig';
import { GAME_TEXT_THEME } from '@App/view/ui/gameText';
import {
  createTextButton as createTextButtonInfra,
  setTextButtonEnabled,
  type TextButton,
  type TextButtonOptions as InfraOptions,
  type TextButtonTheme,
} from '@Infrastructure/phaser/ui/textButton';
import type Phaser from 'phaser';

export { onButtonClick } from '@Infrastructure/phaser/ui/textButton';
export type { TextButton };

type TextButtonOptions = Omit<InfraOptions, 'theme'> & {
  theme?: InfraOptions['theme'];
};

const DEFAULT_THEME: TextButtonTheme = {
  button: COLORS.button,
  buttonHover: COLORS.buttonHover,
  buttonDisabled: COLORS.buttonDisabled,
  buttonText: COLORS.buttonText,
  text: GAME_TEXT_THEME,
};

/** Shared button themes. */
export const BUTTON_THEMES = {
  default: DEFAULT_THEME,
} as const;

export function createTextButton(scene: Phaser.Scene, options: TextButtonOptions): TextButton {
  return createTextButtonInfra(scene, {
    ...options,
    theme: options.theme ?? DEFAULT_THEME,
  });
}

export function setButtonEnabled(button: TextButton, enabled: boolean): void {
  setTextButtonEnabled(button, enabled, DEFAULT_THEME);
}

/** Radio-style selection: a selected button keeps a highlighted base colour. */
export function setButtonSelected(button: TextButton, selected: boolean): void {
  const color = selected ? COLORS.buttonSelected : COLORS.button;
  button.bg.setData('baseColor', color);
  button.bg.setFillStyle(color);
  button.bg.setStrokeStyle(selected ? 3 : 2, 0xffffff, selected ? 0.9 : 0.25);
}
