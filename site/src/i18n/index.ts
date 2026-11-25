import en from './en';
import pt from './pt';

export type Lang = 'en' | 'pt';
export type Dict = typeof en;

export const dicts: Record<Lang, Dict> = { en, pt };
export const SITE = 'https://myprepstock.com';
export const GITHUB = 'https://github.com/TheIcarusWings/MyPrepstock';
export const ISSUES = 'https://github.com/TheIcarusWings/MyPrepstock/issues';
export const EMAIL = 'hello@myprepstock.com';

/** Path of a page in a given language. `page` is '' | 'privacy' | 'support'. */
export function path(lang: Lang, page = ''): string {
  if (lang === 'en') return page ? `/${page}` : '/';
  return page ? `/pt/${page}` : '/pt';
}
