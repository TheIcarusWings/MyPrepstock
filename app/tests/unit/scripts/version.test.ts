// SPDX-License-Identifier: GPL-3.0-only
// Version script (scripts/version.mjs, docs/architecture.md 19 T26): the versionCode formula, its
// limits, the tag check, and that the committed native projects match package.json.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  MAX_VERSION_CODE,
  PATHS,
  checkIncreasing,
  checkSync,
  checkTag,
  parseVersion,
  readGradleVersion,
  readXcodeVersions,
  setGradleVersion,
  setXcodeVersion,
  tagVersion,
  versionCode,
} from '../../../scripts/version.mjs';

const read = (path: string) => readFileSync(path, 'utf-8');

describe('versionCode = major × 10000 + minor × 100 + patch', () => {
  it.each([
    ['0.0.1', 1],
    ['0.1.0', 100],
    ['0.1.2', 102],
    ['1.0.0', 10000],
    ['1.2.3', 10203],
    ['1.10.0', 11000],
    ['2.0.0', 20000],
    ['12.34.56', 123456],
  ])('%s → %i', (version, code) => {
    expect(versionCode(version)).toBe(code);
  });

  it('accepts the largest minor and patch (99) without colliding with the next major', () => {
    expect(versionCode('1.99.99')).toBe(19999);
    expect(versionCode('1.99.99')).toBeLessThan(versionCode('2.0.0'));
    expect(versionCode('1.0.99')).toBeLessThan(versionCode('1.1.0'));
  });

  it('refuses minor or patch above 99 (they would collide: 1.0.100 = 1.1.0)', () => {
    expect(() => versionCode('1.0.100')).toThrow(/patch 100 is above 99/);
    expect(() => versionCode('1.100.0')).toThrow(/minor 100 is above 99/);
  });

  it('refuses 0.0.0 (Android needs a versionCode of 1 or more)', () => {
    expect(() => versionCode('0.0.0')).toThrow(/versionCode 0/);
  });

  it("refuses a code above Android's limit", () => {
    expect(versionCode('210000.0.0')).toBe(MAX_VERSION_CODE);
    expect(() => versionCode('210000.0.1')).toThrow(/above/);
  });

  it('is strictly increasing in semver order', () => {
    const ordered = ['0.0.1', '0.0.99', '0.1.0', '0.99.99', '1.0.0', '1.0.1', '1.1.0', '10.0.0'];
    const codes = ordered.map(versionCode);
    for (let i = 1; i < codes.length; i++) expect(codes[i]).toBeGreaterThan(codes[i - 1]!);
  });

  it.each(['1.2', '1.2.3.4', 'v1.2.3', '1.2.3-beta.1', '1.2.3+build', '01.2.3', '1.02.3', '', 'x'])(
    'refuses the malformed version %j',
    (version) => {
      expect(() => parseVersion(version)).toThrow(/not X\.Y\.Z/);
    },
  );
});

describe('release tags', () => {
  it('reads vX.Y.Z only', () => {
    expect(tagVersion('v1.2.3')).toBe('1.2.3');
    expect(tagVersion('1.2.3')).toBeNull();
    expect(tagVersion('v1.2')).toBeNull();
    expect(tagVersion('v1.2.3-rc1')).toBeNull();
    expect(tagVersion('refs/tags/v1.2.3')).toBeNull();
  });

  it('fails when the tag does not match package.json', () => {
    expect(checkTag('v0.1.0', '0.1.0')).toEqual([]);
    expect(checkTag('v0.1.1', '0.1.0')).toEqual([
      'tag "v0.1.1" does not match package.json version 0.1.0',
    ]);
    expect(checkTag('main', '0.1.0')[0]).toMatch(/not a release tag/);
  });

  it('requires the versionCode to be above every other release tag', () => {
    expect(checkIncreasing('1.2.0', ['v1.0.0', 'v1.1.9', 'v1.2.0', 'not-a-tag'])).toEqual([]);
    expect(checkIncreasing('1.2.0', ['v1.3.0'])).toEqual([
      'tag v1.3.0 has versionCode 10300, not below 10200',
    ]);
    // Malformed versions in old tags are ignored rather than crashing the check.
    expect(checkIncreasing('1.2.0', ['v1.0.100'])).toEqual([]);
  });
});

const GRADLE = `android {
    defaultConfig {
        applicationId "com.myprepstock.app"
        versionCode 1
        versionName "1.0"
    }
}
`;
const XCODE = `
		buildSettings = {
			CURRENT_PROJECT_VERSION = 1;
			MARKETING_VERSION = 1.0;
		};
		buildSettings = {
			CURRENT_PROJECT_VERSION = 1;
			MARKETING_VERSION = 1.0;
		};
`;

describe('native project files', () => {
  it('sets versionName and versionCode in build.gradle', () => {
    const out = setGradleVersion(GRADLE, '1.2.3');
    expect(readGradleVersion(out)).toEqual({ name: '1.2.3', code: 10203 });
    expect(out).toContain('applicationId "com.myprepstock.app"');
    expect(setGradleVersion(out, '1.2.3')).toBe(out);
  });

  it('sets MARKETING_VERSION and CURRENT_PROJECT_VERSION in every Xcode configuration', () => {
    const out = setXcodeVersion(XCODE, '1.2.3');
    expect(readXcodeVersions(out)).toEqual({
      names: ['1.2.3', '1.2.3'],
      codes: ['10203', '10203'],
    });
    // Twice in a row (global regular expressions keep no state between calls).
    expect(setXcodeVersion(setXcodeVersion(XCODE, '2.0.0'), '1.2.3')).toBe(out);
  });

  it('refuses files without version fields', () => {
    expect(() => setGradleVersion('android {}', '1.0.0')).toThrow(/versionCode/);
    expect(() => setXcodeVersion('{}', '1.0.0')).toThrow(/MARKETING_VERSION/);
  });

  it('reports every field that is out of sync', () => {
    expect(checkSync('1.2.3', GRADLE, XCODE)).toHaveLength(4);
    expect(checkSync('1.2.3', setGradleVersion(GRADLE, '1.2.3'), XCODE)).toHaveLength(2);
  });

  it('the committed Android and iOS projects match app/package.json', () => {
    const { version } = JSON.parse(read(PATHS.packageJson)) as { version: string };
    expect(checkSync(version, read(PATHS.gradle), read(PATHS.xcodeProject))).toEqual([]);
  });
});

describe('release signing in build.gradle', () => {
  const gradle = read(PATHS.gradle);

  it('reads the signing values from environment variables only', () => {
    for (const name of [
      'ANDROID_KEYSTORE_FILE',
      'ANDROID_KEYSTORE_PASSWORD',
      'ANDROID_KEY_ALIAS',
      'ANDROID_KEY_PASSWORD',
    ]) {
      expect(gradle).toContain(`System.getenv('${name}')`);
    }
    expect(gradle).not.toMatch(/\.(jks|keystore)['"]/);
    expect(gradle).not.toMatch(/(storePassword|keyPassword|keyAlias)\s+['"]/);
  });

  it('uses the release signing config only when every variable is present', () => {
    expect(gradle).toMatch(/if \(releaseSigningReady\) \{\s*release \{/);
    expect(gradle).toMatch(/if \(releaseSigningReady\) \{\s*signingConfig signingConfigs\.release/);
  });
});
