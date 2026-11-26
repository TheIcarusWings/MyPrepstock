import en from './en';
import pt from './pt';
import es from './es';
import fr from './fr';
import de from './de';
import it from './it';
import pl from './pl';
import ru from './ru';
import ja from './ja';
import zh from './zh';

export type Lang = 'en' | 'pt' | 'es' | 'fr' | 'de' | 'it' | 'pl' | 'ru' | 'ja' | 'zh';
export type Dict = typeof en;

export const dicts: Record<Lang, Dict> = { en, pt, es, fr, de, it, pl, ru, ja, zh };
/** Every language, in the order the language menu lists them. `en` is the x-default and lives at `/`. */
export const LANGS: Lang[] = ['en', 'pt', 'es', 'fr', 'de', 'it', 'pl', 'ru', 'ja', 'zh'];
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
  return page ? `/${lang}/${page}` : `/${lang}`;
}

/** Number separators per language: decimal mark and thousands separator (U+202F / U+00A0 are no-break spaces). */
const SEPS: Record<Lang, [string, string]> = {
  en: ['.', ','], pt: [',', ' '], es: [',', '.'], fr: [',', '\u202f'], de: [',', '.'],
  it: [',', '.'], pl: [',', '\u00a0'], ru: [',', '\u00a0'], ja: ['.', ','], zh: ['.', ','],
};
export const seps = (lang: string): [string, string] => SEPS[lang as Lang] ?? SEPS.en;
/** Rewrites a number written the English way ("32,480", "5.2") for a language. */
export function localize(lang: Lang, s: string): string {
  const [dec, grp] = seps(lang);
  return s.replace(/[.,]/g, (c) => (c === '.' ? dec : grp));
}
