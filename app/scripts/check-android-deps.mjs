// SPDX-License-Identifier: GPL-3.0-only
// No-Google check for the Android build (CLAUDE.md hard rules; docs/architecture.md 19 T3, 10.3.6,
// 10.4). Exits 1 when:
//   1. `./gradlew :app:dependencies --configuration releaseRuntimeClasspath` lists any artifact
//      from a forbidden group (Play Services, Firebase, ML Kit, Play Billing, Play Core, install
//      referrer, data transport, ODML), or a local library folder (app/libs, the Cordova plugins'
//      libs) contains any file;
//   2. a merged AndroidManifest.xml declares an exact-alarm permission, references Play Services
//      / Firebase, or lacks the backup attributes of section 10.4.
//
// Usage (from app/, after `npx cap sync android`):
//   node scripts/check-android-deps.mjs                    dependencies + merged manifests
//   node scripts/check-android-deps.mjs --init-script f    pass a Gradle init script (negative test)
//   node scripts/check-android-deps.mjs --expect-failure   exit 0 only if the check FAILS
// The manifest step runs `:app:processReleaseMainManifest` and also checks every merged manifest
// already built (e.g. the debug one from `assembleDebug`).
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Maven group prefixes that must never reach the Android runtime classpath. */
export const FORBIDDEN_GROUPS = [
  'com.google.android.gms',
  'com.google.firebase',
  'com.google.mlkit',
  'com.android.billingclient',
  // Play Core, in-app review, Play Integrity, install referrer, Firebase's transport, on-device ML.
  'com.google.android.play',
  'com.android.installreferrer',
  'com.google.android.datatransport',
  'com.google.android.odml',
];

/**
 * Folders whose local `.jar` / `.aar` files (`fileTree('libs')`, `flatDir`) never appear in the
 * dependency report. They must stay empty: a binary there could carry anything.
 */
export const LOCAL_LIBRARY_DIRS = [
  'app/libs',
  'capacitor-cordova-android-plugins/libs',
  // The plugins' own `fileTree('libs')` (relative to app/android).
  '../node_modules/@capacitor/file-transfer/android/libs',
];

/**
 * What the release classpath must contain: the label reader's downloads go through
 * `@capacitor/file-transfer` (ADR-0009), whose native library is checked with the rest.
 */
export const REQUIRED_DEPENDENCIES = ['project :capacitor-file-transfer', 'io.ionic.libs:ionfiletransfer-android'];

/** Required entries missing from a `gradle dependencies` report. */
export function findMissingDependencies(report, required = REQUIRED_DEPENDENCIES) {
  return required.filter((r) => !report.includes(r));
}

/** Files in the local library folders of an Android project (relative paths); empty = pass. */
export function findLocalLibraries(androidDir, dirs = LOCAL_LIBRARY_DIRS) {
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else found.push(relative(androidDir, full));
    }
  };
  for (const d of dirs) {
    const dir = join(androidDir, d);
    if (existsSync(dir)) walk(dir);
  }
  return found.sort();
}

export const FORBIDDEN_PERMISSIONS = [
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
];

export const REQUIRED_PERMISSIONS = [
  'android.permission.CAMERA',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.INTERNET',
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Forbidden coordinates in a `gradle dependencies` report. A coordinate is `group:name[:version]`;
 * the group must equal a forbidden prefix or start with it followed by a dot.
 */
export function findForbiddenDependencies(report, groups = FORBIDDEN_GROUPS) {
  const hits = new Set();
  for (const group of groups) {
    const re = new RegExp(`(?<![\\w.])(${escape(group)}(?:\\.[\\w-]+)*):([\\w.-]+)`, 'g');
    for (const m of report.matchAll(re)) hits.add(`${m[1]}:${m[2]}`);
  }
  return [...hits].sort();
}

/** Permissions declared by <uses-permission> (and -sdk-23) elements of a manifest. */
export function declaredPermissions(xml) {
  const names = [];
  for (const m of xml.matchAll(/<uses-permission(?:-sdk-23)?\b[^>]*>/g)) {
    // A `tools:node="remove"` element is an instruction to the merger, not a declaration.
    if (/tools:node\s*=\s*"remove"/.test(m[0])) continue;
    const name = /android:name\s*=\s*"([^"]+)"/.exec(m[0]);
    if (name) names.push(name[1]);
  }
  return names;
}

/** Problems in one merged manifest; empty when it passes. */
export function checkMergedManifest(xml) {
  const problems = [];
  const permissions = declaredPermissions(xml);
  for (const p of FORBIDDEN_PERMISSIONS) {
    if (permissions.includes(p))
      problems.push(`declares ${p} (section 10.3.6: inexact alarms only)`);
  }
  for (const p of REQUIRED_PERMISSIONS) {
    if (!permissions.includes(p)) problems.push(`does not declare ${p}`);
  }
  for (const group of ['com.google.android.gms', 'com.google.firebase', 'com.google.mlkit']) {
    if (xml.includes(group)) problems.push(`references ${group}`);
  }
  if (xml.includes('com.android.vending.BILLING')) problems.push('declares Play Billing');
  const app = /<application\b[^>]*>/.exec(xml)?.[0] ?? '';
  for (const attr of ['allowBackup', 'dataExtractionRules', 'fullBackupContent']) {
    if (!new RegExp(`android:${attr}\\s*=`).test(app)) {
      problems.push(`<application> lacks android:${attr} (section 10.4)`);
    }
  }
  return problems;
}

/** Every merged AndroidManifest.xml under app/build/intermediates. */
export function findMergedManifests(androidDir) {
  const root = join(androidDir, 'app', 'build', 'intermediates');
  if (!existsSync(root)) return [];
  const found = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (entry === 'AndroidManifest.xml') found.push(full);
    }
  };
  for (const entry of readdirSync(root)) {
    // AGP writes the app's merged manifest to merged_manifest/<variant>/… (and merged_manifests/).
    if (/^merged_manifests?$/.test(entry)) walk(join(root, entry));
  }
  return found.sort();
}

function gradle(androidDir, args) {
  const wrapper = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  const run = spawnSync(wrapper, ['--no-daemon', '--console=plain', ...args], {
    cwd: androidDir,
    encoding: 'utf-8',
    maxBuffer: 64 * 1024 * 1024,
    shell: process.platform === 'win32',
  });
  if (run.status !== 0) {
    process.stderr.write(run.stdout ?? '');
    process.stderr.write(run.stderr ?? '');
    throw new Error(`gradle ${args.join(' ')} failed with exit code ${run.status}`);
  }
  return run.stdout;
}

/** Runs both checks; returns the list of problems (empty = pass). */
export function runChecks(androidDir, { initScript } = {}) {
  const extra = initScript ? ['--init-script', resolve(initScript)] : [];
  const problems = [];
  for (const file of findLocalLibraries(androidDir)) {
    problems.push(`local library file ${file} (not covered by the dependency report)`);
  }

  const report = gradle(androidDir, [
    ...extra,
    ':app:dependencies',
    '--configuration',
    'releaseRuntimeClasspath',
  ]);
  if (!/releaseRuntimeClasspath/.test(report)) {
    problems.push('the dependency report does not contain releaseRuntimeClasspath');
  }
  for (const dep of findForbiddenDependencies(report)) {
    problems.push(`releaseRuntimeClasspath contains ${dep}`);
  }
  for (const dep of findMissingDependencies(report)) {
    problems.push(`releaseRuntimeClasspath lacks ${dep} (capacitor.config.ts android.includePlugins)`);
  }
  console.log(`Checked releaseRuntimeClasspath (${report.split('\n').length} report lines).`);

  gradle(androidDir, [...extra, ':app:processReleaseMainManifest']);
  const manifests = findMergedManifests(androidDir);
  if (manifests.length === 0) problems.push('no merged AndroidManifest.xml found');
  for (const file of manifests) {
    const rel = relative(androidDir, file);
    const found = checkMergedManifest(readFileSync(file, 'utf-8'));
    for (const p of found) problems.push(`${rel}: ${p}`);
    console.log(`Checked ${rel}: ${found.length === 0 ? 'ok' : `${found.length} problem(s)`}`);
  }
  return problems;
}

function main(argv) {
  const androidDir = resolve(fileURLToPath(new URL('..', import.meta.url)), 'android');
  const i = argv.indexOf('--init-script');
  const initScript = i >= 0 ? argv[i + 1] : undefined;
  const expectFailure = argv.includes('--expect-failure');

  if (!existsSync(join(androidDir, 'gradlew'))) {
    console.error('app/android/gradlew not found: run `npx cap sync android` first.');
    process.exit(2);
  }
  const problems = runChecks(androidDir, { initScript });
  for (const p of problems) console.error(`FAIL  ${p}`);

  if (expectFailure) {
    if (problems.length === 0) {
      console.error(
        'Negative test FAILED: the check passed although a forbidden dependency was injected.',
      );
      process.exit(1);
    }
    console.log(
      `Negative test passed: the check rejected the build (${problems.length} problem(s)).`,
    );
    return;
  }
  if (problems.length > 0) {
    console.error('Android no-Google check failed (CLAUDE.md, docs/architecture.md 19 T3).');
    process.exit(1);
  }
  console.log('PASS  no Google Play Services, Firebase, ML Kit or Play Billing; no exact alarms.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2));
}
