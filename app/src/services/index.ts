// SPDX-License-Identifier: GPL-3.0-only
// Composition root: picks the implementation of every service for the platform
// (docs/architecture.md 3.2). Native implementations are loaded with dynamic imports so the PWA
// bundle carries no code it cannot run.
import { createFakePlatform } from './platform/platform.fake';
import { createWebPlatform } from './platform/platform.web';
import type { Platform, PlatformService } from './platform/types';
import { createFakeScanner, type FakeScannerOptions } from './scanner/scanner.fake';
import { createWebScanner } from './scanner/scanner.web';
import type { ScannerService } from './scanner/types';
import type { StartServicesOptions, StartServicesResult } from './runtime';
import type { BaseServices } from './types';

export interface CreateServicesOptions {
  /** Names from the `?fake=` dev flag. */
  fake?: ReadonlySet<string>;
}

async function createPlatformService(
  platform: Platform,
  fake: ReadonlySet<string>,
): Promise<PlatformService> {
  if (fake.has('platform')) {
    // The fake reports the capabilities of its target (tests and screenshots of the Android layout).
    const capabilities =
      platform === 'web'
        ? undefined
        : (await import('./platform/platform.native')).NATIVE_CAPABILITIES[platform];
    const service = createFakePlatform({ platform, capabilities });
    // Playwright presses the Android back button and reads haptics / status bar calls through this.
    if (typeof window !== 'undefined') (window as FakePlatformWindow).__mpFakePlatform = service;
    return service;
  }
  if (platform === 'web') return createWebPlatform();
  const { createNativePlatform } = await import('./platform/platform.native');
  return createNativePlatform(platform);
}

/** Start-up phase 1 (main.tsx): the services that need no database. */
export async function createServices(
  platform: Platform,
  options: CreateServicesOptions = {},
): Promise<BaseServices> {
  const fake = options.fake ?? new Set<string>();
  const platformService = await createPlatformService(platform, fake);
  return {
    platform: platformService,
    scanner: createScannerService(platformService, fake),
  };
}

/** Test hook of the fake platform on `window` (only reachable when the `?fake=` flag is enabled). */
interface FakePlatformWindow {
  __mpFakePlatform?: ReturnType<typeof createFakePlatform>;
}

/** Test hooks of the fake scanner on `window` (only reachable when the `?fake=` flag is enabled). */
interface FakeScannerWindow {
  __mpFakeScannerOptions?: FakeScannerOptions;
  __mpFakeScanner?: ReturnType<typeof createFakeScanner>;
}

/** One implementation on every platform: the zxing-wasm ponyfill in the WebView (ADR-0003). */
function createScannerService(
  platform: PlatformService,
  fake: ReadonlySet<string>,
): ScannerService {
  if (fake.has('scanner')) {
    const hooks = (typeof window === 'undefined' ? {} : window) as FakeScannerWindow;
    const scanner = createFakeScanner(hooks.__mpFakeScannerOptions);
    hooks.__mpFakeScanner = scanner;
    return scanner;
  }
  return createWebScanner({ haptic: (kind) => platform.haptic(kind) });
}

/**
 * Start-up phase 2 (the start-up gate, docs/architecture.md 11.4 step 2): opens the database and
 * builds the data-dependent services (repositories, backup, Open Food Facts client and queue). The
 * data layer is a lazy chunk: static imports pushed the initial JS over its 350 KB budget (§18.1).
 */
export async function startServices(
  base: BaseServices,
  options: StartServicesOptions = {},
): Promise<StartServicesResult> {
  const runtime = await import('./runtime');
  return runtime.startServices(base, options);
}

export type { StartServicesOptions, StartServicesResult } from './runtime';
export type { BaseServices, Services } from './types';
