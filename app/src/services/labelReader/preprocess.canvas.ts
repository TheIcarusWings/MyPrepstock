// SPDX-License-Identifier: GPL-3.0-only
// Canvas glue of the preprocessing (preprocess.ts holds the maths): the photo in, a grayscale,
// denoised, contrast-stretched, deskewed and (when the print is small) upscaled canvas out, plus
// the transform that maps the engine's boxes back onto the photo for the result screen.
import type { OcrBox } from '../../domain/labelRead';
import {
  autoContrast,
  estimateSkew,
  lineHeight,
  mapBox,
  median3,
  rotateGray,
  scaleFor,
  toGray,
  toRgba,
  type ProcessTransform,
} from './preprocess';

export interface Prepared {
  canvas: HTMLCanvasElement;
  transform: ProcessTransform;
  toPhoto(box: OcrBox): OcrBox;
}

function context(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2d context');
  return ctx;
}

/** Skews smaller than this are left alone (rotating costs sharpness). */
const MIN_SKEW_DEG = 0.3;

export function prepareForOcr(photo: HTMLCanvasElement): Prepared {
  const src = context(photo).getImageData(0, 0, photo.width, photo.height);
  const scale = scaleFor(photo.width, photo.height, lineHeight(toGray(src.data, photo.width, photo.height)));
  const width = Math.max(1, Math.round(photo.width * scale));
  const height = Math.max(1, Math.round(photo.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = context(canvas);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(photo, 0, 0, width, height);
  let gray = toGray(ctx.getImageData(0, 0, width, height).data, width, height);
  gray = autoContrast(median3(gray));
  const skew = estimateSkew(gray);
  const rotateDeg = Math.abs(skew) >= MIN_SKEW_DEG ? -skew : 0;
  if (rotateDeg !== 0) gray = rotateGray(gray, rotateDeg);
  ctx.putImageData(new ImageData(toRgba(gray) as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  const transform: ProcessTransform = { scale, rotateDeg, width, height };
  return { canvas, transform, toPhoto: (box) => mapBox(box, transform) };
}
