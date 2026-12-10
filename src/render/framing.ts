export interface FrameInsets {
  top: number;
  bottom: number;
  left?: number;
  right?: number;
}
export interface PondBounds { x0: number; x1: number; z0: number; z1: number }

/** The orthographic screen transform that maximizes pond size inside the unobscured rectangle. */
export function framePond(width: number, height: number, b: PondBounds, ins: FrameInsets) {
  const W = Math.max(1, width), H = Math.max(1, height);
  const L = Math.max(0, ins.left ?? 0), R = Math.max(0, ins.right ?? 0);
  const T = Math.max(0, ins.top), B = Math.max(0, ins.bottom);
  const gap = Math.min(12, Math.max(0, Math.min(W - L - R, H - T - B) * .07));
  // World-space buffer for buoy radii, capture labels, splash and aiming behind balls.
  const margin = .85;
  const usableW = Math.max(1, W - L - R - 2 * gap);
  const usableH = Math.max(1, H - T - B - 2 * gap);
  const scale = Math.min(usableW / Math.max(1, b.x1 - b.x0 + 2 * margin), usableH / Math.max(1, b.z1 - b.z0 + 2 * margin));
  const center = [(b.x0 + b.x1) / 2 + (R - L) / (2 * scale), (b.z0 + b.z1) / 2 + (B - T) / (2 * scale)];
  const half = [W / (2 * scale), H / (2 * scale)];
  return { center, half, scale };
}
