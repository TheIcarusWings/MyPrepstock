// Checks that every language file has exactly the keys (and array lengths) of en.ts, that placeholders
// survive translation, and that no value is empty. Run: node --experimental-strip-types scripts/check-i18n.mjs
import en from '../src/i18n/en.ts';
import pt from '../src/i18n/pt.ts';
import es from '../src/i18n/es.ts';
import fr from '../src/i18n/fr.ts';
import de from '../src/i18n/de.ts';
import it from '../src/i18n/it.ts';
import pl from '../src/i18n/pl.ts';
import ru from '../src/i18n/ru.ts';
import ja from '../src/i18n/ja.ts';
import zh from '../src/i18n/zh.ts';

const dicts = { pt, es, fr, de, it, pl, ru, ja, zh };
const problems = [];
const placeholders = (s) => (s.match(/\{[a-z]+\}/g) || []).sort().join(',');
const tags = (s) => (s.match(/<\/?[a-z]+/g) || []).join(',');

function walk(a, b, path, lang) {
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return problems.push(`${lang}: ${path} array length`);
    a.forEach((x, i) => walk(x, b[i], `${path}[${i}]`, lang));
  } else if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object') return problems.push(`${lang}: ${path} missing`);
    for (const k of Object.keys(a)) if (!(k in b)) problems.push(`${lang}: ${path}.${k} missing`);
    for (const k of Object.keys(b)) if (!(k in a)) problems.push(`${lang}: ${path}.${k} extra`);
    for (const k of Object.keys(a)) if (k in b) walk(a[k], b[k], `${path}.${k}`, lang);
  } else if (typeof a === 'string') {
    if (typeof b !== 'string') return problems.push(`${lang}: ${path} not a string`);
    if (b === '' && !/^(sp)$/.test(path.split('.').pop())) problems.push(`${lang}: ${path} empty`);
    if (placeholders(a) !== placeholders(b)) problems.push(`${lang}: ${path} placeholders ${placeholders(a)} vs ${placeholders(b)}`);
    if (tags(a) !== tags(b)) problems.push(`${lang}: ${path} html tags differ`);
  }
}
for (const [lang, d] of Object.entries(dicts)) walk(en, d, '', lang);
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`i18n ok: ${Object.keys(dicts).length + 1} languages, same keys, placeholders and markup as en`);
