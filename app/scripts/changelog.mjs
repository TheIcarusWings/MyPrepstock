// SPDX-License-Identifier: GPL-3.0-only
// Extract one version's section from the Keep-a-Changelog CHANGELOG.md at the repository root
// (docs/architecture.md 19 T26). The android-release workflow uses it for the GitHub Release notes;
// Zapstore reads the same section itself through `release_notes: ./CHANGELOG.md` in zapstore.yaml.
//
// Usage (from app/):
//   node scripts/changelog.mjs 1.2.3                     print the body of "## [1.2.3]"; exit 1 if
//                                                        the section is missing or empty
//   node scripts/changelog.mjs 1.2.3 --fallback-unreleased
//                                                        use "## [Unreleased]" when 1.2.3 has no
//                                                        section yet (the workflow's dry run)
//   node scripts/changelog.mjs Unreleased                print the Unreleased section
//   --file <path>                                        another changelog (default ../CHANGELOG.md)
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_CHANGELOG = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  '..',
  'CHANGELOG.md',
);

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * The body of the `## [version]` section (heading excluded, trimmed), or null when there is no such
 * heading. `version` may be "Unreleased" (any case). A heading may carry a date: `## [1.2.3] - 2026-12-01`.
 * The section ends at the next `## ` heading or at the link-reference block (`[x]: url` lines).
 */
export function extractSection(markdown, version) {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const heading = new RegExp(`^##\\s+\\[${escape(version)}\\](?:\\s|$)`, 'i');
  const start = lines.findIndex((l) => heading.test(l));
  if (start < 0) return null;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/.test(line) || /^\[[^\]]+\]:\s*\S/.test(line)) break;
    body.push(line);
  }
  return body.join('\n').trim();
}

function main(argv) {
  const fileIdx = argv.indexOf('--file');
  const file = fileIdx >= 0 ? argv[fileIdx + 1] : DEFAULT_CHANGELOG;
  const positional = argv.filter(
    (a, i) => !a.startsWith('--') && (fileIdx < 0 || i !== fileIdx + 1),
  );
  const version = positional[0];
  if (!version || !file) {
    console.error(
      'usage: node scripts/changelog.mjs <version|Unreleased> [--fallback-unreleased] [--file path]',
    );
    return 2;
  }
  const md = readFileSync(file, 'utf-8');
  let section = extractSection(md, version);
  if (!section && argv.includes('--fallback-unreleased')) {
    console.error(`changelog: no section for ${version}; using [Unreleased].`);
    section = extractSection(md, 'Unreleased');
  }
  if (!section) {
    console.error(`changelog: CHANGELOG.md has no non-empty "## [${version}]" section.`);
    return 1;
  }
  process.stdout.write(`${section}\n`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
