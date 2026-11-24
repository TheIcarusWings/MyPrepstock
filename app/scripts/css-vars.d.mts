// SPDX-License-Identifier: GPL-3.0-only
export type CssDecls = Record<string, string>;
export interface CssBlock {
  media: string;
  selector: string;
  decls: CssDecls;
}
export function stripComments(css: string): string;
export function parseBlocks(css: string): CssBlock[];
export function findBlock(
  blocks: CssBlock[],
  selector: string,
  media?: string,
): CssDecls | undefined;
export function customProps(decls: CssDecls): CssDecls;
