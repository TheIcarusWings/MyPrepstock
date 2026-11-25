// SPDX-License-Identifier: GPL-3.0-only
// The only file that names pdfmake. It is imported dynamically (service.ts), so pdfmake and its
// fonts form one lazy chunk (docs/architecture.md 10.6 rule 9, 18.1), precached for offline use.
//
// Fonts: pdfmake's own Roboto Regular and Medium (the bold of the sheet), cut by `fonts/NOTICE.txt`'s
// recipe.
// - Latin cut (Basic Latin, Latin-1, Latin Extended-A, punctuation): English, Portuguese and the
//   other Latin-script languages, Polish included. Inlined in the chunk (about 80 KB).
// - Latin + Cyrillic cut: only for a Russian sheet. It is a language-pack file of `ru`
//   (assets/i18n/ru/, scripts/language-packs.ts), so it is neither in this chunk nor in the precache;
//   it is fetched, or read from the language cache, the first time a Russian sheet is made.
// Japanese and Chinese sheets are not made here: they print as HTML (printHtml.ts).
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.
import pdfMake from 'pdfmake/build/pdfmake';
import type { TDocumentDefinitions } from 'pdfmake/interfaces';
import { fetchLanguageFile, packFiles } from '../../i18n/packs';
import medium from './fonts/Roboto-Medium-latin.ttf?inline';
import regular from './fonts/Roboto-Regular-latin.ttf?inline';

export interface RenderOptions {
  /** A Russian sheet: draw with the Cyrillic cut. */
  cyrillic?: boolean;
  /** Tests: read a font file of `fonts/` by name instead of fetching the language-pack copy. */
  readFont?: (fileName: string) => Promise<Uint8Array>;
}

/** `data:font/ttf;base64,AAEA...` as the bare base64 pdfmake's virtual file system holds. */
const base64 = (dataUri: string) => dataUri.slice(dataUri.indexOf(',') + 1);

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

const CYRILLIC = ['Roboto-Regular-cyrillic.ttf', 'Roboto-Medium-cyrillic.ttf'] as const;
let latinReady = false;
let cyrillicReady = false;

async function cyrillicFont(
  name: (typeof CYRILLIC)[number],
  readFont: RenderOptions['readFont'],
): Promise<string> {
  if (readFont) return bytesToBase64(await readFont(name));
  const stem = name.slice(0, -'.ttf'.length);
  const url = (await packFiles('ru')).find((u) => u.includes(stem));
  if (!url) throw new Error(`${name} is not in this build`);
  const response = await fetchLanguageFile(url);
  return bytesToBase64(new Uint8Array(await response.arrayBuffer()));
}

async function pdf(definition: TDocumentDefinitions, options: RenderOptions = {}) {
  if (!latinReady) {
    pdfMake.addVirtualFileSystem({
      'Roboto-Regular.ttf': base64(regular),
      'Roboto-Medium.ttf': base64(medium),
    });
    latinReady = true;
  }
  let cyrillic = options.cyrillic === true;
  if (cyrillic && !cyrillicReady) {
    try {
      const [cyrRegular, cyrMedium] = await Promise.all(
        CYRILLIC.map((name) => cyrillicFont(name, options.readFont)),
      );
      pdfMake.addVirtualFileSystem({
        [CYRILLIC[0]]: cyrRegular ?? '',
        [CYRILLIC[1]]: cyrMedium ?? '',
      });
      cyrillicReady = true;
    } catch {
      // Offline before the file was ever cached: a sheet with Latin glyphs beats no sheet.
      cyrillic = false;
    }
  }
  const [normal, bold] = cyrillic
    ? CYRILLIC
    : (['Roboto-Regular.ttf', 'Roboto-Medium.ttf'] as const);
  pdfMake.setFonts({
    Roboto: { normal, bold, italics: normal, bolditalics: bold },
  });
  return pdfMake.createPdf(definition);
}

export async function renderPdf(
  definition: TDocumentDefinitions,
  options?: RenderOptions,
): Promise<Blob> {
  return (await pdf(definition, options)).getBlob();
}

/** The bytes of the same document (tests: page count, text). */
export async function renderPdfBytes(
  definition: TDocumentDefinitions,
  options?: RenderOptions,
): Promise<Uint8Array> {
  return (await pdf(definition, options)).getBuffer();
}
