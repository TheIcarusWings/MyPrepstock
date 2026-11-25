// SPDX-License-Identifier: GPL-3.0-only
// Types for the browser build of pdfmake that render.ts imports (the package's own types describe
// the `pdfmake` entry only).
declare module 'pdfmake/build/pdfmake' {
  import type { TDocumentDefinitions, TFontDictionary } from 'pdfmake/interfaces';
  interface CreatedPdf {
    getBlob(): Promise<Blob>;
    getBuffer(): Promise<Uint8Array>;
  }
  const pdfMake: {
    addVirtualFileSystem(vfs: Record<string, string>): void;
    setFonts(fonts: TFontDictionary): void;
    createPdf(definition: TDocumentDefinitions): CreatedPdf;
  };
  export default pdfMake;
}
