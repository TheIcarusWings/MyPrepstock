// SPDX-License-Identifier: GPL-3.0-only
// @vitest-environment node
// Proves that the ESLint config enforces the import boundaries of docs/architecture.md 3.1: each
// forbidden import below is linted as if it were in the given folder and must be flagged; the
// allowed ones must not. A violation therefore fails `npm run lint` (and CI).
import { join } from 'node:path';
import { ESLint } from 'eslint';
import { beforeAll, describe, expect, it } from 'vitest';

const appRoot = join(import.meta.dirname, '..', '..');
const BOUNDARY_RULES = new Set([
  'no-restricted-imports',
  'no-restricted-globals',
  'no-restricted-properties',
  'no-restricted-syntax',
]);

let eslint: ESLint;
beforeAll(() => {
  eslint = new ESLint({ cwd: appRoot });
});

/** Boundary violations reported for `code` as if it were the file `path` (relative to app/). */
async function violations(path: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: join(appRoot, path) });
  return (result?.messages ?? [])
    .filter((m) => m.ruleId && BOUNDARY_RULES.has(m.ruleId))
    .map((m) => m.message);
}

const flagged = async (path: string, code: string) =>
  expect(await violations(path, code)).not.toEqual([]);
const allowed = async (path: string, code: string) =>
  expect(await violations(path, code)).toEqual([]);

describe('lint boundaries (section 3.1)', { timeout: 60_000 }, () => {
  it('domain/ is pure', async () => {
    await flagged('src/domain/bad.ts', "import { db } from '../data/db';\nexport const x = db;\n");
    await flagged('src/domain/bad.ts', "import Dexie from 'dexie';\nexport const x = Dexie;\n");
    await flagged(
      'src/domain/bad.ts',
      "import { useState } from 'react';\nexport const x = useState;\n",
    );
    await flagged('src/domain/bad.ts', "import i18n from '../i18n';\nexport const x = i18n;\n");
    await flagged('src/domain/bad.ts', 'export const now = () => Date.now();\n');
    await flagged('src/domain/bad.ts', 'export const now = () => new Date();\n');
    await flagged('src/domain/bad.ts', 'export const r = () => Math.random();\n');
    await flagged('src/domain/bad.ts', 'export const w = () => window.innerWidth;\n');
    await flagged('src/domain/bad.ts', 'export const w = () => navigator.language;\n');
    await allowed(
      'src/domain/ok.ts',
      "import type { Batch } from './types';\nexport type B = Batch;\n",
    );
    await allowed(
      'src/domain/ok.ts',
      'export const d = (y: number) => new Date(Date.UTC(y, 0, 1));\n',
    );
  });

  it('presets/ import only domain/types', async () => {
    await allowed(
      'src/presets/ok.ts',
      "import type { CountryPreset } from '../domain/types';\nexport type P = CountryPreset;\n",
    );
    await flagged('src/presets/bad.ts', "import { db } from '../data/db';\nexport const x = db;\n");
    await flagged(
      'src/presets/bad.ts',
      "import { clamp } from '../domain/dates';\nexport const x = clamp;\n",
    );
    await flagged(
      'src/presets/bad.ts',
      "import { useState } from 'react';\nexport const x = useState;\n",
    );
  });

  it('data/ may not reach services/, ui/, i18n/, native plugins or React', async () => {
    await flagged(
      'src/data/bad.ts',
      "import { createServices } from '../services';\nexport const x = createServices;\n",
    );
    await flagged(
      'src/data/bad.ts',
      "import { Icon } from '../ui/components/Icon';\nexport const x = Icon;\n",
    );
    await flagged('src/data/bad.ts', "import i18n from '../i18n';\nexport const x = i18n;\n");
    await flagged(
      'src/data/bad.ts',
      "import { Capacitor } from '@capacitor/core';\nexport const x = Capacitor;\n",
    );
    await flagged(
      'src/data/bad.ts',
      "import { useState } from 'react';\nexport const x = useState;\n",
    );
    await allowed(
      'src/data/ok.ts',
      "import Dexie from 'dexie';\nimport type { Batch } from '../domain/types';\nexport const x: Batch | Dexie | null = null;\n",
    );
    await allowed('src/data/ok.ts', "import { v7 } from 'uuid';\nexport const x = v7;\n");
  });

  it('i18n/ may not reach data/, services/ or ui/', async () => {
    await flagged('src/i18n/bad.ts', "import { db } from '../data/db';\nexport const x = db;\n");
    await flagged(
      'src/i18n/bad.ts',
      "import { createServices } from '../services';\nexport const x = createServices;\n",
    );
    await flagged(
      'src/i18n/bad.ts',
      "import { Icon } from '../ui/components/Icon';\nexport const x = Icon;\n",
    );
    await allowed(
      'src/i18n/ok.ts',
      "import i18next from 'i18next';\nimport type { Language } from '../domain/types';\nexport const x: Language | typeof i18next | null = null;\n",
    );
  });

  it('services/ may not import ui/ or React; only *.native.ts imports native plugins, dynamically', async () => {
    await flagged(
      'src/services/x/bad.ts',
      "import { Icon } from '../../ui/components/Icon';\nexport const x = Icon;\n",
    );
    await flagged(
      'src/services/x/bad.ts',
      "import { useState } from 'react';\nexport const x = useState;\n",
    );
    await flagged(
      'src/services/x/bad.ts',
      "import { App } from '@capacitor/app';\nexport const x = App;\n",
    );
    await flagged('src/services/x/bad.ts', "export const load = () => import('@capacitor/app');\n");
    await flagged(
      'src/services/x/thing.native.ts',
      "import { App } from '@capacitor/app';\nexport const x = App;\n",
    );
    await allowed(
      'src/services/x/thing.native.ts',
      "export const load = () => import('@capacitor/app');\n",
    );
    await allowed(
      'src/services/x/thing.native.ts',
      "import type { PluginListenerHandle } from '@capacitor/core';\nexport type H = PluginListenerHandle;\n",
    );
    await allowed(
      'src/services/x/ok.ts',
      "import type { Batch } from '../../domain/types';\nimport i18n from '../../i18n';\nexport const x: Batch | typeof i18n | null = null;\n",
    );
  });

  it('ui/ reaches data only through ui/hooks, never dexie, native plugins or service implementations', async () => {
    await flagged(
      'src/ui/pages/bad.tsx',
      "import { db } from '../../data/db';\nexport const x = db;\n",
    );
    await flagged(
      'src/ui/pages/bad.tsx',
      "import { operations } from '../../data/operations';\nexport const x = operations;\n",
    );
    await flagged('src/ui/pages/bad.tsx', "import Dexie from 'dexie';\nexport const x = Dexie;\n");
    await flagged(
      'src/ui/pages/bad.tsx',
      "import { useLiveQuery } from 'dexie-react-hooks';\nexport const x = useLiveQuery;\n",
    );
    await flagged(
      'src/ui/pages/bad.tsx',
      "import { Capacitor } from '@capacitor/core';\nexport const x = Capacitor;\n",
    );
    await flagged(
      'src/ui/pages/bad.tsx',
      "import { createWebPlatform } from '../../services/platform/platform.web';\nexport const x = createWebPlatform;\n",
    );
    await flagged(
      'src/ui/pages/bad.tsx',
      "import { createServices } from '../../services';\nexport const x = createServices;\n",
    );
    await allowed(
      'src/ui/pages/ok.tsx',
      "import type { PlatformService } from '../../services/platform/types';\nimport type { Services } from '../../services/types';\nimport type { Batch } from '../../domain/types';\nimport { IonPage } from '@ionic/react';\nexport const x: PlatformService | Services | Batch | typeof IonPage | null = null;\n",
    );
    await allowed(
      'src/ui/pages/ok.tsx',
      "import { useLive } from '../../hooks/useLive';\nexport const x = useLive;\n",
    );
  });

  it('ui/hooks may use data/queries, data/operations and data/live; dexie-react-hooks only in useLive.ts', async () => {
    await allowed(
      'src/ui/hooks/useThing.ts',
      "import { listBatches } from '../../data/queries';\nexport const x = listBatches;\n",
    );
    await allowed(
      'src/ui/hooks/useThing.ts',
      "import { addStock } from '../../data/operations/addStock';\nexport const x = addStock;\n",
    );
    await allowed(
      'src/ui/hooks/useThing.ts',
      "import { observe } from '../../data/live';\nexport const x = observe;\n",
    );
    await flagged(
      'src/ui/hooks/useThing.ts',
      "import { db } from '../../data/db';\nexport const x = db;\n",
    );
    await flagged(
      'src/ui/hooks/useThing.ts',
      "import { useLiveQuery } from 'dexie-react-hooks';\nexport const x = useLiveQuery;\n",
    );
    await flagged(
      'src/ui/hooks/useThing.ts',
      "import Dexie from 'dexie';\nexport const x = Dexie;\n",
    );
    await allowed(
      'src/ui/hooks/useLive.ts',
      "import { useLiveQuery } from 'dexie-react-hooks';\nexport const x = useLiveQuery;\n",
    );
    await flagged(
      'src/ui/hooks/useLive.ts',
      "import Dexie from 'dexie';\nexport const x = Dexie;\n",
    );
  });

  it('main.tsx and App.tsx may import anything', async () => {
    await allowed(
      'src/App.tsx',
      "import { createServices } from './services';\nimport { db } from './data/db';\nexport const x = [createServices, db];\n",
    );
  });

  it('tests may reach across layers', async () => {
    await allowed(
      'src/domain/thing.test.ts',
      "import { describe } from 'vitest';\nimport { db } from '../data/db';\nexport const x = [describe, db, Date.now()];\n",
    );
  });

  it('reports a useful message', async () => {
    const [message] = await violations(
      'src/domain/bad.ts',
      "import { db } from '../data/db';\nexport const x = db;\n",
    );
    expect(message).toMatch(/domain\//);
  });
});
