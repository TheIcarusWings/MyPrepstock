// SPDX-License-Identifier: GPL-3.0-only
// A minimal PNG encoder and decoder for the icon, splash and store-screenshot scripts (T23). It
// handles what those scripts read and write: 8-bit truecolour, with or without alpha, not
// interlaced. No dependency: node:zlib only.
import { deflateSync, inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}

/**
 * Encodes RGBA pixels as a PNG. With `alpha: false` the alpha channel is dropped (App Store icons
 * and screenshots must not have one); the pixels are expected to be opaque already.
 * Each row uses whichever PNG filter leaves the smallest residue: flat artwork then deflates to
 * almost nothing, and photographs (the app icon) come out smaller too.
 */
export function encodePng({ width, height, data }, { alpha = true } = {}) {
  const channels = alpha ? 4 : 3;
  const stride = width * channels;
  const raw = Buffer.alloc((stride + 1) * height);
  let previous = Buffer.alloc(stride);
  const row = Buffer.alloc(stride);
  const candidates = Array.from({ length: 5 }, () => Buffer.alloc(stride));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const s = (y * width + x) * 4;
      const d = x * channels;
      row[d] = data[s];
      row[d + 1] = data[s + 1];
      row[d + 2] = data[s + 2];
      if (alpha) row[d + 3] = data[s + 3];
    }
    // Candidates: none, sub, up, average, Paeth (filter types 0 to 4).
    let best = 0;
    let bestSum = Infinity;
    for (let type = 0; type < 5; type++) {
      const out = candidates[type];
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const left = i >= channels ? row[i - channels] : 0;
        const above = previous[i];
        const corner = i >= channels ? previous[i - channels] : 0;
        const predicted =
          type === 1
            ? left
            : type === 2
              ? above
              : type === 3
                ? (left + above) >> 1
                : type === 4
                  ? paeth(left, above, corner)
                  : 0;
        const value = (row[i] - predicted) & 0xff;
        out[i] = value;
        sum += value < 128 ? value : 256 - value;
      }
      if (sum < bestSum) {
        bestSum = sum;
        best = type;
      }
    }
    const offset = y * (stride + 1);
    raw[offset] = best;
    candidates[best].copy(raw, offset + 1);
    previous = Buffer.from(row);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = alpha ? 6 : 2; // colour type: RGBA or RGB
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** Decodes an 8-bit RGB or RGBA PNG to `{ width, height, data (RGBA), hasAlpha }`. */
export function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  let width = 0;
  let height = 0;
  let colourType = 0;
  const parts = [];
  for (let at = 8; at < buffer.length;) {
    const length = buffer.readUInt32BE(at);
    const type = buffer.toString('ascii', at + 4, at + 8);
    const body = buffer.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      width = body.readUInt32BE(0);
      height = body.readUInt32BE(4);
      colourType = body[9];
      if (body[8] !== 8 || (colourType !== 2 && colourType !== 6) || body[12] !== 0) {
        throw new Error('unsupported PNG: only 8-bit RGB or RGBA, not interlaced');
      }
    } else if (type === 'IDAT') parts.push(body);
    at += 12 + length;
  }
  const channels = colourType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(parts));
  const data = Buffer.alloc(width * height * 4, 255);
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const row = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? row[i - channels] : 0;
      const b = previous[i];
      const c = i >= channels ? previous[i - channels] : 0;
      const add =
        filter === 1
          ? a
          : filter === 2
            ? b
            : filter === 3
              ? (a + b) >> 1
              : filter === 4
                ? paeth(a, b, c)
                : 0;
      row[i] = (row[i] + add) & 0xff;
    }
    for (let x = 0; x < width; x++) {
      const d = (y * width + x) * 4;
      row.copy(data, d, x * channels, x * channels + channels);
    }
    previous = row;
  }
  return { width, height, data, hasAlpha: colourType === 6 };
}

/** A `width` x `height` image filled with one opaque colour (`#RRGGBB`). */
export function solid(width, height, hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const data = Buffer.alloc(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  return { width, height, data };
}

/** Draws `sprite` over `target` (source-over) with its top-left corner at (left, top). */
export function blit(target, sprite, left, top) {
  for (let y = 0; y < sprite.height; y++) {
    for (let x = 0; x < sprite.width; x++) {
      const s = (y * sprite.width + x) * 4;
      const d = ((top + y) * target.width + left + x) * 4;
      const a = sprite.data[s + 3] / 255;
      if (a === 0) continue;
      for (let c = 0; c < 3; c++) {
        target.data[d + c] = Math.round(sprite.data[s + c] * a + target.data[d + c] * (1 - a));
      }
      target.data[d + 3] = Math.round(255 * (a + (target.data[d + 3] / 255) * (1 - a)));
    }
  }
  return target;
}
