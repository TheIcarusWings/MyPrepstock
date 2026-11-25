// SPDX-License-Identifier: GPL-3.0-only
export interface LicenceEntry {
  name: string;
  version: string;
  license: string;
  url: string;
}
export const LICENSES_MODULE: string;
export function licenseOf(pkg: Record<string, unknown>): string;
export function urlOf(pkg: Record<string, unknown>): string;
export function collectLicenses(appRoot?: string): LicenceEntry[];
export function thirdPartyLicenses(): {
  name: string;
  resolveId(id: string): string | undefined;
  load(id: string): string | undefined;
};
