import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

const REACT_ARIA = /^(react-aria|react-stately|react-aria-components|@react-aria|@react-stately)(\/|$)/;

/** What a light page may import: the components that need no React Aria. */
const LIGHT = [
  ...[
    'link-button',
    'card',
    'card-link',
    'divider',
    'badge',
    'avatar',
    'shape',
    'logo-mark',
    'top-app-bar',
    'navigation-rail',
    'navigation-bar',
    'editor-shell',
    'editor-notice',
    'page-header',
    'skeleton',
    'mascot',
  ].map((name) => `components/${name}/index.ts`),
  // The snackbar region is on every page; its list is loaded on demand.
  'components/snackbar/index.ts',
  'components/native-button/index.ts',
  'components/native-icon-button/index.ts',
  // On every public page.
  'components/header/index.ts',
  'components/footer/index.ts',
  'components/language-switcher/index.ts',
  'features/portfolio/index.ts',
  // The page behind a shared link; its password gate is loaded on demand.
  'features/public-viewer/index.ts',
  // The template gallery; the details of a template are loaded on demand.
  'features/cv-workbench/components/templates/template-gallery.tsx',
  'app/(editorial)/templates/page.tsx',
  'app/(editorial)/pricing/page.tsx',
  // Loaded on demand by the pricing page and the page of the credits.
  'features/ai-credits/components/donation-board.tsx',
  'app/(editorial)/blog/page.tsx',
  'app/(editorial)/blog/[slug]/page.tsx',
  'app/(editorial)/blog/[slug]/error.tsx',
];

// `import … from 'x'`, `export … from 'x'` and `import 'x'`. Not `import('x')`, which is lazy.
const STATIC_IMPORT = /^[ \t]*(?:import|export)\s+(type\s+)?([^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;

/** `{ type A, type B }` is erased like `import type`. */
function isTypesOnly(clause = ''): boolean {
  const names = clause.match(/^\s*\{([^}]*)\}/)?.[1].split(',').map((name) => name.trim()).filter(Boolean);
  return !!names?.length && names.every((name) => name.startsWith('type '));
}

function staticImports(file: string): string[] {
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^[ \t]*\/\/.*/gm, '');
  return [...text.matchAll(STATIC_IMPORT)]
    .filter(([, typeOnly, clause]) => !typeOnly && !isTypesOnly(clause))
    .map((match) => match[3]);
}

function resolveLocal(specifier: string, from: string): string {
  const base = specifier.startsWith('@/') ? join(SRC, specifier.slice(2)) : resolve(dirname(from), specifier);
  const found = ['', '.ts', '.tsx', '/index.ts', '/index.tsx']
    .map((suffix) => base + suffix)
    .find((path) => existsSync(path) && statSync(path).isFile());
  assert.ok(found, `cannot resolve ${specifier} from ${relative(SRC, from)}`);
  return found;
}

/** The import chains from `entry` that end in React Aria. */
function ariaChains(entry: string): string[] {
  const seen = new Set<string>();
  const chains: string[] = [];
  const visit = (file: string, trail: string[]) => {
    if (seen.has(file)) return;
    seen.add(file);
    const path = [...trail, relative(SRC, file).replace(/\\/g, '/')];
    for (const specifier of staticImports(file)) {
      if (REACT_ARIA.test(specifier)) chains.push([...path, specifier].join(' → '));
      else if (specifier.startsWith('.') || specifier.startsWith('@/')) {
        const target = resolveLocal(specifier, file);
        if (/\.tsx?$/.test(target)) visit(target, path);
      }
    }
  };
  visit(join(SRC, entry), []);
  return chains;
}

test('the walker sees React Aria where it is', () => {
  assert.notDeepEqual(ariaChains('components/button/index.ts'), []);
});

for (const entry of LIGHT) {
  test(`${entry} does not load React Aria`, () => {
    assert.deepEqual(ariaChains(entry), []);
  });
}
