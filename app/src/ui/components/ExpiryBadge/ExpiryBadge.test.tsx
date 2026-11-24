// SPDX-License-Identifier: GPL-3.0-only
// ExpiryBadge: label, icon and ladder step for each status (architecture.md 8.4 table).
import { render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { DueInfo } from '../../../domain/types';
import { initI18n, setLanguage } from '../../../i18n';
import { ExpiryBadge } from './index';

beforeAll(async () => {
  await initI18n('en');
});
afterEach(async () => {
  await setLanguage('en');
});

type Info = Pick<DueInfo, 'bucket' | 'kind' | 'daysLeft' | 'dueDate'>;
const info = (over: Partial<Info>): Info => ({
  bucket: 'later',
  kind: 'expiry',
  daysLeft: 127,
  dueDate: '2027-03-31',
  ...over,
});

function badge(over: Partial<Info>) {
  render(<ExpiryBadge info={info(over)} />);
  return screen.getByTestId('expiry-badge');
}

describe('ExpiryBadge', () => {
  it.each([
    [{ bucket: 'expired', daysLeft: -24, dueDate: '2026-10-31' }, 'Expired'],
    [{ bucket: 'd7', daysLeft: 4, dueDate: '2026-11-28' }, '4 days'],
    [{ bucket: 'd7', daysLeft: 1, dueDate: '2026-11-25' }, '1 day'],
    [{ bucket: 'd7', daysLeft: 0, dueDate: '2026-11-24' }, 'Today'],
    [{ bucket: 'd30', daysLeft: 21, dueDate: '2026-12-15' }, '21 days'],
    [{ bucket: 'd90', daysLeft: 37, dueDate: '2026-12-31' }, '37 days'],
    [{ bucket: 'later', daysLeft: 127, dueDate: '2027-03-31' }, 'Mar 2027'],
    [{ bucket: 'none', daysLeft: null, dueDate: null }, 'No expiry'],
    [{ bucket: 'd30', kind: 'refill', daysLeft: 18, dueDate: '2026-12-12' }, 'Refill in 18 days'],
    [{ bucket: 'expired', kind: 'refill', daysLeft: -3, dueDate: '2026-11-21' }, 'Refill overdue'],
    [{ bucket: 'later', kind: 'refill', daysLeft: 120, dueDate: '2027-03-24' }, 'Refill Mar 2027'],
  ] as [Partial<Info>, string][])('%j shows "%s"', (over, text) => {
    expect(badge(over)).toHaveTextContent(new RegExp(`^${text}$`));
  });

  it('carries the status in an icon and a label, one distinct icon per step', () => {
    const paths = new Set<string>();
    for (const bucket of ['expired', 'd7', 'd30', 'd90', 'later', 'none'] as const) {
      const { container, unmount } = render(<ExpiryBadge info={info({ bucket, daysLeft: 5 })} />);
      const svg = container.querySelector('svg')!;
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      paths.add(svg.querySelector('path')!.getAttribute('d')!);
      expect(container.textContent!.trim().length).toBeGreaterThan(0);
      unmount();
    }
    expect(paths.size).toBe(6);
  });

  it('gives a spoken description when the visible label is only a number of days or a month', () => {
    expect(badge({ bucket: 'd7', daysLeft: 4 })).toHaveAttribute('aria-label', 'Expires in 4 days');
  });

  it('is translated to pt-PT', async () => {
    await setLanguage('pt-PT');
    expect(badge({ bucket: 'expired', daysLeft: -1 })).toHaveTextContent('Expirado');
  });
});
