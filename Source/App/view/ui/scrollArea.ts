import Phaser from 'phaser';

export type ScrollArea = {
  container: Phaser.GameObjects.Container;
  /** Current vertical scroll in pixels. */
  scrollY: number;
  viewHeight: number;
  setScrollY(y: number): void;
  setContentHeight(height: number): void;
  destroy(): void;
};

export type ScrollAreaOptions = {
  /** Top-left x. */
  x: number;
  /** Top-left y. */
  y: number;
  width: number;
  height: number;
  depth?: number;
};

/** View-only scrollable panel; no domain logic. Clips with a geometry mask. */
export function createScrollArea(scene: Phaser.Scene, options: ScrollAreaOptions): ScrollArea {
  const originX = options.x;
  const originY = options.y;
  const width = options.width;
  const height = options.height;
  const depth = options.depth ?? 0;

  // Container coordinates are local; children added with x in [0,width], y >= 0.
  const container = scene.add.container(originX, originY).setDepth(depth);

  const maskGraphics = scene.make.graphics({ x: 0, y: 0 });
  maskGraphics.fillStyle(0xffffff, 1).fillRect(originX, originY, width, height);
  maskGraphics.setVisible(false);
  const mask = maskGraphics.createGeometryMask();
  container.setMask(mask);

  // No interactive zone on top: it would swallow pointerup on buttons inside the scroll area.
  let scrollY = 0;
  let contentHeight = 0;

  const apply = (): void => {
    container.y = originY - scrollY;
  };

  const setScrollY = (y: number): void => {
    const maxScroll = Math.max(0, contentHeight - height);
    scrollY = Math.max(0, Math.min(maxScroll, y));
    apply();
  };

  const onWheel = (
    _pointer: Phaser.Input.Pointer,
    _objects: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ): void => {
    setScrollY(scrollY + dy * 0.5);
  };

  scene.input.on('wheel', onWheel);

  return {
    container,
    get scrollY() {
      return scrollY;
    },
    viewHeight: height,
    setScrollY,
    setContentHeight(h: number) {
      contentHeight = Math.max(0, h);
      setScrollY(scrollY);
    },
    destroy() {
      scene.input.off('wheel', onWheel);
      mask.destroy();
      maskGraphics.destroy();
      container.destroy(true);
    },
  };
}
