// SPDX-License-Identifier: GPL-3.0-only
// The preprocessing maths (ADR-0009 prototype "p2"), on synthetic images: grayscale, median,
// auto-contrast, skew found and undone, line height and scale, and boxes mapped back to the photo.
import { describe, expect, it } from 'vitest';
import { canvasFromFile } from './labelCamera';
import {
  autoContrast,
  estimateSkew,
  guideCrop,
  lineHeight,
  mapBox,
  MAX_PIXELS,
  MAX_SIDE,
  median3,
  otsu,
  photoSize,
  rotateGray,
  scaleFor,
  toGray,
  toRgba,
  type Gray,
} from './preprocess';

/** White page with dark text-like bars `lineH` tall every `pitch` rows. */
function lines(width: number, height: number, lineH: number, pitch: number): Gray {
  const data = new Uint8ClampedArray(width * height).fill(240);
  for (let top = pitch; top + lineH < height - pitch / 2; top += pitch) {
    for (let y = top; y < top + lineH; y++) {
      for (let x = 20; x < width - 20; x++) {
        // Gaps between "words" so it looks like text, not a filled bar.
        if (x % 37 < 30) data[y * width + x] = 30;
      }
    }
  }
  return { width, height, data };
}

describe('pixels', () => {
  it('grayscale uses luma and goes back to opaque RGBA', () => {
    const rgba = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255, 255, 255, 255, 255]);
    const g = toGray(rgba, 4, 1);
    expect([...g.data]).toEqual([76, 150, 29, 255]);
    expect([...toRgba(g)].slice(0, 4)).toEqual([76, 76, 76, 255]);
  });

  it('the median removes a lone speck and keeps a stroke', () => {
    const g: Gray = { width: 5, height: 5, data: new Uint8ClampedArray(25).fill(255) };
    g.data[12] = 0; // speck
    expect(median3(g).data[12]).toBe(255);
    const stroke: Gray = { width: 5, height: 5, data: new Uint8ClampedArray(25).fill(255) };
    for (let y = 0; y < 5; y++) for (let x = 1; x < 4; x++) stroke.data[y * 5 + x] = 0;
    expect(median3(stroke).data[12]).toBe(0);
  });

  it('auto-contrast stretches a grey, low-contrast photo to the full range', () => {
    const data = new Uint8ClampedArray(1000);
    for (let i = 0; i < data.length; i++) data[i] = i % 2 === 0 ? 100 : 160;
    const out = autoContrast({ width: 1000, height: 1, data });
    expect(Math.min(...out.data)).toBe(0);
    expect(Math.max(...out.data)).toBe(255);
  });

  it('otsu separates ink from paper', () => {
    const t = otsu(lines(200, 100, 6, 16));
    expect(t).toBeGreaterThanOrEqual(30);
    expect(t).toBeLessThan(240);
  });
});

describe('deskew by projection profile', () => {
  const page = lines(400, 300, 6, 18);

  it('a straight table stays straight', () => {
    expect(estimateSkew(page)).toBe(0);
  });

  it.each([3, -2.5, 6])('finds a %s° skew and undoes it', (deg) => {
    const skewed = rotateGray(page, deg);
    const found = estimateSkew(skewed);
    expect(Math.abs(found - deg)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(estimateSkew(rotateGray(skewed, -found)))).toBeLessThanOrEqual(0.5);
  });

  it('rotation keeps the size and fills uncovered corners with paper', () => {
    const r = rotateGray(page, 10);
    expect([r.width, r.height]).toEqual([400, 300]);
    expect(r.data[0]).toBe(255);
  });
});

describe('scale', () => {
  it('measures the text line height', () => {
    expect(lineHeight(lines(300, 200, 8, 20))).toBe(8);
    expect(lineHeight({ width: 10, height: 10, data: new Uint8ClampedArray(100).fill(255) })).toBeNull();
  });

  it('upscales small print to an x-height of 20 px, at most ×3', () => {
    expect(scaleFor(1000, 800, 20)).toBe(2); // x-height 10 px
    expect(scaleFor(1000, 800, 8)).toBe(3);
    expect(scaleFor(1000, 800, 50)).toBe(1);
  });

  it('downscales very large print and caps the side at 4000 px', () => {
    expect(scaleFor(2000, 1500, 160)).toBe(0.5);
    expect(scaleFor(3000, 2000, 20)).toBeCloseTo(4000 / 3000, 3);
    expect(scaleFor(5000, 3000, null)).toBe(0.8);
  });
});

describe('boxes back onto the photo', () => {
  it('undoes the scale', () => {
    expect(mapBox({ x: 100, y: 40, w: 60, h: 20 }, { scale: 2, rotateDeg: 0, width: 800, height: 600 })).toEqual({ x: 50, y: 20, w: 30, h: 10 });
  });

  it('undoes the rotation: the centre stays, a box grows to its rotated bounds', () => {
    const t = { scale: 1, rotateDeg: 90, width: 101, height: 101 };
    const centre = mapBox({ x: 50, y: 50, w: 0, h: 0 }, t);
    expect(centre.x).toBeCloseTo(50);
    expect(centre.y).toBeCloseTo(50);
    const b = mapBox({ x: 60, y: 50, w: 10, h: 2 }, t);
    expect(b.w).toBeCloseTo(2);
    expect(b.h).toBeCloseTo(10);
  });
});

describe('a picked photo', () => {
  it('a 24 MP or 48 MP library photo is brought under the canvas limit, shape kept', () => {
    // WebKit draws nothing on a canvas above 16.7 MP; a 48 MP canvas alone is 190 MB of pixels.
    for (const [w, h] of [
      [5712, 4284],
      [8064, 6048],
      [4284, 5712],
    ] as const) {
      const size = photoSize(w, h);
      expect(size.width * size.height).toBeLessThanOrEqual(MAX_PIXELS);
      expect(Math.max(size.width, size.height)).toBeLessThanOrEqual(MAX_SIDE);
      expect(size.width / size.height).toBeCloseTo(w / h, 2);
    }
  });

  it('a photo already small enough keeps its pixels', () => {
    expect(photoSize(4000, 3000)).toEqual({ width: 4000, height: 3000 });
    expect(photoSize(1200, 1600)).toEqual({ width: 1200, height: 1600 });
  });

  it('the picker hands over a canvas of that size', async () => {
    const before = globalThis.createImageBitmap;
    globalThis.createImageBitmap = (async () => ({ width: 5712, height: 4284, close: () => undefined })) as unknown as typeof createImageBitmap;
    try {
      const canvas = await canvasFromFile(new Blob(['jpeg']));
      expect(canvas && { width: canvas.width, height: canvas.height }).toEqual(photoSize(5712, 4284));
    } finally {
      globalThis.createImageBitmap = before;
    }
  });
});

describe('the frame guide on a camera frame', () => {
  it('maps the guide through object-fit: cover at full resolution', () => {
    // A 4:3 frame in a tall 390×600 view: the sides are cut.
    const crop = guideCrop({ width: 4000, height: 3000 }, { width: 390, height: 600 }, { x: 36, y: 100, w: 318, h: 330 });
    // scale = 600/3000 = 0.2; the frame is 800 wide on screen, offset (800-390)/2 = 205.
    expect(crop).toEqual({ sx: 1205, sy: 500, sw: 1590, sh: 1650 });
  });

  it('never leaves the frame', () => {
    const crop = guideCrop({ width: 640, height: 480 }, { width: 640, height: 480 }, { x: -20, y: -20, w: 700, h: 600 });
    expect(crop).toEqual({ sx: 0, sy: 0, sw: 640, sh: 480 });
  });
});
