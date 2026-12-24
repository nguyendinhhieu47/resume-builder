import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

// Set at run time, so no stylesheet or component in src/ defines them.
const RUNTIME_DEFINED = [
  '--font-ui', // next/font, app/layout.tsx
  '--font-code', // next/font, app/layout.tsx
  '--trigger-width', // React Aria, on popovers
];

// Already broken before the Material 3 re-theme. Emptied by the tasks that rewrite their users.
const KNOWN_UNDEFINED = [
  '--color-border-accent',
  '--color-border-default',
  '--color-border-subtle',
  '--color-status-error',
  '--color-status-info',
  '--color-status-success',
  '--color-status-warning',
  '--color-surface-secondary',
  '--color-surface-tertiary',
  '--color-text-accent',
  '--color-text-primary',
  '--color-text-secondary',
  '--color-text-tertiary',
  '--font-family-code',
  '--glass-backdrop-blur',
  '--primitive-duration-fast',
  '--primitive-easing-default',
  '--primitive-font-size-3xl',
  '--primitive-font-size-base',
  '--primitive-font-size-sm',
  '--primitive-font-size-xl',
  '--primitive-font-size-xs',
  '--primitive-font-weight-bold',
  '--primitive-font-weight-medium',
  '--primitive-font-weight-semibold',
  '--primitive-line-height-relaxed',
  '--primitive-line-height-tight',
  '--primitive-radius-full',
  '--primitive-radius-md',
  '--primitive-space-1',
  '--primitive-space-2',
  '--primitive-space-3',
  '--primitive-space-4',
  '--primitive-space-6',
  '--primitive-z-sticky',
];

// A name built at run time (`var(--x-${role})`) is not a use of `--x-`.
const USE = /var\(\s*(--[\w-]+)(?![\w-]|\$\{)/g;
// `--name:` but not the tail of a BEM selector such as `.header--scrolled:hover`.
const CSS_DEFINITION = /(?<![\w-])(--[\w-]+)\s*:|@property\s+(--[\w-]+)/g;
// Style object keys: `'--name':` or `['--name' as string]:`.
const TS_DEFINITION = /['"](--[\w-]+)['"](?:\s+as\s+string\])?\s*:/g;

function sources(): string[] {
  return readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
    (file) =>
      ['.css', '.ts', '.tsx'].includes(extname(file)) && !/(^|[\\/])__tests__[\\/]/.test(file),
  );
}

/** Scans src/ once: every variable defined, and every variable used with the last file using it. */
function scan(): { defined: Set<string>; used: Map<string, string> } {
  const defined = new Set<string>();
  const used = new Map<string, string>();

  for (const file of sources()) {
    const isCss = extname(file) === '.css';
    let text = readFileSync(join(SRC, file), 'utf8');
    if (isCss) text = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of text.matchAll(isCss ? CSS_DEFINITION : TS_DEFINITION)) {
      defined.add(match[1] ?? match[2]);
    }
    for (const [, name] of text.matchAll(USE)) used.set(name, file);
  }

  return { defined, used };
}

test('every CSS variable that is used is defined somewhere', () => {
  const { defined, used } = scan();
  const allowed = new Set([...RUNTIME_DEFINED, ...KNOWN_UNDEFINED]);
  const undefinedNames = [...used]
    .filter(([name]) => !defined.has(name) && !allowed.has(name))
    .map(([name, file]) => `${name} (used in ${file.replace(/\\/g, '/')})`);
  assert.deepEqual(undefinedNames.sort(), []);
});

test('the KNOWN_UNDEFINED list is not stale', () => {
  const { defined, used } = scan();
  const stale = KNOWN_UNDEFINED.filter((name) => !used.has(name) || defined.has(name));
  assert.deepEqual(stale, []);
});
