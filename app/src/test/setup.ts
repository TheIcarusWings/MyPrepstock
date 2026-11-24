// SPDX-License-Identifier: GPL-3.0-only
// Vitest setup: jest-dom matchers, IndexedDB in memory, and the browser APIs jsdom lacks.
import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeAll, vi } from 'vitest';
import { LAZY_NAMESPACES, loadNamespaces } from '../i18n';

// Screen namespaces are lazy chunks in the app (i18n/index.ts); components rendered on their own in
// tests get every namespace up front, as the page chunks would.
beforeAll(() => loadNamespaces(LAZY_NAMESPACES));

afterEach(() => {
  cleanup();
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
