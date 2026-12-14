import Phaser from 'phaser';
import { FONT_FAMILY } from '@Infrastructure/phaser/ui/gameText';

/** Default font key/family; `Assets/fonts/RoundsBlack.ttf`. */
export const FONT_URL = 'fonts/RoundsBlack.ttf';
export const FONT_FORMAT = 'truetype';

/** Bootstrap / preload only; navigation is owned by the root command (AppStateCommand). */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    // Default font for ALL labels: `Assets/fonts/RoundsBlack.ttf`; family `RoundsBlack`; `fontFamily` set in `gameText`.
    this.load.font(FONT_FAMILY, FONT_URL, FONT_FORMAT);
  }
}
