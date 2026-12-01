// SPDX-License-Identifier: GPL-3.0-only
// Third-party licence list (Settings > About, docs/architecture.md 19 T12): read from node_modules at
// build time, no network. It lists the packages the app ships, that is `dependencies` of package.json
// and what they depend on, recursively (not the build tools in devDependencies). The Vite plugin
// below turns the list into the virtual module `virtual:third-party-licenses`, a lazy chunk that only
// the About page loads.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Files the app serves that are not npm packages. */
const BUNDLED_EXTRAS = [
  {
    name: 'Inter (variable font: latin, latin-ext and cyrillic cuts)',
    version: '',
    license: 'OFL-1.1',
    url: 'https://github.com/rsms/inter',
  },
];

/**
 * The photographs: hero moments and tiles, goBag included (src/ui/illustrations/photo-assets,
 * docs/architecture.md 13.6), and the app icon (resources/, the tin stack). They are
 * generated third-party assets, not GPL: see NOTICE.txt in those folders. The link is the record of
 * the prompts.
 */
const GENERATED_PHOTOS = {
  name: 'Gear photographs (AI-generated with the Grok CLI image_gen tool, 25 Nov 2026)',
  version: '',
  license: 'Generated third-party asset, not GPL; commercial use under the tool\u2019s terms',
  url: 'https://github.com/TheIcarusWings/MyPrepstock/blob/main/docs/site/gear-originals/SOURCES.md',
};

/**
 * The label reader's language data (ADR-0009), downloaded from our own origin on first use; listed
 * while the app depends on tesseract.js. The npm packaging (@tesseract.js-data/*) is MIT; the data
 * itself is Apache-2.0 (NOTICE in dist/ocr/).
 */
const OCR_DATA = {
  name: 'Tesseract OCR language data (tessdata_best, integer models 4.0.0)',
  version: '',
  license: 'Apache-2.0',
  url: 'https://github.com/tesseract-ocr/tessdata_best',
};

/** Listed only while the app depends on `pdfmake`, whose `vfs_fonts` the inventory PDF embeds. */
const PDF_FONT = {
  name: 'Roboto (PDF sheet font, from pdfmake: latin and cyrillic cuts)',
  version: '',
  license: 'Apache-2.0',
  url: 'https://github.com/googlefonts/roboto',
};

/** Packages whose package.json names no licence but whose LICENSE file does (checked by hand). */
const LICENSE_FILE_OVERRIDES = { 'png-js': 'MIT' };

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf-8'));
  } catch {
    return null;
  }
}

/** The licence as an SPDX-like string, whatever shape the package.json uses. */
export function licenseOf(pkg, overrides = {}) {
  const one = (l) => (typeof l === 'string' ? l : l && typeof l.type === 'string' ? l.type : '');
  if (pkg.license) return one(pkg.license) || 'UNKNOWN';
  if (typeof pkg.name === 'string' && overrides[pkg.name]) return overrides[pkg.name];
  if (Array.isArray(pkg.licenses)) {
    const all = pkg.licenses.map(one).filter(Boolean);
    if (all.length > 0) return `(${all.join(' OR ')})`;
  }
  return 'UNKNOWN';
}

/** A browsable https URL for the package: its repository, else its homepage, else its npm page. */
export function urlOf(pkg) {
  const repo = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  if (typeof repo === 'string') {
    const cleaned = repo
      .replace(/^git\+/, '')
      .replace(/^git:\/\//, 'https://')
      .replace(/^ssh:\/\/git@/, 'https://')
      .replace(/^github:/, 'https://github.com/')
      .replace(/\.git$/, '');
    if (/^https:\/\//.test(cleaned)) return cleaned;
    if (/^[\w.-]+\/[\w.-]+$/.test(cleaned)) return `https://github.com/${cleaned}`;
  }
  if (typeof pkg.homepage === 'string' && /^https:\/\//.test(pkg.homepage)) return pkg.homepage;
  return `https://www.npmjs.com/package/${pkg.name}`;
}

/** Where `name` resolves from a package living in `fromDir`, by Node's lookup (nearest node_modules). */
function resolveDir(name, fromDir, stop) {
  let dir = fromDir;
  for (;;) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    if (dir === stop || dirname(dir) === dir) return null;
    dir = dirname(dir);
  }
}

/**
 * Every package the app ships: `[{ name, version, license, url }]`, sorted by name, one entry per
 * name and version. `appRoot` is the folder holding package.json and node_modules.
 */
export function collectLicenses(appRoot = root) {
  const app = readJson(join(appRoot, 'package.json'));
  if (!app) throw new Error(`licenses: no package.json in ${appRoot}`);
  const seen = new Map();
  const visit = (name, fromDir) => {
    const dir = resolveDir(name, fromDir, appRoot);
    if (!dir) return; // an optional dependency that is not installed on this platform
    const pkg = readJson(join(dir, 'package.json'));
    if (!pkg) return;
    const key = `${pkg.name}@${pkg.version}`;
    if (seen.has(key)) return;
    seen.set(key, {
      name: String(pkg.name),
      version: String(pkg.version),
      license: licenseOf(pkg, LICENSE_FILE_OVERRIDES),
      url: urlOf(pkg),
    });
    const next = { ...pkg.dependencies, ...pkg.optionalDependencies };
    for (const dep of Object.keys(next)) visit(dep, dir);
  };
  for (const dep of Object.keys(app.dependencies ?? {})) visit(dep, appRoot);
  const bundled = [...BUNDLED_EXTRAS, GENERATED_PHOTOS];
  const extras = [
    ...bundled,
    ...(app.dependencies?.pdfmake ? [PDF_FONT] : []),
    ...(app.dependencies?.['tesseract.js'] ? [OCR_DATA] : []),
  ];
  const list = [...seen.values(), ...extras];
  return list.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
}

export const LICENSES_MODULE = 'virtual:third-party-licenses';

/** Vite plugin: serves the list as `virtual:third-party-licenses` (default export, an array). */
export function thirdPartyLicenses() {
  const resolved = `\0${LICENSES_MODULE}`;
  return {
    name: 'mp-third-party-licenses',
    resolveId(id) {
      return id === LICENSES_MODULE ? resolved : undefined;
    },
    load(id) {
      if (id !== resolved) return undefined;
      return `export default ${JSON.stringify(collectLicenses())};`;
    },
  };
}
