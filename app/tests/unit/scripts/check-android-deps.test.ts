// SPDX-License-Identifier: GPL-3.0-only
// The no-Google check (scripts/check-android-deps.mjs) and the committed native configuration
// (docs/architecture.md 19 T3). The Gradle run itself is exercised by the android CI job.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../../../capacitor.config';
import {
  checkMergedManifest,
  declaredPermissions,
  findForbiddenDependencies,
  findLocalLibraries,
  findMissingDependencies,
} from '../../../scripts/check-android-deps.mjs';

// Paths are relative to app/ (vitest runs from there).
const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf-8');

const CLEAN_REPORT = `
releaseRuntimeClasspath - Runtime classpath of '/release'.
+--- project :capacitor-android
|    +--- androidx.appcompat:appcompat:1.7.1
|    \\--- org.apache.cordova:framework:14.0.1
\\--- androidx.core:core-splashscreen:1.2.0
`;

const GOOD_MANIFEST = `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.INTERNET" />
  <uses-permission android:name="android.permission.CAMERA" />
  <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
  <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
  <uses-permission android:name="android.permission.WAKE_LOCK" />
  <application android:allowBackup="@bool/allow_backup"
      android:dataExtractionRules="@xml/data_extraction_rules"
      android:fullBackupContent="@xml/backup_rules" />
</manifest>`;

describe('findForbiddenDependencies', () => {
  it('passes a clean report', () => {
    expect(findForbiddenDependencies(CLEAN_REPORT)).toEqual([]);
  });

  it('finds every forbidden group, including sub-groups and transitive lines', () => {
    const report = `${CLEAN_REPORT}
+--- com.google.android.gms:play-services-base:18.5.0
|    \\--- com.google.android.gms:play-services-basement:18.4.0
+--- com.google.firebase:firebase-messaging:24.0.0
+--- com.google.mlkit:barcode-scanning:17.3.0
+--- com.google.android.gms.internal:foo:1.0 (n)
\\--- com.android.billingclient:billing:9.0.0`;
    expect(findForbiddenDependencies(report)).toEqual([
      'com.android.billingclient:billing',
      'com.google.android.gms.internal:foo',
      'com.google.android.gms:play-services-base',
      'com.google.android.gms:play-services-basement',
      'com.google.firebase:firebase-messaging',
      'com.google.mlkit:barcode-scanning',
    ]);
  });

  it('does not match look-alike groups', () => {
    expect(findForbiddenDependencies('+--- com.google.android.gmsx:thing:1.0')).toEqual([]);
    expect(findForbiddenDependencies('+--- org.com.google.firebase:x:1.0')).toEqual([]);
  });
});

describe('the groups and local libraries the review found missing (m12)', () => {
  it('finds Play Core, install referrer, data transport and ODML', () => {
    const report = `${CLEAN_REPORT}
+--- com.google.android.play:review:2.0.2
+--- com.android.installreferrer:installreferrer:2.2
+--- com.google.android.datatransport:transport-api:3.2.0
\\--- com.google.android.odml:image:1.0.0-beta1`;
    expect(findForbiddenDependencies(report)).toEqual([
      'com.android.installreferrer:installreferrer',
      'com.google.android.datatransport:transport-api',
      'com.google.android.odml:image',
      'com.google.android.play:review',
    ]);
  });

  it('fails on any file in app/libs or the Cordova plugins libs folder', () => {
    const root = mkdtempSync(join(tmpdir(), 'mp-android-'));
    expect(findLocalLibraries(root)).toEqual([]);
    mkdirSync(join(root, 'app/libs'), { recursive: true });
    expect(findLocalLibraries(root)).toEqual([]);
    writeFileSync(join(root, 'app/libs/thing.aar'), 'x');
    mkdirSync(join(root, 'capacitor-cordova-android-plugins/libs/sub'), { recursive: true });
    writeFileSync(join(root, 'capacitor-cordova-android-plugins/libs/sub/x.jar'), 'x');
    expect(findLocalLibraries(root)).toEqual([
      'app/libs/thing.aar',
      'capacitor-cordova-android-plugins/libs/sub/x.jar',
    ]);
  });
});

describe('checkMergedManifest', () => {
  it('passes a manifest with the required permissions and backup attributes', () => {
    expect(checkMergedManifest(GOOD_MANIFEST)).toEqual([]);
  });

  it('rejects exact alarms, Play Services meta-data and missing backup rules', () => {
    const bad = GOOD_MANIFEST.replace(
      '<application android:allowBackup="@bool/allow_backup"',
      `<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" />
  <uses-permission android:name="android.permission.USE_EXACT_ALARM" />
  <application android:allowBackup="true"`,
    )
      .replace('android:fullBackupContent="@xml/backup_rules"', '')
      .replace(
        '</manifest>',
        '<meta-data android:name="com.google.android.gms.version" android:value="1"/></manifest>',
      );
    const problems = checkMergedManifest(bad);
    expect(problems.join('\n')).toMatch(/SCHEDULE_EXACT_ALARM/);
    expect(problems.join('\n')).toMatch(/USE_EXACT_ALARM/);
    expect(problems.join('\n')).toMatch(/com\.google\.android\.gms/);
    expect(problems.join('\n')).toMatch(/fullBackupContent/);
  });

  it('ignores tools:node="remove" instructions', () => {
    expect(
      declaredPermissions(
        '<uses-permission android:name="android.permission.SCHEDULE_EXACT_ALARM" tools:node="remove" />',
      ),
    ).toEqual([]);
  });
});

describe('committed native configuration', () => {
  it('capacitor.config: ids, HTTP patch off, purchase plugin on iOS only', () => {
    expect(config.appId).toBe('com.myprepstock.app');
    expect(config.appName).toBe('MyPrepstock');
    expect(config.webDir).toBe('dist');
    expect(config.plugins?.CapacitorHttp).toEqual({ enabled: false });
    expect(config.ios?.includePlugins).toContain('cordova-plugin-purchase');
    expect(config.android?.includePlugins).not.toContain('cordova-plugin-purchase');
    expect(config.includePlugins).not.toContain('cordova-plugin-purchase');
  });

  it('file-transfer (label reader downloads) on Android only, and required in the release classpath', () => {
    expect(config.android?.includePlugins).toContain('@capacitor/file-transfer');
    expect(config.ios?.includePlugins).not.toContain('@capacitor/file-transfer');
    expect(findMissingDependencies(CLEAN_REPORT)).toEqual(['project :capacitor-file-transfer', 'io.ionic.libs:ionfiletransfer-android']);
    const withPlugin = `${CLEAN_REPORT}+--- project :capacitor-file-transfer
|    \\--- io.ionic.libs:ionfiletransfer-android:2.0.0
|         \\--- androidx.core:core-ktx:1.16.0
`;
    expect(findMissingDependencies(withPlugin)).toEqual([]);
    expect(findForbiddenDependencies(withPlugin)).toEqual([]);
  });

  it('Android manifest: permissions, exact alarms removed, backup rules, portrait', () => {
    const xml = read('android/app/src/main/AndroidManifest.xml');
    for (const p of ['CAMERA', 'POST_NOTIFICATIONS', 'RECEIVE_BOOT_COMPLETED', 'INTERNET']) {
      expect(declaredPermissions(xml)).toContain(`android.permission.${p}`);
    }
    expect(xml).toMatch(/android\.permission\.SCHEDULE_EXACT_ALARM"\s+tools:node="remove"/);
    expect(xml).toMatch(/android\.permission\.USE_EXACT_ALARM"\s+tools:node="remove"/);
    expect(xml).toContain('android:dataExtractionRules="@xml/data_extraction_rules"');
    expect(xml).toContain('android:fullBackupContent="@xml/backup_rules"');
    expect(xml).toContain('android:screenOrientation="portrait"');
  });

  it('Android backup rules follow Q15: transfer carries snapshots/, cloud carries nothing', () => {
    const rules = read('android/app/src/main/res/xml/data_extraction_rules.xml');
    const cloud = /<cloud-backup>([\s\S]*?)<\/cloud-backup>/.exec(rules)?.[1] ?? '';
    const transfer = /<device-transfer>([\s\S]*?)<\/device-transfer>/.exec(rules)?.[1] ?? '';
    expect(cloud).not.toMatch(/<include/);
    for (const domain of ['root', 'file', 'database', 'sharedpref', 'external']) {
      expect(cloud).toContain(`<exclude domain="${domain}" path="." />`);
    }
    expect(transfer.match(/<include [^>]+>/g)).toEqual([
      '<include domain="file" path="snapshots/" />',
    ]);
    const legacy = read('android/app/src/main/res/xml/backup_rules.xml');
    expect(legacy.match(/<include [^>]+>/g)).toEqual([
      '<include domain="file" path="snapshots/" requireFlags="deviceToDeviceTransfer" />',
    ]);
    expect(read('android/app/src/main/res/values/bools.xml')).toMatch(/name="allow_backup">false</);
    expect(read('android/app/src/main/res/values-v29/bools.xml')).toMatch(
      /name="allow_backup">true</,
    );
  });

  it('Android SDK levels and no google-services plugin', () => {
    const vars = read('android/variables.gradle');
    expect(vars).toMatch(/minSdkVersion = 24/);
    expect(vars).toMatch(/targetSdkVersion = 36/);
    expect(read('android/build.gradle')).not.toMatch(/google-services/);
    expect(read('android/app/build.gradle')).not.toMatch(/com\.google\.gms/);
  });

  it('camera strings exist in en and pt-PT on both platforms', () => {
    expect(read('android/app/src/main/res/values/strings.xml')).toMatch(/camera_permission/);
    expect(read('android/app/src/main/res/values-pt-rPT/strings.xml')).toMatch(/câmara/);
    expect(read('ios/App/App/en.lproj/InfoPlist.strings')).toMatch(/"NSCameraUsageDescription"/);
    expect(read('ios/App/App/pt-PT.lproj/InfoPlist.strings')).toMatch(/câmara/);
  });

  it('iOS: camera description, portrait only, iOS 15', () => {
    const plist = read('ios/App/App/Info.plist');
    expect(plist).toContain('<key>NSCameraUsageDescription</key>');
    const phone = /<key>UISupportedInterfaceOrientations<\/key>\s*<array>([\s\S]*?)<\/array>/.exec(
      plist,
    )?.[1];
    expect(phone?.match(/<string>[^<]+<\/string>/g)).toEqual([
      '<string>UIInterfaceOrientationPortrait</string>',
    ]);
    expect(plist).not.toMatch(/Landscape/);
    const pbx = read('ios/App/App.xcodeproj/project.pbxproj');
    expect(pbx.match(/IPHONEOS_DEPLOYMENT_TARGET = ([\d.]+);/g)).toEqual(
      Array(4).fill('IPHONEOS_DEPLOYMENT_TARGET = 15.0;'),
    );
    expect(pbx).toContain('"pt-PT.lproj/InfoPlist.strings"');
  });
});
