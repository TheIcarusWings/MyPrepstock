// SPDX-License-Identifier: GPL-3.0-only
// Lazy screen namespaces (docs/architecture.md 18.1): the shell bundles only the eager ones; a page
// chunk loads its namespace in both languages before it renders.
import { describe, expect, it } from 'vitest';
import i18n, { initI18n, LAZY_NAMESPACES, loadNamespaces, resources, withNamespaces } from './index';

describe('lazy i18n namespaces', () => {
  it('keeps every screen namespace out of the eager resources', () => {
    for (const ns of LAZY_NAMESPACES) {
      expect(Object.keys(resources.en)).not.toContain(ns);
      expect(Object.keys(resources['pt-PT'])).not.toContain(ns);
    }
    expect(Object.keys(resources.en)).toContain('common');
  });

  it('loads a namespace in en and pt-PT, and a page chunk resolves only after its strings', async () => {
    await initI18n('en');
    await loadNamespaces(['item', 'dashboard']);
    expect(i18n.hasResourceBundle('en', 'item')).toBe(true);
    expect(i18n.hasResourceBundle('pt-PT', 'item')).toBe(true);
    const page = await withNamespaces(['inventory'], () => Promise.resolve({ default: 'page' }));
    expect(page.default).toBe('page');
    expect(i18n.hasResourceBundle('pt-PT', 'inventory')).toBe(true);
    expect(i18n.t('title', { ns: 'inventory' })).toBe('Inventory');
  });
});
