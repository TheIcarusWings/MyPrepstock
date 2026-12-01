// SPDX-License-Identifier: GPL-3.0-only
import { setupManifest } from '@start9labs/start-sdk'
import { long, short } from './i18n'

export const manifest = setupManifest({
  id: 'myprepstock',
  title: 'MyPrepstock',
  license: 'GPL-3.0-only',
  packageRepo:
    'https://github.com/TheIcarusWings/MyPrepstock/tree/main/selfhost/startos',
  upstreamRepo: 'https://github.com/TheIcarusWings/MyPrepstock',
  marketingUrl: 'https://myprepstock.com',
  donationUrl: null,
  description: { short, long },
  // The server stores nothing; each household's data stays in its own browsers.
  volumes: [],
  images: {
    myprepstock: {
      source: { dockerTag: 'ghcr.io/theicaruswings/myprepstock:0.1.0' },
      arch: ['x86_64', 'aarch64'],
    },
  },
})
