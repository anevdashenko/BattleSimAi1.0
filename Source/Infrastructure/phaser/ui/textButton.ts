import Phaser from 'phaser';
import { addGameText, type GameTextTheme } from '@Infrastructure/phaser/ui/gameText';

export type TextButtonTheme = {
  button: number;
  buttonHover: number;
  buttonDisabled: number;
  buttonText: string;
  text: GameTextTheme;
};

export type TextButtonOptions = {
  x: number;
  y: number;
  label: string;
  theme: TextButtonTheme;
  width?: number;
  height?: number;
  fontSize?: string;
  depth?: number;
  /** Background fill override (e.g. a green call-to-action); hover still uses theme.buttonHover. */
  color?: number;
  /** Optional: commands usually subscribe with `onButtonClick` instead. */
  onClick?: () => void;
};

/** A button: interactive background rectangle (the hit target) + its label. */
export type TextButton = {
  bg: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
};

const DISABLED_ALPHA = 0.45;

/** Subscribe to a button click; returns unsubscribe (fits `Command.waitFor`). */
export function onButtonClick(
  button: TextButton | Phaser.GameObjects.GameObject,
  handler: () => void,
): () => void {
  const target = 'bg' in button ? button.bg : button;
  const listener = (): void => handler();
  target.on('pointerup', listener);
  return () => {
    target.off('pointerup', listener);
  };
}

/**
 * Hit target is the rectangle itself (not a Container).
 * Container hit-areas in Phaser often miss the visual center/text.
 */
export function createTextButton(scene: Phaser.Scene, options: TextButtonOptions): TextButton {
  const width = options.width ?? 280;
  const height = options.height ?? 64;
  const depth = options.depth;
  const { theme } = options;
  const color = options.color ?? theme.button;

  const bg = scene.add
    .rectangle(options.x, options.y, width, height, color)
    .setStrokeStyle(2, 0xffffff, 0.25)
    .setInteractive({ useHandCursor: true });
  bg.setData('baseColor', color);

  const label = addGameText(scene, options.x, options.y, options.label, theme.text, {
    fontSize: options.fontSize ?? '28px',
    color: theme.buttonText,
  }).setOrigin(0.5);

  if (depth !== undefined) {
    bg.setDepth(depth);
    label.setDepth(depth);
  }

  // Hover events fire only while interactive, so a disabled button keeps its disabled fill.
  bg.on('pointerover', () => bg.setFillStyle(theme.buttonHover));
  bg.on('pointerout', () => bg.setFillStyle(bg.getData('baseColor') as number));
  if (options.onClick) {
    bg.on('pointerup', options.onClick);
  }

  return { bg, label };
}

/** Enable / disable a button: interactivity, fill and dimmed label. */
export function setTextButtonEnabled(button: TextButton, enabled: boolean, theme: TextButtonTheme): void {
  if (enabled) {
    button.bg.setInteractive({ useHandCursor: true });
    button.bg.setFillStyle(button.bg.getData('baseColor') as number);
    button.bg.setAlpha(1);
    button.label.setAlpha(1);
  } else {
    // resetCursor: disabling under the pointer gets no pointerout, so the hand cursor would stick.
    button.bg.disableInteractive(true);
    button.bg.setFillStyle(theme.buttonDisabled);
    button.bg.setAlpha(DISABLED_ALPHA);
    button.label.setAlpha(DISABLED_ALPHA);
  }
}
