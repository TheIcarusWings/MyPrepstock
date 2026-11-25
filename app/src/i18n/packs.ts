// SPDX-License-Identifier: GPL-3.0-only
// Language packs: the files of every offered language beyond en and pt-PT (docs/architecture.md
// 14.1). They are not in the PWA precache. A language's files are fetched when it is chosen, kept in
// the `mp-languages` cache (the service worker serves that cache offline), and read from it first.
// Native builds serve the same files from inside the app, so the cache is only a speed-up there.
import type { Language } from '../domain/languages';

export const LANGUAGE_CACHE = 'mp-languages';

type PacksModule = typeof import('virtual:mp-language-packs');
let packsModule: Promise<PacksModule> | null = null;

/** The plugin's module is a lazy chunk: a build with only en and pt-PT never loads it. */
function packsOf(): Promise<PacksModule> {
  packsModule ??= import('virtual:mp-language-packs');
  return packsModule;
}

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(LANGUAGE_CACHE);
  } catch {
    return null;
  }
}

/** A language file, from the cache when it is there, else from the network (then cached). */
export async function fetchLanguageFile(url: string): Promise<Response> {
  const cache = await openCache();
  const hit = await cache?.match(url).catch(() => undefined);
  if (hit) return hit;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`language file ${url}: HTTP ${response.status}`);
  if (cache) await cache.put(url, response.clone()).catch(() => undefined);
  return response;
}

/** Drops the `_status` marker of placeholder files: it is not a message. */
function messages(data: Record<string, unknown>): Record<string, unknown> {
  const { _status: _ignored, ...rest } = data;
  return rest;
}

/** The namespaces a pack has (empty when this build does not carry the language). */
export async function packNamespaces(language: Language): Promise<string[]> {
  const { packs } = await packsOf();
  return Object.keys(packs[language] ?? {});
}

/** One namespace of one pack language, or null when the build does not carry it. */
export async function loadPack(
  language: Language,
  namespace: string,
): Promise<Record<string, unknown> | null> {
  const { packs } = await packsOf();
  const entry = packs[language]?.[namespace];
  if (entry === undefined) return null;
  if (typeof entry !== 'string') return messages(entry);
  const response = await fetchLanguageFile(entry);
  return messages((await response.json()) as Record<string, unknown>);
}

/**
 * Puts every file of `language` (its namespaces, plus `extraUrls` such as its fonts) in the cache,
 * so the language keeps working offline, and drops cached files no current language refers to
 * (older builds' hashed names). Best effort: a failure leaves the strings to the English fallback.
 */
export async function cacheLanguageFiles(
  language: Language,
  extraUrls: readonly string[] = [],
): Promise<void> {
  const cache = await openCache();
  if (!cache) return;
  const { packs, files } = await packsOf();
  const urlsOf = (lang: string) => [
    ...Object.values(packs[lang] ?? {}).filter((v): v is string => typeof v === 'string'),
    ...(files[lang] ?? []),
  ];
  const wanted = [...urlsOf(language), ...extraUrls];
  const known = new Set(
    [...Object.keys(packs), ...Object.keys(files)].flatMap(urlsOf).map((u) => absolute(u)),
  );
  for (const url of extraUrls) known.add(absolute(url));
  try {
    for (const url of wanted) {
      if (!(await cache.match(url))) await cache.add(url);
    }
    for (const request of await cache.keys()) {
      if (!known.has(absolute(request.url))) await cache.delete(request);
    }
  } catch {
    /* offline or storage full: retried at the next start */
  }
}

/** The extra files (by URL) a pack language carries, e.g. ru's Cyrillic PDF font. */
export async function packFiles(language: Language): Promise<readonly string[]> {
  const { files } = await packsOf();
  return files[language] ?? [];
}

function absolute(url: string): string {
  try {
    return new URL(url, globalThis.location?.href ?? 'http://localhost/').pathname;
  } catch {
    return url;
  }
}
