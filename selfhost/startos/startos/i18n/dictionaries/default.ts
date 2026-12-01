// SPDX-License-Identifier: GPL-3.0-only
export const DEFAULT_LANG = 'en_US'

const dict = {
  // main.ts
  'Starting MyPrepstock': 0,
  'Web Interface': 1,
  'The web interface is ready': 2,
  'The web interface is not ready': 3,
  // interfaces.ts
  'The MyPrepstock app. Open it over HTTPS on each phone or computer and install it to the home screen.': 4,
} as const

/**
 * Plumbing. DO NOT EDIT.
 */
export type I18nKey = keyof typeof dict
export type LangDict = Record<(typeof dict)[I18nKey], string>
export default dict
