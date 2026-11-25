// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// The third-party licence list of Settings > About (scripts/licenses.mjs): built from node_modules,
// production dependencies and what they depend on, with no network.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  LICENSES_MODULE,
  collectLicenses,
  licenseOf,
  thirdPartyLicenses,
  urlOf,
} from '../../../scripts/licenses.mjs';

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function fixture(
  app: Record<string, unknown>,
  packages: Record<string, Record<string, unknown>>,
): string {
  const root = mkdtempSync(join(tmpdir(), 'mp-licenses-'));
  made.push(root);
  writeFileSync(join(root, 'package.json'), JSON.stringify(app));
  for (const [path, pkg] of Object.entries(packages)) {
    const dir = join(root, path);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg));
  }
  return root;
}

describe('licenseOf and urlOf', () => {
  it('reads the licence in every shape package.json uses', () => {
    expect(licenseOf({ license: 'MIT' })).toBe('MIT');
    expect(licenseOf({ license: { type: 'ISC' } })).toBe('ISC');
    expect(licenseOf({ licenses: [{ type: 'MIT' }, { type: 'Apache-2.0' }] })).toBe(
      '(MIT OR Apache-2.0)',
    );
    expect(licenseOf({})).toBe('UNKNOWN');
  });

  it('turns a repository into a browsable https link', () => {
    expect(urlOf({ name: 'a', repository: 'git+https://github.com/x/y.git' })).toBe(
      'https://github.com/x/y',
    );
    expect(urlOf({ name: 'a', repository: { url: 'git://github.com/x/y.git' } })).toBe(
      'https://github.com/x/y',
    );
    expect(urlOf({ name: 'a', repository: 'x/y' })).toBe('https://github.com/x/y');
    expect(urlOf({ name: 'a', homepage: 'https://a.example' })).toBe('https://a.example');
    expect(urlOf({ name: '@s/a' })).toBe('https://www.npmjs.com/package/@s/a');
  });
});

describe('collectLicenses', () => {
  it('follows dependencies, skips devDependencies and lists each name and version once', () => {
    const root = fixture(
      { name: 'app', dependencies: { a: '1', b: '1' }, devDependencies: { tool: '1' } },
      {
        'node_modules/a': {
          name: 'a',
          version: '1.0.0',
          license: 'MIT',
          dependencies: { shared: '1' },
        },
        'node_modules/b': {
          name: 'b',
          version: '2.0.0',
          license: 'ISC',
          dependencies: { shared: '1' },
        },
        'node_modules/shared': { name: 'shared', version: '1.1.0', license: 'MIT' },
        'node_modules/tool': { name: 'tool', version: '9.0.0', license: 'GPL-3.0' },
        // a nested copy of a different version, as npm installs on conflicts
        'node_modules/b/node_modules/shared': {
          name: 'shared',
          version: '0.9.0',
          license: 'BSD-3-Clause',
        },
      },
    );
    const list = collectLicenses(root).filter(
      (e) => !e.name.startsWith('Inter') && !e.name.startsWith('Gear photographs'),
    );
    expect(list.map((e) => `${e.name}@${e.version}`)).toEqual([
      'a@1.0.0',
      'b@2.0.0',
      'shared@0.9.0',
      'shared@1.1.0',
    ]);
    expect(list.find((e) => e.name === 'tool')).toBeUndefined();
    expect(list[0]).toMatchObject({ license: 'MIT', url: 'https://www.npmjs.com/package/a' });
  });

  it('ignores an optional dependency that is not installed', () => {
    const root = fixture(
      { name: 'app', dependencies: { a: '1' } },
      {
        'node_modules/a': {
          name: 'a',
          version: '1.0.0',
          license: 'MIT',
          optionalDependencies: { missing: '1' },
        },
      },
    );
    expect(collectLicenses(root).map((e) => e.name)).toContain('a');
  });

  it('lists the real app: the runtime libraries and the bundled font, nothing from devDependencies', () => {
    const list = collectLicenses();
    const names = list.map((e) => e.name);
    for (const expected of [
      'react',
      'dexie',
      'i18next',
      '@ionic/react',
      'zxing-wasm',
      'Inter (variable font: latin, latin-ext and cyrillic cuts)',
      'Gear photographs (AI-generated with the Grok CLI image_gen tool, 25 Nov 2026)',
    ]) {
      expect(names).toContain(expected);
    }
    expect(names).not.toContain('vitest');
    expect(names).not.toContain('eslint');
    expect(list.every((e) => e.license !== '' && e.url.startsWith('https://'))).toBe(true);
    expect(list.every((e) => e.license !== 'UNKNOWN')).toBe(true);
    expect([...names].sort((a, b) => a.localeCompare(b))).toEqual(names);
  });
});

describe('thirdPartyLicenses plugin', () => {
  it('serves the list as a virtual module', () => {
    const plugin = thirdPartyLicenses();
    const resolved = plugin.resolveId(LICENSES_MODULE);
    expect(resolved).toBe(`\0${LICENSES_MODULE}`);
    const code = plugin.load(`\0${LICENSES_MODULE}`) as string;
    expect(code.startsWith('export default [')).toBe(true);
    expect(JSON.parse(code.slice('export default '.length, -1))).toEqual(collectLicenses());
    expect(plugin.load('other')).toBeUndefined();
  });
});
