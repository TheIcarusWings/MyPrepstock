// SPDX-License-Identifier: GPL-3.0-only
export interface Budgets {
  initialJsGzip: number;
  fonts: number;
  precache: number;
  desktopChunkGzip: number;
  ocrEngineGzip: number;
}
export const BUDGETS: Budgets;
export function desktopChunks(files: string[]): string[];
export function ocrEngineChunks(files: string[]): string[];
export function ocrEngineFiles(ocrDir: string): { worker: number; core: number };
export function initialScripts(html: string): string[];
export function precacheUrls(swSource: string): string[];
export function measure(distDir: string): {
  initialJsGzip: number;
  fonts: number;
  precache: number;
  precacheEntries: number;
  desktopChunkGzip: number;
  ocrEngineGzip: number;
};
export function check(
  distDir: string,
  budgets?: Budgets,
): { name: string; value: number; limit: number; ok: boolean }[];
