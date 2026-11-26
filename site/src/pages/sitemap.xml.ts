// sitemap.xml with hreflang alternates for every language. Generated, so a new language is one line in i18n/index.ts.
import { dicts, path, LANGS, SITE } from '../i18n';

const PAGES = ['', 'backpack', 'privacy', 'support'] as const;
const abs = (p: string) => SITE + p;

export function GET() {
  const urls = PAGES.flatMap((page) =>
    LANGS.map((lang) => {
      const alts = LANGS.map((l) => `    <xhtml:link rel="alternate" hreflang="${dicts[l].htmlLang}" href="${abs(path(l, page))}"/>`);
      alts.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${abs(path('en', page))}"/>`);
      return `  <url>\n    <loc>${abs(path(lang, page))}</loc>\n${alts.join('\n')}\n  </url>`;
    }),
  );
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
