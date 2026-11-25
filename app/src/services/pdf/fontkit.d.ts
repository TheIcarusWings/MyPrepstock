// SPDX-License-Identifier: GPL-3.0-only
// The one call render.test.ts makes on fontkit (pdfmake's own font engine).
declare module 'fontkit' {
  export interface Font {
    hasGlyphForCodePoint(codePoint: number): boolean;
  }
  export function create(buffer: Uint8Array): Font;
}
