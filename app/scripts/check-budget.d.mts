// SPDX-License-Identifier: GPL-3.0-only
export const BUDGETS: { initialJsGzip: number; fonts: number; precache: number };
export function initialScripts(html: string): string[];
export function precacheUrls(swSource: string): string[];
export function measure(distDir: string): {
  initialJsGzip: number;
  fonts: number;
  precache: number;
  precacheEntries: number;
};
export function check(
  distDir: string,
  budgets?: { initialJsGzip: number; fonts: number; precache: number },
): { name: string; value: number; limit: number; ok: boolean }[];
