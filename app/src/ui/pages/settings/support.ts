// SPDX-License-Identifier: GPL-3.0-only
// Which "Support MyPrepstock" row Settings shows (docs/architecture.md 10.7 rules 6 and 7), decided
// by capabilities, never by platform name:
//   - `tips` (iOS): the row opens the tip-jar sheet (T21);
//   - `donationLink` (Android): an external link, only when the build has VITE_DONATION_URL;
//   - neither (the PWA): no row at all.
import type { PlatformCapabilities } from '../../../services/platform/types';

/** The donation page, a build-time constant; empty when the owner has not set it. */
export function donationUrl(): string {
  const value: unknown = import.meta.env['VITE_DONATION_URL'];
  return typeof value === 'string' ? value.trim() : '';
}

export type SupportRow = { kind: 'tip' } | { kind: 'donate'; url: string } | null;

export function supportRow(
  capabilities: Pick<PlatformCapabilities, 'tips' | 'donationLink'>,
  url: string = donationUrl(),
): SupportRow {
  if (capabilities.tips) return { kind: 'tip' };
  if (capabilities.donationLink && url !== '') return { kind: 'donate', url };
  return null;
}
