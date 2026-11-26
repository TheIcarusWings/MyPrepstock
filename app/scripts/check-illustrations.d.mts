// SPDX-License-Identifier: GPL-3.0-only
export const LIMITS: { file: number; total: number };
export const SVGO_CONFIG: { multipass: boolean; plugins: string[] };
export function svgProblems(source: string): string[];
export function checkIllustrations(
  dir: string,
  limits?: { file: number; total: number },
): {
  errors: string[];
  count: number;
  total: number;
  largest: { name: string; size: number } | null;
};
export const PHOTO_LIMITS: { file: number; total: number };
export function webpSize(buf: Buffer): { width: number; height: number } | null;
export function checkPhotos(
  dir: string,
  limits?: { file: number; total: number },
): {
  errors: string[];
  count: number;
  photos: number;
  total: number;
  largest: { name: string; size: number } | null;
};
