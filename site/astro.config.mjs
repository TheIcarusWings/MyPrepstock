import { defineConfig } from 'astro/config';

// Static output only. `format: 'file'` + Vercel `cleanUrls` gives /privacy, /pt, /pt/privacy.
export default defineConfig({
  site: 'https://myprepstock.com',
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'always' },
  devToolbar: { enabled: false },
  vite: { build: { assetsInlineLimit: 0 } },
});
