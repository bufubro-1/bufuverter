import { applyBoxBlur, applyThreshold, type PixelBuffer } from './image-filters';

/** 0..1 of the picture. */
export interface Pt {
  x: number;
  y: number;
}
/** Top left, top right, bottom right, bottom left. */
export type Corners = [Pt, Pt, Pt, Pt];

/** A4 at 200 dpi. */
const MAX_SIDE = 2339;

// shortcut: reads four neighboring pixels, average more of them when photos far above 12 MP look grainy.
// shortcut: the page shape comes from its edge lengths, estimate the camera angle when steep photos look stretched.
export function flattenPerspective(src: PixelBuffer, corners: Corners, maxSide = MAX_SIDE): PixelBuffer {
  const turns = corners.map((p, i) => {
    const q = corners[(i + 1) % 4];
    const r = corners[(i + 2) % 4];
    return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
  });
  if (turns.some((turn) => turn < 1e-4)) throw new Error('Move the corners so they form a four-sided page.');

  const [p0, p1, p2, p3] = corners.map((p) => ({ x: p.x * src.width, y: p.y * src.height }));
  const side = (p: Pt, q: Pt) => Math.hypot(q.x - p.x, q.y - p.y);
  const pageWidth = Math.max(side(p0, p1), side(p3, p2));
  const pageHeight = Math.max(side(p0, p3), side(p1, p2));
  const shrink = Math.min(1, maxSide / Math.max(pageWidth, pageHeight));
  const width = Math.max(1, Math.round(pageWidth * shrink));
  const height = Math.max(1, Math.round(pageHeight * shrink));

  // Page (u, v) in 0..1 -> photo: x = (a·u + b·v + p0.x) / (g·u + h·v + 1), same for y with d and e.
  const [dx1, dy1, dx2, dy2] = [p1.x - p2.x, p1.y - p2.y, p3.x - p2.x, p3.y - p2.y];
  const [sx, sy] = [p0.x - p1.x + p2.x - p3.x, p0.y - p1.y + p2.y - p3.y];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  const [a, b] = [p1.x - p0.x + g * p1.x, p3.x - p0.x + h * p3.x];
  const [d, e] = [p1.y - p0.y + g * p1.y, p3.y - p0.y + h * p3.y];

  const data = new Uint8ClampedArray(width * height * 4);
  const inside = (value: number, size: number) => Math.max(0, Math.min(size - 1, value));
  for (let row = 0; row < height; row++) {
    const v = (row + 0.5) / height;
    for (let col = 0; col < width; col++) {
      const u = (col + 0.5) / width;
      const w = g * u + h * v + 1;
      const x = inside((a * u + b * v + p0.x) / w - 0.5, src.width);
      const y = inside((d * u + e * v + p0.y) / w - 0.5, src.height);
      const [left, top] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - left, y - top];
      const at = (top * src.width + left) * 4;
      const right = left + 1 < src.width ? 4 : 0;
      const below = top + 1 < src.height ? src.width * 4 : 0;
      const out = (row * width + col) * 4;
      for (let channel = 0; channel < 3; channel++) {
        // See-through parts show white paper.
        const sample = (i: number) => 255 + ((src.data[i + channel] - 255) * src.data[i + 3]) / 255;
        data[out + channel] =
          (sample(at) * (1 - fx) + sample(at + right) * fx) * (1 - fy) +
          (sample(at + below) * (1 - fx) + sample(at + below + right) * fx) * fy;
      }
      data[out + 3] = 255;
    }
  }
  return { width, height, data };
}

// shortcut: solid dark areas far over an inch wide may still come out hollow, compare with the paper's own white when that matters.
export function toBlackAndWhite(buf: PixelBuffer): PixelBuffer {
  // Well below the usual 128, so camera noise on plain paper stays white.
  const { buffer } = applyThreshold(buf, 90, 'adaptive');
  // The first step sees only edges of large letters and filled boxes. A shadow is never this much darker than its surroundings.
  const around = applyBoxBlur(buf, 60, 4).data;
  const brightness = (data: Uint8ClampedArray, i: number) => data[i] + data[i + 1] + data[i + 2];
  for (let i = 0; i < buf.data.length; i += 4) {
    if (brightness(buf.data, i) < 0.6 * brightness(around, i)) buffer.data.fill(0, i, i + 3);
  }
  return buffer;
}
