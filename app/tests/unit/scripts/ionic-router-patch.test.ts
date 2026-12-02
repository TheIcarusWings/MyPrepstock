// SPDX-License-Identifier: GPL-3.0-only
// The build-time fix of scripts/ionic-router-patch.ts must apply to the installed
// @ionic/react-router: a version whose StackManager differs fails here, not on a phone.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { patchStackManager, STACK_MANAGER_FILE } from '../../../scripts/ionic-router-patch.ts';

const require = createRequire(import.meta.url);
const source = readFileSync(require.resolve('@ionic/react-router'), 'utf-8');

describe('ionic-router-patch', () => {
  it('targets the file the package resolves to', () => {
    expect(require.resolve('@ionic/react-router').replace(/\\/g, '/').endsWith(STACK_MANAGER_FILE)).toBe(true);
  });

  it('applies to the installed @ionic/react-router', () => {
    const patched = patchStackManager(source);
    expect(patched).not.toBe(source);
    // The shortcut is kept only while no transition is unfinished; the commit is counted.
    expect(patched).toContain('if (!this.mpPendingCommits) {');
    expect(patched).toContain('this.mpPendingCommits = (this.mpPendingCommits || 0) + 1;');
    expect(patched).toContain('this.mpPendingCommits -= 1;');
    expect(() => new Function(patched.replace(/^(import|export) .*$/gm, ''))).not.toThrow();
  });

  it('refuses code it was not written for', () => {
    expect(() => patchStackManager('export const nothing = 1;')).toThrow(/expected one match/);
    expect(() => patchStackManager(patchStackManager(source))).toThrow(/expected one match/);
  });
});
