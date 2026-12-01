// SPDX-License-Identifier: GPL-3.0-only
// The on-device label reader's files (ADR-0009, docs/design/label-check.md §4.6): the tesseract.js
// worker, the LSTM-only core in its three builds (relaxed SIMD, SIMD, plain) and the
// `4.0.0_best_int` language data of the ten app languages. They are copied from node_modules into
// `dist/ocr/` at build time, served from our own origin (app.myprepstock.com for the PWA and, on
// first use, for the native apps), never from a CDN. They are left out of the PWA precache
// (vite.config.ts `globIgnores`) and out of the native binaries (scripts/strip-native-ocr.mjs).
//
// The virtual module `virtual:mp-ocr-assets` lists every file with its size, gzip size and SHA-256,
// so the app can show the download size first and check each file it downloads. Paths carry the
// versions: a native build keeps asking for the files it was built with.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';

export const OCR_MODULE = 'virtual:mp-ocr-assets';

/**
 * The reader's own lazy chunks (src/ui/components/LabelReader/ReadLabelSheet.tsx and its strings,
 * services/labelReader/ocrReader.ts, ocrEngine.ts, labelCamera.ts): kept out of the PWA precache
 * like the files under ocr/, and cached at run time with them (vite.config.ts). The service
 * worker's route matches the same names.
 */
export const OCR_CHUNK_GLOBS = [
  'assets/ReadLabelSheet-*',
  'assets/ocrReader-*',
  'assets/ocrEngine-*',
  'assets/labelCamera*',
  'assets/labelReader*',
];
const RESOLVED = `\0${OCR_MODULE}`;

/** Tesseract language codes, one per app language (en, pt-PT, es, fr, de, it, pl, ru, ja, zh-Hans). */
export const OCR_LANGS = ['eng', 'por', 'spa', 'fra', 'deu', 'ita', 'pol', 'rus', 'jpn', 'chi_sim'] as const;
export const CORE_VARIANTS = ['relaxedsimd', 'simd', 'plain'] as const;
const LANG_MODEL = '4.0.0_best_int';

export interface OcrFile {
  /** Path under `ocr/`. */
  path: string;
  bytes: number;
  /** Size as served with gzip (what the user downloads). */
  gz: number;
  sha256: string;
  /**
   * For a `.gz` file: its content unpacked. A host that sends `.gz` files with
   * `Content-Encoding: gzip` (vite preview does) has the browser unpack them on arrival; the reader
   * accepts either form (tesseract.js reads both).
   */
  raw?: { bytes: number; sha256: string };
}

export interface OcrAssets {
  /** tesseract.js and tesseract.js-core versions. */
  versions: { tesseract: string; core: string; model: string };
  worker: OcrFile;
  /** Per core build: the glue script and its `.wasm`. */
  cores: Record<(typeof CORE_VARIANTS)[number], [OcrFile, OcrFile]>;
  langs: Record<(typeof OCR_LANGS)[number], OcrFile>;
  /** Folder of the language data, under `ocr/`. */
  langDir: string;
  /** Folder of the engine, under `ocr/`. */
  engineDir: string;
}

interface Source {
  path: string;
  from: string;
}

const coreFile = (variant: (typeof CORE_VARIANTS)[number], ext: 'js' | 'wasm') =>
  `tesseract-core-${variant === 'plain' ? '' : `${variant}-`}lstm.${ext}`;

/** Every file to publish, with where it comes from in node_modules. */
export function ocrSources(appRoot: string): { sources: Source[]; versions: OcrAssets['versions']; engineDir: string; langDir: string } {
  const require = createRequire(join(appRoot, 'package.json'));
  const pkgDir = (name: string) => dirname(require.resolve(`${name}/package.json`));
  const tesseractDir = pkgDir('tesseract.js');
  const coreDir = dirname(createRequire(join(tesseractDir, 'package.json')).resolve('tesseract.js-core/package.json'));
  const version = (dir: string) => (JSON.parse(readFileSync(join(dir, 'package.json'), 'utf-8')) as { version: string }).version;
  const versions = { tesseract: version(tesseractDir), core: version(coreDir), model: LANG_MODEL };
  const engineDir = `engine-${versions.tesseract}-core-${versions.core}`;
  const langDir = `lang-${LANG_MODEL}`;
  const sources: Source[] = [{ path: `${engineDir}/worker.min.js`, from: join(tesseractDir, 'dist', 'worker.min.js') }];
  for (const variant of CORE_VARIANTS) {
    for (const ext of ['js', 'wasm'] as const) {
      sources.push({ path: `${engineDir}/${coreFile(variant, ext)}`, from: join(coreDir, coreFile(variant, ext)) });
    }
  }
  for (const lang of OCR_LANGS) {
    sources.push({
      path: `${langDir}/${lang}.traineddata.gz`,
      from: join(pkgDir(`@tesseract.js-data/${lang}`), LANG_MODEL, `${lang}.traineddata.gz`),
    });
  }
  for (const s of sources) if (!existsSync(s.from)) throw new Error(`ocr-assets: missing ${s.from}`);
  return { sources, versions, engineDir, langDir };
}

const sha = (data: Buffer) => createHash('sha256').update(data).digest('hex');

function describe(path: string, data: Buffer): OcrFile {
  if (path.endsWith('.gz')) {
    // The traineddata is already gzip: the server sends it as it is.
    const raw = gunzipSync(data);
    return { path, bytes: data.length, gz: data.length, sha256: sha(data), raw: { bytes: raw.length, sha256: sha(raw) } };
  }
  return { path, bytes: data.length, gz: gzipSync(data, { level: 9 }).length, sha256: sha(data) };
}

/** The manifest of `virtual:mp-ocr-assets`, from the files themselves. */
export function ocrManifest(appRoot: string): { assets: OcrAssets; files: Array<{ path: string; data: Buffer }> } {
  const { sources, versions, engineDir, langDir } = ocrSources(appRoot);
  const files = sources.map((s) => ({ path: s.path, data: readFileSync(s.from) }));
  const byPath = new Map(files.map((f) => [f.path, describe(f.path, f.data)]));
  const get = (path: string) => byPath.get(path) as OcrFile;
  const cores = Object.fromEntries(
    CORE_VARIANTS.map((v) => [v, [get(`${engineDir}/${coreFile(v, 'js')}`), get(`${engineDir}/${coreFile(v, 'wasm')}`)]]),
  ) as OcrAssets['cores'];
  const langs = Object.fromEntries(OCR_LANGS.map((l) => [l, get(`${langDir}/${l}.traineddata.gz`)])) as OcrAssets['langs'];
  return {
    assets: { versions, worker: get(`${engineDir}/worker.min.js`), cores, langs, langDir, engineDir },
    files,
  };
}

const NOTICE = (v: OcrAssets['versions']) => `MyPrepstock: files of the on-device label reader
==============================================================

These files are third-party software and data, redistributed unmodified under the Apache License,
Version 2.0 (LICENSE.txt in this folder). They are not covered by MyPrepstock's GPL-3.0-only licence.

- tesseract.js ${v.tesseract} (worker.min.js): Copyright 2016-2025 the tesseract.js contributors.
  https://github.com/naptha/tesseract.js — Apache-2.0
- tesseract.js-core ${v.core} (tesseract-core-*.js, *.wasm): Tesseract OCR and Leptonica compiled
  to WebAssembly. Tesseract: Copyright Google Inc. and the Tesseract contributors, Apache-2.0.
  Leptonica: Copyright Dan Bloomberg, BSD-2-Clause. https://github.com/naptha/tesseract.js-core
- Tesseract language data, tessdata_best (integer) ${v.model}, packaged as @tesseract.js-data/*:
  Copyright Google Inc. and the Tesseract contributors, Apache-2.0.
  https://github.com/tesseract-ocr/tessdata_best — https://github.com/naptha/tessdata
`;

export function ocrAssets(options: { appRoot: string }): Plugin {
  let manifest: ReturnType<typeof ocrManifest> | null = null;
  const get = () => (manifest ??= ocrManifest(options.appRoot));
  return {
    name: 'mp-ocr-assets',
    resolveId(id) {
      return id === OCR_MODULE ? RESOLVED : undefined;
    },
    load(id) {
      if (id !== RESOLVED) return undefined;
      return `export const OCR_ASSETS = ${JSON.stringify(get().assets)};`;
    },
    transform(code, id) {
      // tesseract.js falls back to jsDelivr for a path that is not given. The app always gives all
      // three, and this takes the fallback out of the bundle as well: a missing path then fails
      // instead of reaching a CDN (ADR-0009, as ADR-0003 for zxing).
      if (!/tesseract\.js[\\/]src[\\/]worker[\\/]browser[\\/]defaultOptions\.js$/.test(id.split('?')[0] ?? '')) return undefined;
      return { code: code.replace(/workerPath:\s*`https:\/\/cdn\.jsdelivr\.net\/npm\/[^`]*`/, "workerPath: ''"), map: null };
    },
    configureServer(server) {
      // `vite` (dev): serve the same paths straight from node_modules.
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0] ?? '';
        if (!path.startsWith('/ocr/')) return next();
        const file = get().files.find((f) => `/ocr/${f.path}` === path);
        if (!file) return next();
        res.setHeader('Content-Type', path.endsWith('.wasm') ? 'application/wasm' : path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
        res.end(file.data);
      });
    },
    generateBundle() {
      if (process.env['VITEST']) return;
      const { files, assets } = get();
      for (const f of files) this.emitFile({ type: 'asset', fileName: `ocr/${f.path}`, source: f.data });
      this.emitFile({ type: 'asset', fileName: 'ocr/NOTICE.txt', source: NOTICE(assets.versions) });
      const require = createRequire(join(options.appRoot, 'package.json'));
      const licence = readFileSync(join(dirname(require.resolve('tesseract.js-core/package.json')), 'LICENSE'));
      this.emitFile({ type: 'asset', fileName: 'ocr/LICENSE.txt', source: licence });
    },
  };
}
