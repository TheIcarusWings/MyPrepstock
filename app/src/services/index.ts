// SPDX-License-Identifier: GPL-3.0-only
// Composition root: picks the implementation of every service for the platform
// (docs/architecture.md 3.2). Native implementations are loaded with dynamic imports so the PWA
// bundle carries no code it cannot run.
import { createFakePlatform } from './platform/platform.fake';
import { createWebPlatform } from './platform/platform.web';
import type { Platform, PlatformService } from './platform/types';
import type { Services } from './types';

export interface CreateServicesOptions {
  /** Names from the `?fake=` dev flag. */
  fake?: ReadonlySet<string>;
}

async function createPlatformService(
  platform: Platform,
  fake: ReadonlySet<string>,
): Promise<PlatformService> {
  if (fake.has('platform')) return createFakePlatform({ platform });
  if (platform === 'web') return createWebPlatform();
  const { createNativePlatform } = await import('./platform/platform.native');
  return createNativePlatform(platform);
}

export async function createServices(
  platform: Platform,
  options: CreateServicesOptions = {},
): Promise<Services> {
  const fake = options.fake ?? new Set<string>();
  return { platform: await createPlatformService(platform, fake) };
}

export type { Services } from './types';
