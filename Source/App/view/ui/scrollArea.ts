import Phaser from 'phaser';

export type ScrollArea = {
  container: Phaser.GameObjects.Container;
  /** Current vertical scroll in pixels. */
  scrollY: number;
  viewHeight: number;
  setEnabled(enabled: boolean): void;
  setScrollY(y: number): void;
  setContentHeight(height: number): void;
  clipButton(bg: Phaser.GameObjects.Rectangle): void;
  isTap(): boolean;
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
  onScroll?: (offset: number, max: number) => void;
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
  let enabled = true;
  let scrollY = 0;
  let contentHeight = 0;

  const apply = (): void => {
    container.y = originY - scrollY;
  };

  const setScrollY = (y: number): void => {
    const maxScroll = Math.max(0, contentHeight - height);
    scrollY = Math.max(0, Math.min(maxScroll, y));
    apply();
    options.onScroll?.(scrollY, maxScroll);
  };

  const inside = (pointer: Phaser.Input.Pointer) =>
    enabled && pointer.x >= originX && pointer.x < originX + width &&
    pointer.y >= originY && pointer.y < originY + height;
  let moved = false;
  let drag: { pointer: Phaser.Input.Pointer; offset: number } | undefined;
  const start = (pointer: Phaser.Input.Pointer) => {
    moved = false;
    if (inside(pointer)) drag = { pointer, offset: scrollY };
  };
  const move = (pointer: Phaser.Input.Pointer) => {
    if (drag?.pointer === pointer && pointer.isDown && pointer.getDistance() > 10) {
      moved = true;
      setScrollY(drag.offset + pointer.downY - pointer.y);
    }
  };
  const end = () => { drag = undefined; };
  const onWheel = (
    pointer: Phaser.Input.Pointer,
    _objects: Phaser.GameObjects.GameObject[],
    _dx: number,
    dy: number,
  ): void => {
    if (inside(pointer)) setScrollY(scrollY + dy * 0.5);
  };

  scene.input.on('wheel', onWheel);
  scene.input.on('pointerdown', start);
  scene.input.on('pointermove', move);
  scene.input.on('pointerup', end);
  scene.input.on('pointerupoutside', end);

  return {
    container,
    get scrollY() {
      return scrollY;
    },
    viewHeight: height,
    setEnabled(value) {
      enabled = value;
      end();
    },
    setScrollY,
    setContentHeight(h: number) {
      contentHeight = Math.max(0, h);
      setScrollY(scrollY);
    },
    clipButton(bg) {
      const input = bg.input!;
      const contains = input.hitAreaCallback;
      input.hitAreaCallback = (rect, dx, dy, obj) => {
        const y = bg.y - bg.displayOriginY + dy - scrollY;
        const x = bg.x - bg.displayOriginX + dx;
        return enabled && y >= 0 && y < height && x >= 0 && x < width && contains(rect, dx, dy, obj);
      };
    },
    isTap: () => !moved && scene.input.activePointer.getDistance() <= 10,
    destroy() {
      scene.input.off('wheel', onWheel);
      scene.input.off('pointerdown', start);
      scene.input.off('pointermove', move);
      scene.input.off('pointerup', end);
      scene.input.off('pointerupoutside', end);
      mask.destroy();
      maskGraphics.destroy();
      container.destroy(true);
    },
  };
}
