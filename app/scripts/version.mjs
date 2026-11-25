// SPDX-License-Identifier: GPL-3.0-only
// App version from app/package.json into the native projects (docs/architecture.md 19 T26).
//
//   versionName / CFBundleShortVersionString = package.json "version" (X.Y.Z)
//   versionCode / CFBundleVersion            = major * 10000 + minor * 100 + patch
//
// Usage (from app/):
//   node scripts/version.mjs apply                 write the version into build.gradle and the
//                                                  Xcode project (run after bumping package.json)
//   node scripts/version.mjs check                 exit 1 if the native projects are out of sync
//   node scripts/version.mjs check --tag v1.2.3    ... or if the tag is not v<package.json version>
//   node scripts/version.mjs check --tag v1.2.3 --increasing
//                                                  ... or if another v*.*.* git tag has the same or
//                                                  a higher versionCode (Zapstore refuses downgrades)
//   node scripts/version.mjs print                 print `version=…` and `code=…` lines
//                                                  (append to $GITHUB_OUTPUT in CI)
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// A string path, not `new URL(...)`: under vitest's jsdom the global URL is not Node's.
const APP_DIR = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PATHS = {
  packageJson: join(APP_DIR, 'package.json'),
  gradle: join(APP_DIR, 'android', 'app', 'build.gradle'),
  xcodeProject: join(APP_DIR, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'),
};

/** Android's ceiling for versionCode (Play and the platform both refuse anything larger). */
export const MAX_VERSION_CODE = 2_100_000_000;

/** `X.Y.Z` with no prerelease or build suffix; minor and patch at most 99. */
export function parseVersion(version) {
  const m = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.exec(String(version));
  if (!m) throw new Error(`version "${version}" is not X.Y.Z (no prefix, suffix or leading zeros)`);
  const [major, minor, patch] = [m[1], m[2], m[3]].map(Number);
  if (minor > 99) throw new Error(`minor ${minor} is above 99: the versionCode would collide`);
  if (patch > 99) throw new Error(`patch ${patch} is above 99: the versionCode would collide`);
  return { major, minor, patch };
}

/** versionCode = major * 10000 + minor * 100 + patch; must be 1 or more and within Android's limit. */
export function versionCode(version) {
  const { major, minor, patch } = parseVersion(version);
  const code = major * 10000 + minor * 100 + patch;
  if (code < 1)
    throw new Error(`version "${version}" gives versionCode 0; Android needs 1 or more`);
  if (code > MAX_VERSION_CODE) throw new Error(`versionCode ${code} is above ${MAX_VERSION_CODE}`);
  return code;
}

/** The version a release tag names (`v1.2.3` → `1.2.3`), or null if it is not a release tag. */
export function tagVersion(tag) {
  const m = /^v(\d+\.\d+\.\d+)$/.exec(String(tag));
  return m ? m[1] : null;
}

/** Problems with a release tag for this package.json version; empty when it matches. */
export function checkTag(tag, version) {
  const v = tagVersion(tag);
  if (v === null) return [`tag "${tag}" is not a release tag vX.Y.Z`];
  if (v !== version) return [`tag "${tag}" does not match package.json version ${version}`];
  return [];
}

/**
 * Problems if `version`'s versionCode is not above every other release tag's. Tags that are not
 * vX.Y.Z, or not valid versions, are ignored; the tag of this release itself is skipped.
 */
export function checkIncreasing(version, tags) {
  const code = versionCode(version);
  const problems = [];
  for (const tag of tags) {
    const v = tagVersion(tag);
    if (v === null || v === version) continue;
    let other;
    try {
      other = versionCode(v);
    } catch {
      continue;
    }
    if (other >= code) problems.push(`tag ${tag} has versionCode ${other}, not below ${code}`);
  }
  return problems;
}

const GRADLE_CODE = /^(\s*versionCode\s+)\d+\s*$/m;
const GRADLE_NAME = /^(\s*versionName\s+)"[^"]*"\s*$/m;

/** build.gradle text with versionCode and versionName set. */
export function setGradleVersion(text, version) {
  if (!GRADLE_CODE.test(text) || !GRADLE_NAME.test(text))
    throw new Error('build.gradle has no `versionCode <n>` / `versionName "<x>"` lines');
  return text
    .replace(GRADLE_CODE, `$1${versionCode(version)}`)
    .replace(GRADLE_NAME, `$1"${version}"`);
}

/** versionName and versionCode read from build.gradle. */
export function readGradleVersion(text) {
  const code = /^\s*versionCode\s+(\d+)\s*$/m.exec(text);
  const name = /^\s*versionName\s+"([^"]*)"\s*$/m.exec(text);
  return { name: name?.[1] ?? null, code: code ? Number(code[1]) : null };
}

// Info.plist reads CFBundleShortVersionString from $(MARKETING_VERSION) and CFBundleVersion from
// $(CURRENT_PROJECT_VERSION); both build configurations (Debug, Release) carry them.
const XC_MARKETING = /(\bMARKETING_VERSION = )[^;]*;/g;
const XC_BUILD = /(\bCURRENT_PROJECT_VERSION = )[^;]*;/g;

/** project.pbxproj text with MARKETING_VERSION and CURRENT_PROJECT_VERSION set everywhere. */
export function setXcodeVersion(text, version) {
  if (!/\bMARKETING_VERSION = /.test(text) || !/\bCURRENT_PROJECT_VERSION = /.test(text))
    throw new Error('project.pbxproj has no MARKETING_VERSION / CURRENT_PROJECT_VERSION');
  return text
    .replace(XC_MARKETING, `$1${version};`)
    .replace(XC_BUILD, `$1${versionCode(version)};`);
}

/** Every MARKETING_VERSION and CURRENT_PROJECT_VERSION value in project.pbxproj. */
export function readXcodeVersions(text) {
  return {
    names: [...text.matchAll(/\bMARKETING_VERSION = ([^;]*);/g)].map((m) => m[1]),
    codes: [...text.matchAll(/\bCURRENT_PROJECT_VERSION = ([^;]*);/g)].map((m) => m[1]),
  };
}

/** Problems if the native project texts do not carry `version`; empty when in sync. */
export function checkSync(version, gradleText, xcodeText) {
  const code = versionCode(version);
  const problems = [];
  const g = readGradleVersion(gradleText);
  if (g.name !== version)
    problems.push(`build.gradle versionName is ${g.name}, expected ${version}`);
  if (g.code !== code) problems.push(`build.gradle versionCode is ${g.code}, expected ${code}`);
  const x = readXcodeVersions(xcodeText);
  if (x.names.length === 0 || x.names.some((n) => n !== version))
    problems.push(`Xcode MARKETING_VERSION is ${x.names.join(', ')}, expected ${version}`);
  if (x.codes.length === 0 || x.codes.some((c) => c !== String(code)))
    problems.push(`Xcode CURRENT_PROJECT_VERSION is ${x.codes.join(', ')}, expected ${code}`);
  return problems;
}

function gitReleaseTags() {
  const run = spawnSync('git', ['tag', '--list', 'v*.*.*'], { encoding: 'utf-8' });
  if (run.status !== 0) throw new Error(`git tag failed: ${run.stderr}`);
  return run.stdout.split('\n').filter(Boolean);
}

function main(argv) {
  const [command] = argv;
  const read = (p) => readFileSync(p, 'utf-8');
  const version = JSON.parse(read(PATHS.packageJson)).version;
  const code = versionCode(version);

  if (command === 'apply') {
    writeFileSync(PATHS.gradle, setGradleVersion(read(PATHS.gradle), version));
    writeFileSync(PATHS.xcodeProject, setXcodeVersion(read(PATHS.xcodeProject), version));
    console.log(`Set version ${version} (code ${code}) in build.gradle and the Xcode project.`);
    return 0;
  }
  if (command === 'print') {
    console.log(`version=${version}\ncode=${code}`);
    return 0;
  }
  if (command === 'check') {
    const problems = checkSync(version, read(PATHS.gradle), read(PATHS.xcodeProject));
    const i = argv.indexOf('--tag');
    if (i >= 0) {
      const tag = argv[i + 1] ?? '';
      problems.push(...checkTag(tag, version));
      if (argv.includes('--increasing'))
        problems.push(...checkIncreasing(version, gitReleaseTags()));
    }
    if (problems.length > 0) {
      for (const p of problems) console.error(`version check: ${p}`);
      console.error('Bump app/package.json, then run `node scripts/version.mjs apply`.');
      return 1;
    }
    console.log(`Version ${version} (code ${code}) is consistent.`);
    return 0;
  }
  console.error(
    'usage: node scripts/version.mjs apply | check [--tag vX.Y.Z [--increasing]] | print',
  );
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    console.error(`version: ${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  }
}
