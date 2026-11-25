// SPDX-License-Identifier: GPL-3.0-only
// ESLint flat config. Besides the usual rules it enforces the import boundaries of
// docs/architecture.md section 3.1 with no-restricted-imports per folder; a violation fails CI.
// Boundaries are written as regular expressions on the import specifier, so `../../data/db`,
// `../data` and `data/db` are all caught whatever the nesting depth.
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/* ----------------------------------------------------------------- boundary building blocks */
const dir = (name) => `(^|/)${name}(/|$)`;
const P = {
  data: {
    regex: dir('data'),
    message:
      'Only ui/hooks may reach data/, and only data/queries, data/operations and data/live (section 3.1).',
  },
  dataAll: { regex: dir('data'), message: 'This module must not import from data/ (section 3.1).' },
  services: {
    regex: dir('services'),
    message: 'This module must not import from services/ (section 3.1).',
  },
  servicesImpl: {
    regex: '(^|/)services/(?!types$|[^/]+/types$)',
    message:
      'ui/ may import services/types and each service types.ts only, never an implementation (section 3.1).',
  },
  servicesIndex: {
    regex: '(^|/)services$',
    message:
      'ui/ gets services through context (ui/hooks/useServices), not services/index (section 3.1).',
  },
  ui: { regex: dir('ui'), message: 'This module must not import from ui/ (section 3.1).' },
  i18n: { regex: dir('i18n'), message: 'This module must not import from i18n/ (section 3.1).' },
  capacitor: {
    regex: '^(@capacitor/|cordova-plugin)',
    message:
      'Only services/**/*.native.ts and *.ios.ts import native plugins, and only dynamically (section 3.2).',
  },
  react: {
    regex: '^react(-[a-z0-9-]+)?(/|$)',
    message: 'This module must not import React (section 3.1).',
  },
  dexieReactHooks: {
    regex: '^dexie-react-hooks',
    message: 'dexie-react-hooks is allowed only in ui/hooks/useLive.ts (section 3.1).',
  },
  dexieAll: { regex: '^dexie', message: 'ui/ must not import dexie; use ui/hooks (section 3.1).' },
  dexieExceptHooks: {
    regex: '^dexie(?!-react-hooks$)',
    message: 'ui/ must not import dexie (section 3.1).',
  },
};

const restrictImports = (...patterns) => ['error', { patterns }];

const DOMAIN_SYNTAX = [
  'error',
  {
    selector: "NewExpression[callee.name='Date'][arguments.length=0]",
    message:
      'domain/ must not read the clock: `today` and instants arrive as arguments (section 3.1).',
  },
];

const nativeFilesOnly = {
  selector: 'ImportExpression[source.value=/^(@capacitor\\/|cordova-plugin)/]',
  message: 'Only services/**/*.native.ts and *.ios.ts import native plugins (section 3.2).',
};

export default [
  {
    ignores: [
      'dist/**',
      'dist-testflags/**',
      'dev-dist/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      // Native projects (T3): their public/ folders are copies of dist/.
      'ios/**',
      'android/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: { ...globals.browser } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['**/*.{js,mjs,mts}'],
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: [
      'scripts/**/*.mjs',
      'vite.config.ts',
      'playwright.config.ts',
      'eslint.config.js',
      'tests/**/*.ts',
    ],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['public/theme-init.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser } },
  },

  /* ------------------------------------------------------------------------ section 3.1 */
  {
    // domain/: pure. Only other domain/ files; no I/O, no clock, no randomness.
    files: ['src/domain/**/*.{ts,tsx}'],
    rules: {
      // domain/ has no React; names like useOrder (architecture §8.5) are plain functions.
      'react-hooks/rules-of-hooks': 'off',
      'no-restricted-imports': restrictImports(
        {
          regex: '^[^.]',
          message: 'domain/ imports only other domain/ files, no packages (section 3.1).',
        },
        { regex: '^\\.\\.', message: 'domain/ imports only other domain/ files (section 3.1).' },
      ),
      'no-restricted-globals': [
        'error',
        ...['window', 'document', 'navigator', 'localStorage', 'sessionStorage', 'indexedDB'].map(
          (name) => ({
            name,
            message: 'domain/ is pure: no browser globals (section 3.1).',
          }),
        ),
      ],
      'no-restricted-properties': [
        'error',
        {
          object: 'Date',
          property: 'now',
          message: 'domain/ must not read the clock (section 3.1).',
        },
        {
          object: 'Math',
          property: 'random',
          message: 'domain/ must not use randomness (section 3.1).',
        },
      ],
      'no-restricted-syntax': DOMAIN_SYNTAX,
    },
  },
  {
    // presets/: only domain/types.
    files: ['src/presets/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrictImports(
        { regex: '^[^.]', message: 'presets/ imports only domain/types (section 3.1).' },
        {
          regex: '^\\.\\./(?!domain/types$)',
          message: 'presets/ imports only domain/types (section 3.1).',
        },
      ),
    },
  },
  {
    // data/: domain, dexie, uuid. Not services, ui, i18n, native plugins or React.
    files: ['src/data/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrictImports(
        P.services,
        P.ui,
        P.i18n,
        P.capacitor,
        P.react,
        P.dexieReactHooks,
        {
          regex: '^i18next',
          message: 'data/ must not import i18next (section 3.1).',
        },
      ),
    },
  },
  {
    // i18n/: domain/types and the i18next packages. Not data, services or ui.
    files: ['src/i18n/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrictImports(P.dataAll, P.services, P.ui, P.capacitor),
    },
  },
  {
    // services/: not ui or React. Native plugins only in *.native.ts / *.ios.ts, dynamically.
    files: ['src/services/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrictImports(P.ui, P.react, P.capacitor),
      'no-restricted-syntax': ['error', nativeFilesOnly],
    },
  },
  {
    files: ['src/services/**/*.native.ts', 'src/services/**/*.ios.ts'],
    rules: {
      // Native files may name the plugins, but never with a static value import (type imports are fine).
      'no-restricted-imports': restrictImports(P.ui, P.react),
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "ImportDeclaration[importKind!='type'][source.value=/^(@capacitor\\/|cordova-plugin)/]",
          message: 'Import native plugins dynamically: `await import(...)` (section 3.2 rule 3).',
        },
      ],
    },
  },
  {
    // ui/: domain, i18n, presets, service types, @ionic/react, react. data only through ui/hooks.
    files: ['src/ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrictImports(
        P.data,
        P.servicesImpl,
        P.servicesIndex,
        P.capacitor,
        P.dexieAll,
      ),
    },
  },
  {
    // ui/hooks/: may use data/queries, data/operations, data/live.
    files: ['src/ui/hooks/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': restrictImports(
        {
          regex: '(^|/)data/(?!queries$|live$|operations(/|$))',
          message:
            'ui/hooks may import only data/queries, data/operations and data/live (section 3.1).',
        },
        {
          regex: '(^|/)data$',
          message: 'ui/hooks may import only data/queries, data/operations and data/live.',
        },
        P.servicesImpl,
        P.servicesIndex,
        P.capacitor,
        P.dexieAll,
      ),
    },
  },
  {
    // The single exception: dexie-react-hooks inside ui/hooks/useLive.ts.
    files: ['src/ui/hooks/useLive.ts'],
    rules: {
      'no-restricted-imports': restrictImports(
        {
          regex: '(^|/)data/(?!queries$|live$|operations(/|$))',
          message: 'ui/hooks may import only data/queries, data/operations and data/live.',
        },
        P.servicesImpl,
        P.servicesIndex,
        P.capacitor,
        P.dexieExceptHooks,
      ),
    },
  },
  {
    // Tests and helpers may reach across layers (fake-indexeddb, fixtures, rendering ui with services).
    files: ['**/*.test.{ts,tsx}', 'src/test/**/*.{ts,tsx}', 'tests/**/*.ts'],
    rules: {
      'no-restricted-imports': 'off',
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
      'no-restricted-syntax': 'off',
    },
  },
];
