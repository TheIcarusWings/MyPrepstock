// SPDX-License-Identifier: GPL-3.0-only
import { describe, expect, it } from 'vitest';
import { parseDevFlags } from './devFlags';

describe('dev flags', () => {
  it('reads ?mode and ?fake when enabled', () => {
    const flags = parseDevFlags('?mode=ios&fake=platform,scanner,off', true);
    expect(flags.mode).toBe('ios');
    expect([...flags.fake]).toEqual(['platform', 'scanner', 'off']);
  });

  it('ignores an invalid mode', () => {
    expect(parseDevFlags('?mode=windows', true).mode).toBeUndefined();
  });

  it('reads ?seed=sample only', () => {
    expect(parseDevFlags('?seed=sample', true).seed).toBe('sample');
    expect(parseDevFlags('?seed=other', true).seed).toBeUndefined();
  });

  it('reads ?platform only as ios, android or web', () => {
    expect(parseDevFlags('?platform=android', true).platform).toBe('android');
    expect(parseDevFlags('?platform=linux', true).platform).toBeUndefined();
  });

  it('reads ?pseudo=1 and a known ?lang', () => {
    expect(parseDevFlags('?pseudo=1&lang=de', true)).toMatchObject({ pseudo: true, lang: 'de' });
    expect(parseDevFlags('?lang=xx', true)).toMatchObject({ pseudo: false, lang: undefined });
    expect(parseDevFlags('?pseudo=1&lang=de', false)).toMatchObject({
      pseudo: false,
      lang: undefined,
    });
  });

  it('ignores everything in a production build', () => {
    const flags = parseDevFlags('?mode=ios&fake=platform&seed=sample', false);
    expect(flags.mode).toBeUndefined();
    expect(flags.fake.size).toBe(0);
    expect(flags.seed).toBeUndefined();
    expect(flags.platform).toBeUndefined();
  });
});
