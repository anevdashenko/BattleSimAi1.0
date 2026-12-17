import type Phaser from 'phaser';
import { addGameText } from '@App/view/ui/gameText';

export type ZoomSliderOptions = {
  /** World x of the slider centre. */
  x: number;
  /** World y of the slider centre. */
  y: number;
  /** Draggable track width in px. */
  trackWidth: number;
  min: number;
  max: number;
  initial?: number;
  depth?: number;
  onChange: (value: number) => void;
};

export type ZoomSlider = {
  /** Current value. */
  readonly value: number;
  destroy(): void;
};

/**
 * Horizontal slider (caption, track, knob, readout). The wide invisible hit strip
 * also swallows pointer input so dragging on the bar does not pan the map under it.
 */
export function createZoomSlider(scene: Phaser.Scene, options: ZoomSliderOptions): ZoomSlider {
  return createSlider(scene, options, true);
}

export function createSlider(scene: Phaser.Scene, options: ZoomSliderOptions, showZoom = false): ZoomSlider {
  const { x, y, trackWidth, min, max, depth = 0, onChange } = options;
  const clamp = (value: number) => Math.min(max, Math.max(min, value));
  let value = clamp(options.initial ?? 1);
  let dragging = false;

  const layer = scene.add.container(x, y).setDepth(depth);
  const caption = addGameText(scene, -trackWidth / 2 - 54, 0, 'Zoom', { fontSize: '20px', color: '#bddcff' })
    .setOrigin(1, 0.5);
  const readout = addGameText(scene, trackWidth / 2 + 54, 0, '', { fontSize: '20px', color: '#ffdc87' })
    .setOrigin(0, 0.5);
  const track = scene.add.graphics();
  const knob = scene.add.circle(0, 0, 13, 0xd6e8ff).setStrokeStyle(3, 0x679ed0, 0.95);
  const hit = scene.add.zone(0, 0, trackWidth + 160, 54).setInteractive();
  caption.setVisible(showZoom);
  layer.add([caption, readout, track, knob, hit]);

  const draw = () => {
    const t = (value - min) / (max - min);
    const px = -trackWidth / 2 + t * trackWidth;
    track.clear()
      .fillStyle(0x06122a, 0.95).fillRoundedRect(-trackWidth / 2, -6, trackWidth, 12, 6)
      .fillStyle(0x2f6fb8, 1).fillRoundedRect(-trackWidth / 2, -6, Math.max(12, px + trackWidth / 2), 12, 6);
    knob.setPosition(px, 0);
    if (showZoom) readout.setText(Math.round(value * 100) + '%');
  };

  const setFromPointer = (pointer: Phaser.Input.Pointer) => {
    // Outside the track the strip only blocks input; the value keeps its edge value.
    const local = Math.min(trackWidth / 2, Math.max(-trackWidth / 2, pointer.x - x));
    const raw = min + ((local + trackWidth / 2) / trackWidth) * (max - min);
    const next = showZoom ? Math.round(raw * 100) / 100 : raw;
    if (next === value) return;
    value = next;
    draw();
    onChange(value);
  };
  const withinTrack = (pointer: Phaser.Input.Pointer) =>
    Math.abs(pointer.x - x) <= trackWidth / 2;
  const onDown = (pointer: Phaser.Input.Pointer) => {
    if (showZoom && !withinTrack(pointer)) return;
    dragging = true;
    setFromPointer(pointer);
  };
  const onMove = (pointer: Phaser.Input.Pointer) => {
    if (dragging && pointer.isDown) setFromPointer(pointer);
  };
  const onUp = () => { dragging = false; };

  hit.on('pointerdown', onDown);
  scene.input.on('pointermove', onMove);
  scene.input.on('pointerup', onUp);
  scene.input.on('pointerupoutside', onUp);
  draw();

  return {
    get value() { return value; },
    destroy() {
      hit.off('pointerdown', onDown);
      scene.input.off('pointermove', onMove);
      scene.input.off('pointerup', onUp);
      scene.input.off('pointerupoutside', onUp);
      layer.destroy(true);
    },
  };
}
