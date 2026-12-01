// SPDX-License-Identifier: GPL-3.0-only
// Image preprocessing before Tesseract (ADR-0009 prototype "p2"): grayscale, a light 3×3 median,
// auto-contrast, deskew by projection profile, and scaling only when the print is small. No
// adaptive threshold and no table-rule removal: both made the prototype's results worse. Pure
// functions on one-channel pixel arrays, so the maths is unit-tested without a canvas; the canvas
// glue is preprocess.canvas.ts. Tesseract then reads the result as one block (page segmentation 6).
import type { OcrBox } from '../../domain/labelRead';

export interface Gray {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

/** Rec. 601 luma of RGBA pixels. */
export function toGray(rgba: Uint8ClampedArray, width: number, height: number): Gray {
  const data = new Uint8ClampedArray(width * height);
  for (let i = 0, j = 0; j < data.length; i += 4, j++) {
    data[j] = (rgba[i] as number) * 0.299 + (rgba[i + 1] as number) * 0.587 + (rgba[i + 2] as number) * 0.114;
  }
  return { width, height, data };
}

/** Back to opaque RGBA (for a canvas). */
export function toRgba(g: Gray): Uint8ClampedArray {
  const out = new Uint8ClampedArray(g.width * g.height * 4);
  for (let j = 0, i = 0; j < g.data.length; j++, i += 4) {
    const v = g.data[j] as number;
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = 255;
  }
  return out;
}

/** A light denoise: the median of each 3×3 neighbourhood (edges copied). */
export function median3(g: Gray): Gray {
  const { width: w, height: h, data } = g;
  const out = new Uint8ClampedArray(data);
  const win = new Array<number>(9);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const row = (y + dy) * w + x;
        win[k++] = data[row - 1] as number;
        win[k++] = data[row] as number;
        win[k++] = data[row + 1] as number;
      }
      win.sort((a, b) => a - b);
      out[y * w + x] = win[4] as number;
    }
  }
  return { width: w, height: h, data: out };
}

/** Stretches the `low`…`high` percentiles of the histogram to 0…255 (auto-contrast). */
export function autoContrast(g: Gray, low = 0.01, high = 0.99): Gray {
  const hist = new Array<number>(256).fill(0);
  for (const v of g.data) hist[v] = (hist[v] as number) + 1;
  const n = g.data.length;
  let acc = 0;
  let lo = 0;
  let hi = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v] as number;
    if (acc >= n * low) {
      lo = v;
      break;
    }
  }
  acc = 0;
  for (let v = 255; v >= 0; v--) {
    acc += hist[v] as number;
    if (acc >= n * (1 - high)) {
      hi = v;
      break;
    }
  }
  if (hi <= lo) return { ...g, data: new Uint8ClampedArray(g.data) };
  const scale = 255 / (hi - lo);
  const out = new Uint8ClampedArray(g.data.length);
  for (let i = 0; i < out.length; i++) out[i] = ((g.data[i] as number) - lo) * scale;
  return { width: g.width, height: g.height, data: out };
}

/** Otsu's threshold of the histogram (used only to find text pixels, never to binarise the input). */
export function otsu(g: Gray): number {
  const hist = new Array<number>(256).fill(0);
  for (const v of g.data) hist[v] = (hist[v] as number) + 1;
  const total = g.data.length;
  let sum = 0;
  for (let v = 0; v < 256; v++) sum += v * (hist[v] as number);
  let sumB = 0;
  let wB = 0;
  let best = 0;
  let threshold = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t] as number;
    if (wB === 0) continue;
    const wF = total - wB;
    if (wF === 0) break;
    sumB += t * (hist[t] as number);
    const mB = sumB / wB;
    const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) * (mB - mF);
    if (between > best) {
      best = between;
      threshold = t;
    }
  }
  return threshold;
}

/**
 * The skew of the text lines, in degrees, clockwise on screen (a line falling to the right is
 * positive): the angle whose horizontal projection of the ink edges is sharpest. Edges (a strong
 * change from one pixel to the next) rather than dark pixels are projected, so a dark table or
 * background around the label does not swamp the text. Searched within ±`maxDeg` on a sample of
 * at most 6,000 edge pixels.
 */
export function estimateSkew(g: Gray, maxDeg = 8, stepDeg = 0.25): number {
  const { width: w, height: h, data } = g;
  const edge = (x: number, y: number) => {
    const i = y * w + x;
    const v = data[i] as number;
    return Math.abs(v - (data[i + 1] as number)) + Math.abs(v - (data[i + w] as number));
  };
  let count = 0;
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) if (edge(x, y) > EDGE) count++;
  const stride = Math.max(1, Math.floor(count / 6000));
  const points: number[] = [];
  let seen = 0;
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      if (edge(x, y) > EDGE && seen++ % stride === 0) points.push(x, y);
    }
  }
  if (points.length < 40) return 0;
  const bins = new Map<number, number>();
  let bestAngle = 0;
  let bestScore = -1;
  for (let deg = -maxDeg; deg <= maxDeg + 1e-9; deg += stepDeg) {
    const a = (deg * Math.PI) / 180;
    const sin = Math.sin(a);
    const cos = Math.cos(a);
    bins.clear();
    for (let i = 0; i < points.length; i += 2) {
      const yy = Math.round((points[i + 1] as number) * cos - (points[i] as number) * sin);
      bins.set(yy, (bins.get(yy) ?? 0) + 1);
    }
    let score = 0;
    for (const c of bins.values()) score += c * c;
    // Prefer the smaller angle on a tie (a straight table stays as it is).
    if (score > bestScore + 1e-9 || (Math.abs(score - bestScore) <= 1e-9 && Math.abs(deg) < Math.abs(bestAngle))) {
      bestScore = score;
      bestAngle = deg;
    }
  }
  return Math.round(bestAngle * 100) / 100;
}

/** A step in brightness this large between neighbours is an edge of ink. */
const EDGE = 60;

/**
 * Rotates the content by `deg` clockwise about the centre, keeping the size; uncovered corners are
 * `fill` (paper white). Bilinear sampling.
 */
export function rotateGray(g: Gray, deg: number, fill = 255): Gray {
  const { width: w, height: h, data } = g;
  const out = new Uint8ClampedArray(w * h);
  const a = (-deg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const cx = (w - 1) / 2;
  const cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const sx = cx + dx * cos - dy * sin;
      const sy = cy + dx * sin + dy * cos;
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) {
        out[y * w + x] = fill;
        continue;
      }
      const fx = sx - x0;
      const fy = sy - y0;
      const i = y0 * w + x0;
      const top = (data[i] as number) * (1 - fx) + (data[i + 1] as number) * fx;
      const bottom = (data[i + w] as number) * (1 - fx) + (data[i + w + 1] as number) * fx;
      out[y * w + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return { width: w, height: h, data: out };
}

/** The median height in pixels of the text lines (runs of rows holding dark pixels), or `null`. */
export function lineHeight(g: Gray): number | null {
  const t = otsu(g);
  const minDark = Math.max(2, g.width * 0.01);
  const runs: number[] = [];
  let run = 0;
  for (let y = 0; y < g.height; y++) {
    let dark = 0;
    const row = y * g.width;
    for (let x = 0; x < g.width; x++) if ((g.data[row + x] as number) <= t) dark++;
    if (dark >= minDark) run++;
    else if (run > 0) {
      runs.push(run);
      run = 0;
    }
  }
  if (run > 0) runs.push(run);
  const lines = runs.filter((r) => r >= 3);
  if (lines.length < 2) return null;
  lines.sort((a, b) => a - b);
  return lines[Math.floor(lines.length / 2)] as number;
}

/** Bounds of the processed image, so one photo never takes more than ~12 MP of memory. */
export const MAX_SIDE = 4000;
export const MAX_PIXELS = 12_000_000;

/**
 * The size a picked photo is read at: its own, or scaled down to `MAX_SIDE` and `MAX_PIXELS`. A
 * phone's library holds 24 and 48 MP photos; WebKit draws nothing on a canvas above 16.7 MP (the
 * reading would find no text), and such a canvas with its copies exhausts a small phone's memory.
 */
export function photoSize(width: number, height: number): { width: number; height: number } {
  const s = Math.min(1, MAX_SIDE / Math.max(width, height, 1), Math.sqrt(MAX_PIXELS / Math.max(width * height, 1)));
  if (s >= 1) return { width, height };
  return { width: Math.max(1, Math.floor(width * s)), height: Math.max(1, Math.floor(height * s)) };
}

/**
 * The scale for Tesseract: up when the x-height (about half a text line) is under 20 px, down when
 * it is over 40 px (faster, no loss), never above ×3 or past `MAX_SIDE`. `null` line height: only
 * the size cap applies.
 */
export function scaleFor(width: number, height: number, lineHeightPx: number | null): number {
  let s = 1;
  if (lineHeightPx !== null && lineHeightPx > 0) {
    const xHeight = lineHeightPx / 2;
    if (xHeight < 20) s = Math.min(3, 20 / xHeight);
    else if (xHeight > 40) s = 40 / xHeight;
  }
  const side = Math.max(width, height) * s;
  if (side > MAX_SIDE) s *= MAX_SIDE / side;
  return Math.round(s * 1000) / 1000;
}

/** How a processed image relates to the photo: scaled by `scale`, then rotated by `rotateDeg`. */
export interface ProcessTransform {
  scale: number;
  rotateDeg: number;
  /** Size of the processed image. */
  width: number;
  height: number;
}

/** A box found on the processed image, back in the photo's pixels (its rotated bounding box). */
export function mapBox(box: OcrBox, t: ProcessTransform): OcrBox {
  const cx = (t.width - 1) / 2;
  const cy = (t.height - 1) / 2;
  const a = (-t.rotateDeg * Math.PI) / 180;
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const corners = [
    [box.x, box.y],
    [box.x + box.w, box.y],
    [box.x, box.y + box.h],
    [box.x + box.w, box.y + box.h],
  ].map(([x, y]) => {
    const dx = (x as number) - cx;
    const dy = (y as number) - cy;
    return [(cx + dx * cos - dy * sin) / t.scale, (cy + dx * sin + dy * cos) / t.scale] as const;
  });
  const xs = corners.map((c) => c[0]);
  const ys = corners.map((c) => c[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * The part of a camera frame under the on-screen frame guide, in the frame's own pixels. The video
 * fills its box with `object-fit: cover`; `guide` is in the same CSS pixels as `view`. The crop
 * keeps the sensor's full resolution (ADR-0009: never downscale the whole frame).
 */
export function guideCrop(
  frame: { width: number; height: number },
  view: { width: number; height: number },
  guide: OcrBox,
): { sx: number; sy: number; sw: number; sh: number } {
  const scale = Math.max(view.width / frame.width, view.height / frame.height);
  const offX = (frame.width * scale - view.width) / 2;
  const offY = (frame.height * scale - view.height) / 2;
  const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
  const sx = clamp((guide.x + offX) / scale, frame.width);
  const sy = clamp((guide.y + offY) / scale, frame.height);
  const ex = clamp((guide.x + guide.w + offX) / scale, frame.width);
  const ey = clamp((guide.y + guide.h + offY) / scale, frame.height);
  return { sx: Math.round(sx), sy: Math.round(sy), sw: Math.max(1, Math.round(ex - sx)), sh: Math.max(1, Math.round(ey - sy)) };
}
