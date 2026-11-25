// SPDX-License-Identifier: GPL-3.0-only
// The only file that names pdfmake. It is imported dynamically (service.ts), so pdfmake and its
// fonts form one lazy chunk (docs/architecture.md 10.6 rule 9, 18.1), precached for offline use.
//
// Fonts: pdfmake's own Roboto Regular and Medium (the bold of the sheet), cut to the Latin
// characters by `fonts/NOTICE.txt`'s recipe (Basic Latin, Latin-1, Latin Extended-A, punctuation).
// That covers Portuguese and English and keeps the chunk under the 4 MB precache budget (the full
// `vfs_fonts` is 855 KB of base64, these two are about 80 KB). They are inlined in the chunk:
// nothing is fetched at run time.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import pdfMake from 'pdfmake/build/pdfmake';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import medium from './fonts/Roboto-Medium-latin.ttf?inline';
import regular from './fonts/Roboto-Regular-latin.ttf?inline';

/** `data:font/ttf;base64,AAEA...` as the bare base64 pdfmake's virtual file system holds. */
const base64 = (dataUri: string) => dataUri.slice(dataUri.indexOf(',') + 1);

let ready = false;

function pdf(definition: TDocumentDefinitions) {
  if (!ready) {
    pdfMake.addVirtualFileSystem({
      'Roboto-Regular.ttf': base64(regular),
      'Roboto-Medium.ttf': base64(medium),
    });
    pdfMake.setFonts({
      Roboto: {
        normal: 'Roboto-Regular.ttf',
        bold: 'Roboto-Medium.ttf',
        italics: 'Roboto-Regular.ttf',
        bolditalics: 'Roboto-Medium.ttf',
      },
    });
    ready = true;
  }
  return pdfMake.createPdf(definition);
}

export function renderPdf(definition: TDocumentDefinitions): Promise<Blob> {
  return pdf(definition).getBlob();
}

/** The bytes of the same document (tests: page count, text). */
export function renderPdfBytes(definition: TDocumentDefinitions): Promise<Uint8Array> {
  return pdf(definition).getBuffer();
}
