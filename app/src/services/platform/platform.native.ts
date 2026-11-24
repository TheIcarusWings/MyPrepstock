// SPDX-License-Identifier: GPL-3.0-only
// Native PlatformService STUB. T3 replaces the body with Capacitor plugins (@capacitor/app,
// haptics, status-bar, splash-screen, share, filesystem), imported dynamically inside this file
// (docs/architecture.md 3.2 rule 3). Until then the native targets behave like the web build, which
// is what the Capacitor WebView runs anyway. This file is only ever loaded through
// `await import('./platform/platform.native')` from services/index.ts.
import { createWebPlatform } from './platform.web';
import type { Platform, PlatformCapabilities, PlatformService } from './types';

const NATIVE_CAPABILITIES: Record<'ios' | 'android', PlatformCapabilities> = {
  ios: {
    systemNotifications: true,
    snapshotFiles: true,
    tips: true,
    donationLink: false,
    openAppSettings: true,
    haptics: true,
    shareFiles: true,
  },
  android: {
    systemNotifications: true,
    snapshotFiles: true,
    tips: false,
    donationLink: true,
    openAppSettings: true,
    haptics: true,
    shareFiles: true,
  },
};

export function createNativePlatform(platform: Exclude<Platform, 'web'>): PlatformService {
  return createWebPlatform(platform, NATIVE_CAPABILITIES[platform]);
}
