import { FONT_FAMILY } from '@Infrastructure/phaser/ui/gameText';

/**
 * Wait until `RoundsBlack` is registered + loaded before creating Phaser `GameObjects.Text`.
 * Prevents first render falling back to `Segoe UI`/system font on `Boot -> Base`.
 * No-op when CSS Font Loading API is unavailable. Never throws (fallback remains `RoundsBlack` family).
 */
export async function waitForDefaultFont(fontFamily: string = FONT_FAMILY): Promise<void> {
  if (typeof document === 'undefined' || document.fonts === undefined) return;

  const family = `"${fontFamily}"`;
  try {
    // Explicitly request the exact font before any `scene.add.text`.
    await document.fonts.load(`1em ${family}`, 'Главный экран Уровни Персонажи Настройки');
  } catch {
    // Font may not be ready yet; `document.fonts.ready` + fallback still applies.
  }

  await document.fonts.ready;
}
