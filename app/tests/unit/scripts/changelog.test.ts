// SPDX-License-Identifier: GPL-3.0-only
// Changelog section extraction (scripts/changelog.mjs, docs/architecture.md 19 T26) and the shape
// of the committed CHANGELOG.md that Zapstore and the GitHub Release notes read.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_CHANGELOG, extractSection } from '../../../scripts/changelog.mjs';

const SAMPLE = `# Changelog

Intro text.

## [Unreleased]

### Added
- Something new.

## [1.10.0] - 2027-03-01

### Fixed
- Ten.

## [1.1.0] - 2027-02-01

### Added
- Eleven-ish.

## [1.0.0] - 2027-01-01
### Added
- First release.

[Unreleased]: https://example.org/compare/v1.10.0...HEAD
[1.0.0]: https://example.org/releases/tag/v1.0.0
`;

describe('extractSection', () => {
  it('returns the body of one version, without its heading or the next section', () => {
    expect(extractSection(SAMPLE, '1.1.0')).toBe('### Added\n- Eleven-ish.');
  });

  it('matches the version exactly (1.1.0 is not 1.10.0, dots are literal)', () => {
    expect(extractSection(SAMPLE, '1.10.0')).toBe('### Fixed\n- Ten.');
    expect(extractSection(SAMPLE, '1x1x0')).toBeNull();
    expect(extractSection(SAMPLE, '1.1')).toBeNull();
  });

  it('reads the Unreleased section, in any case', () => {
    expect(extractSection(SAMPLE, 'Unreleased')).toBe('### Added\n- Something new.');
    expect(extractSection(SAMPLE, 'unreleased')).toBe('### Added\n- Something new.');
  });

  it('stops the last section at the link references', () => {
    expect(extractSection(SAMPLE, '1.0.0')).toBe('### Added\n- First release.');
  });

  it('returns null for a missing version and an empty string for an empty section', () => {
    expect(extractSection(SAMPLE, '2.0.0')).toBeNull();
    expect(extractSection('## [1.0.0]\n\n## [0.9.0]\n- x\n', '1.0.0')).toBe('');
  });

  it('handles CRLF line endings', () => {
    expect(extractSection(SAMPLE.replace(/\n/g, '\r\n'), '1.1.0')).toBe('### Added\n- Eleven-ish.');
  });
});

describe('CHANGELOG.md', () => {
  const md = readFileSync(DEFAULT_CHANGELOG, 'utf-8');

  it('is in Keep a Changelog format with a non-empty Unreleased section', () => {
    expect(md).toMatch(/^# Changelog\n/);
    expect(md).toContain('https://keepachangelog.com/');
    expect(extractSection(md, 'Unreleased')).toMatch(/^.+\n\n### Added\n- /);
  });

  it('has version headings of the form ## [X.Y.Z] - YYYY-MM-DD', () => {
    for (const m of md.matchAll(/^## \[(?!Unreleased\])([^\]]+)\](.*)$/gm)) {
      expect(m[1]).toMatch(/^\d+\.\d+\.\d+$/);
      expect(m[2]).toMatch(/^ - \d{4}-\d{2}-\d{2}$/);
    }
  });
});
