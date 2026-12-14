export const FADE_MS = 350;

export const GAME_WIDTH = 720;
export const GAME_HEIGHT = 1280;

export const COLORS = {
  background: 0x1a1f2e,
  baseBackground: 0x1a1f2e,
  gameBackground: 0x162032,
  button: 0x3d7ea6,
  buttonHover: 0x4a93c0,
  buttonDisabled: 0x4a5568,
  buttonSelected: 0x4a93c0,
  buttonText: '#f0f4f8',
  title: '#e8eef5',
  subtitle: '#9fb3c8',
  modalOverlay: 0x000000,
  modalPanel: 0x223047,
} as const;

/** Modal dialog frame tuning. */
export const MODAL = {
  overlayAlpha: 0.55,
  panelStrokeAlpha: 0.4,
} as const;
