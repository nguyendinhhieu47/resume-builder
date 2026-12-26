/**
 * @file eslint.config.mjs
 * @description Flat ESLint configuration enforcing Feature-Sliced Co-location boundaries.
 *
 * Utilizes `eslint-plugin-boundaries` (v7) to enforce:
 * - Shared UI primitives (`src/components/`) NEVER import from domain features (`src/features/`).
 * - Features cannot import private internal files of other features (must go through `index.ts`).
 * - Contracts remain the Single Source of Truth and do not depend on UI layers.
 */

import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import boundaries from 'eslint-plugin-boundaries';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    plugins: {
      boundaries,
    },
    settings: {
      'boundaries/root-path': path.resolve(__dirname, 'src'),
      // Each pattern names the folder of an element. One that names its files matches nothing,
      // and then no rule below reports anything. Without `partialMatch: false`, `features/x/components`
      // counts as `components`; `src/lib/__tests__/eslint-boundaries.test.ts` checks both.
      'boundaries/elements': [
        { type: 'app', pattern: 'app', partialMatch: false },
        { type: 'features', pattern: 'features/*', capture: ['feature'], partialMatch: false },
        { type: 'components', pattern: 'components', partialMatch: false },
        { type: 'contracts', pattern: 'contracts', partialMatch: false },
        { type: 'lib', pattern: 'lib', partialMatch: false },
        { type: 'mocks', pattern: 'mocks', partialMatch: false },
        { type: 'styles', pattern: 'styles', partialMatch: false },
      ],
    },
    rules: {
      /**
       * Architectural dependency boundary rules.
       */
      'boundaries/dependencies': [
        'error',
        {
          default: 'allow',
          policies: [
            {
              from: { element: { type: 'components' } },
              disallow: {
                to: { element: { types: { anyOf: ['features', 'app'] } } },
              },
              message:
                'Architecture Violation: Shared UI primitives in src/components/ must NOT import from domain features or app routes.',
            },
            {
              from: { element: { type: 'contracts' } },
              disallow: {
                to: {
                  element: { types: { anyOf: ['lib', 'features', 'components', 'app', 'mocks'] } },
                },
              },
              message:
                'Architecture Violation: Contracts are the Single Source of Truth and cannot depend on UI layers.',
            },
            {
              from: { element: { type: 'features' } },
              disallow: {
                to: { element: { type: 'app' } },
              },
              message:
                'Architecture Violation: Features cannot import from the app routing layer.',
            },
            {
              from: { element: { type: 'features' } },
              disallow: {
                to: {
                  element: {
                    type: 'features',
                    captured: { feature: '!{{ from.element.captured.feature }}' },
                    fileInternalPath: '!index.ts',
                  },
                },
              },
              message:
                'Architecture Violation: Features use one another only through "@/features/<name>" (its index.ts).',
            },
            {
              // Public pages: the barrel of the editor would bring all of it, React Aria included.
              from: {
                element: { type: 'features', captured: { feature: ['public-viewer', 'portfolio'] } },
              },
              allow: {
                to: { element: { type: 'features', captured: { feature: 'cv-workbench' } } },
              },
            },
            {
              from: { element: { type: 'lib' } },
              disallow: {
                to: { element: { types: { anyOf: ['features', 'app'] } } },
              },
              message:
                'Architecture Violation: Core utilities in src/lib/ must NOT depend on features or app routes.',
            },
          ],
        },
      ],
      'react/no-unescaped-entities': 'off',
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'public/**',
    'node_modules/**',
    'next-env.d.ts',
  ]),
]);

export default eslintConfig;
