export function levelGrid(count: number, width: number, side: number, gap: number) {
  const stride = side + gap;
  const columns = Math.max(1, Math.floor((width + gap) / stride));
  const rows = Math.ceil(count / columns);
  return {
    height: Math.max(0, rows * stride - gap),
    position(index: number) {
      return {
        x: (index % columns) * stride + side / 2,
        y: Math.floor(index / columns) * stride + side / 2,
      };
    },
  };
}
