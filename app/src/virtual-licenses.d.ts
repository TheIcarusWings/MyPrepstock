// SPDX-License-Identifier: GPL-3.0-only
// The module served by the `thirdPartyLicenses` Vite plugin (scripts/licenses.mjs).
declare module 'virtual:third-party-licenses' {
  const licences: ReadonlyArray<{ name: string; version: string; license: string; url: string }>;
  export default licences;
}
