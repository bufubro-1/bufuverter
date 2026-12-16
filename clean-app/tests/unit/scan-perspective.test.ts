import { describe, expect, it } from 'vitest';
import type { PixelBuffer } from '../../src/engines/image-filters';
import { flattenPerspective, toBlackAndWhite, type Corners } from '../../src/engines/scan-perspective';

const FULL: Corners = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

function paint(width: number, height: number, gray: (x: number, y: number) => number): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([gray(x, y), gray(x, y), gray(x, y), 255], (y * width + x) * 4);
  }
  return { width, height, data };
}

describe('straightening a photographed page', () => {
  it('returns the same picture for the full frame', () => {
    const source = paint(4, 4, (x, y) => x * 40 + y * 15);
    expect(flattenPerspective(source, FULL)).toEqual(source);
  });

  it('undoes a known tilt', () => {
    // Page (u, v) -> photo (x, y), and its inverse, worked out by hand.
    const [a, b, c, d, e, f, g, h] = [0.6, 0.1, 0.2, 0.05, 0.7, 0.1, 0.2, 0.1];
    const toPhoto = (u: number, v: number) => {
      const w = g * u + h * v + 1;
      return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
    };
    const toPage = (x: number, y: number) => {
      const w = (d * h - e * g) * x + (b * g - a * h) * y + (a * e - b * d);
      return [((e - f * h) * x + (c * h - b) * y + (b * f - c * e)) / w, ((f * g - d) * x + (a - c * g) * y + (c * d - a * f)) / w];
    };
    const checker = (u: number, v: number) => ((Math.floor(u * 8) + Math.floor(v * 8)) % 2 === 0 ? 220 : 30);
    const photo = paint(600, 600, (px, py) => {
      const [u, v] = toPage((px + 0.5) / 600, (py + 0.5) / 600);
      return u < 0 || v < 0 || u >= 1 || v >= 1 ? 128 : checker(u, v);
    });

    const page = flattenPerspective(photo, [toPhoto(0, 0), toPhoto(1, 0), toPhoto(1, 1), toPhoto(0, 1)]);
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const [u, v] = [(col + 0.5) / 8, (row + 0.5) / 8];
        const at = (Math.floor(v * page.height) * page.width + Math.floor(u * page.width)) * 4;
        expect(Math.abs(page.data[at] - checker(u, v)), `square ${col},${row}`).toBeLessThanOrEqual(8);
      }
    }
  });

  it('limits the long side and keeps the shape', () => {
    const page = flattenPerspective(paint(4000, 3000, () => 90), FULL);
    expect([page.width, page.height]).toEqual([2339, 1754]);
  });

  it.each([
    ['crossed', [FULL[0], FULL[2], FULL[1], FULL[3]]],
    ['flat', [{ x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 1, y: 0 }, { x: 0.2, y: 0 }]],
    ['dented', [FULL[0], FULL[1], { x: 0.2, y: 0.2 }, FULL[3]]]
  ] as Array<[string, Corners]>)('refuses %s corners', (_label, corners) => {
    expect(() => flattenPerspective(paint(4, 4, () => 0), corners)).toThrow(
      'Move the corners so they form a four-sided page.'
    );
  });
});

describe('black and white scans', () => {
  // A 200 dpi page: a dark table header, a thin letter stroke, and paper that is half in a hard shadow.
  const inHeader = (x: number, y: number) => x >= 100 && x < 900 && y >= 100 && y < 180;
  const page = toBlackAndWhite(
    paint(1000, 800, (x, y) => {
      const light = x < 500 ? 1 : 0.62;
      return (inHeader(x, y) || (x >= 300 && x < 305 && y >= 400 && y < 440) ? 60 : 215) * light;
    })
  );
  const at = (x: number, y: number) => page.data[(y * page.width + x) * 4];

  it('fills large dark areas and keeps thin strokes', () => {
    expect([at(300, 140), at(700, 140), at(302, 420)]).toEqual([0, 0, 0]);
  });

  it('keeps paper white, also in and beside a shadow', () => {
    expect([at(200, 600), at(480, 600), at(530, 600), at(800, 600), at(450, 250)]).toEqual([255, 255, 255, 255, 255]);
  });
});

it('puts transparent pictures on white paper', () => {
  const clear = { width: 4, height: 4, data: new Uint8ClampedArray(64) };
  const page = flattenPerspective(clear, [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
  expect([...page.data]).toEqual(Array(64).fill(255));
});
