// SPDX-License-Identifier: GPL-3.0-only
// Vitest setup: jest-dom matchers, IndexedDB in memory, and the browser APIs jsdom lacks.
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, beforeAll, vi } from 'vitest';
import { LAZY_NAMESPACES, loadNamespaces } from '../i18n';
import { settleTestApps } from './liveApps';

// `findBy…` and `waitFor` wait for the app itself: its first screen is a lazy page chunk and its
// strings a lazy namespace, which a busy machine (the whole suite in parallel) loads in more than
// Testing Library's default 1 s. They return as soon as the condition holds, so a longer limit
// only matters when the machine is slow. Within the 20 s test timeout (vite.config.ts).
configure({ asyncUtilTimeout: 10_000 });

// Screen namespaces are lazy chunks in the app (i18n/index.ts); components rendered on their own in
// tests get every namespace up front, as the page chunks would.
beforeAll(() => loadNamespaces(LAZY_NAMESPACES));

afterEach(async () => {
  cleanup();
  // An unmounted app may still be finishing a write: let it, before the next test's database.
  await settleTestApps();
});

if (typeof window !== 'undefined' && !window.matchMedia) {
  // Light scheme, no listeners: tests that need dark mock this themselves.
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}
