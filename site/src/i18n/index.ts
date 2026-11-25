import en from './en';
import pt from './pt';

export type Lang = 'en' | 'pt';
export type Dict = typeof en;

export const dicts: Record<Lang, Dict> = { en, pt };
export const SITE = 'https://myprepstock.com';
export const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
export const ISSUES = 'https://github.com/TheIcarusWings/MyPrepstock/issues';
// The repository is private for now, so its URL returns 404 to visitors. While this is false the
// site shows no GitHub links and says the code will be published at release. Set it to true (and
// restore the open-source wording in en.ts / pt.ts) once the repository is public.
export const REPO_PUBLIC = false;
export const GPL = 'https://www.gnu.org/licenses/gpl-3.0.html';
export const EMAIL = 'hello@myprepstock.com';

/** Path of a page in a given language. `page` is '' | 'privacy' | 'support'. */
export function path(lang: Lang, page = ''): string {
  if (lang === 'en') return page ? `/${page}` : '/';
  return page ? `/pt/${page}` : '/pt';
}
