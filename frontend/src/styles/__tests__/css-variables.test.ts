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
  '--font-doodle', // next/font, components/mascot/font.ts
  '--trigger-width', // React Aria, on popovers
  '--visual-viewport-height', // React Aria, on modal overlays
  '--viewer-top', // features/public-viewer, use-fill-below.ts
  '--snackbar-room', // components/snackbar, snackbar-region.tsx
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

/**
 * Scans src/ once: every variable defined, those defined in a CSS module, and every variable used;
 * the maps keep the last file seen.
 */
function scan() {
  const defined = new Set<string>();
  const moduleDefined = new Map<string, string>();
  const used = new Map<string, string>();

  for (const file of sources()) {
    const isCss = extname(file) === '.css';
    let text = readFileSync(join(SRC, file), 'utf8');
    if (isCss) text = text.replace(/\/\*[\s\S]*?\*\//g, '');
    for (const match of text.matchAll(isCss ? CSS_DEFINITION : TS_DEFINITION)) {
      defined.add(match[1] ?? match[2]);
      if (file.endsWith('.module.css')) moduleDefined.set(match[1] ?? match[2], file);
    }
    for (const [, name] of text.matchAll(USE)) used.set(name, file);
  }

  return { defined, moduleDefined, used };
}

// A module's custom property is there to be read: one that nothing reads is a misspelled override
// (`--buton-height`) or a leftover. The limit: a misspelling that happens to be the name of a
// variable read somewhere else still passes, because names are not tied to their component.
test('every custom property defined in a CSS module is read somewhere', () => {
  const { used, moduleDefined } = scan();
  const unread = [...moduleDefined]
    .filter(([name]) => !used.has(name))
    .map(([name, file]) => `${name} (defined in ${file.replace(/\\/g, '/')})`);
  assert.deepEqual(unread.sort(), []);
});

test('every CSS variable that is used is defined somewhere', () => {
  const { defined, used } = scan();
  const allowed = new Set(RUNTIME_DEFINED);
  const undefinedNames = [...used]
    .filter(([name]) => !defined.has(name) && !allowed.has(name))
    .map(([name, file]) => `${name} (used in ${file.replace(/\\/g, '/')})`);
  assert.deepEqual(undefinedNames.sort(), []);
});
