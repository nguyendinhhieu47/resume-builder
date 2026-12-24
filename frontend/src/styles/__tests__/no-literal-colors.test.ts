import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

const COLOR = /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/;

interface Allowance {
  reason: string;
  /** When given, only these literals are allowed; anything else in the file is still reported. */
  only?: RegExp;
}

// Paths are relative to src/. One ending in `/` covers the whole folder.
const ALLOWED: Record<string, Allowance> = {
  'styles/tokens.generated.css': { reason: 'generated colour roles' },
  'styles/tokens.css': { reason: 'paper colours of the CV sheet' },
  'lib/pdf-engine/': { reason: 'PDF output' },
  'features/cv-workbench/components/canvas/pdf-page-overlay.module.css': {
    reason: 'ink that matches the paper, not the UI',
  },
  'features/cv-workbench/components/canvas/pdf-inline-field-editor.tsx': {
    reason: 'ink that matches the paper, not the UI',
  },
  'features/cv-workbench/components/canvas/pdf-inline-field-editor.module.css': {
    reason: 'ink that matches the paper, not the UI',
  },
  'features/cv-workbench/components/canvas/pdf-block-action-bar.module.css': {
    reason: 'floats on the paper and uses its ink',
  },
  'features/cv-workbench/components/design/design-panel.tsx': { reason: 'CV accent swatches' },
  'features/cv-workbench/components/templates/template-mini-preview.tsx': {
    reason: 'draws the CV document itself',
  },
  'features/cover-letter/components/cover-letter-workbench.tsx': {
    reason: 'default colour of the CV document',
    only: /primaryColor: '#1e293b'/g,
  },
  'app/dev/ui/_catalog/colors-section.tsx': {
    reason: 'shows the approved mockup colours beside the generated ones',
    only: /hex: '#(3d5afe|dde1ff|d8f08f|ffdcb0|f2dbff|ebe9f2)'/g,
  },
  'components/ghost-fibers/': { reason: 'canvas effect with its own palette' },
  'components/ui/shutter-glyph-footer.tsx': { reason: 'mixes its colours from hex values' },
};

function sources(): { file: string; lines: string[] }[] {
  return readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replace(/\\/g, '/'))
    .filter((file) => ['.css', '.tsx'].includes(extname(file)) && !/(^|\/)__tests__\//.test(file))
    .map((file) => {
      // Comments are blanked rather than removed so line numbers stay true.
      const comments =
        extname(file) === '.css' ? /\/\*[\s\S]*?\*\//g : /\/\*[\s\S]*?\*\/|(?<![:\\'"])\/\/.*/g;
      const text = readFileSync(join(SRC, file), 'utf8').replace(comments, (comment) =>
        comment.replace(/[^\n]/g, ''),
      );
      return { file, lines: text.split('\n') };
    });
}

function allowanceFor(file: string): Allowance | undefined {
  const key = Object.keys(ALLOWED).find((path) =>
    path.endsWith('/') ? file.startsWith(path) : file === path,
  );
  return key ? ALLOWED[key] : undefined;
}

function hits(matches: (line: string, file: string) => boolean): string[] {
  return sources().flatMap(({ file, lines }) =>
    lines.flatMap((line, index) =>
      matches(line, file) ? [`${file}:${index + 1}  ${line.trim()}`] : [],
    ),
  );
}

test('no colour is written by hand outside the token files', () => {
  const literals = hits((line, file) => {
    const allowance = allowanceFor(file);
    if (!allowance) return COLOR.test(line);
    return allowance.only ? COLOR.test(line.replace(allowance.only, '')) : false;
  });
  assert.deepEqual(literals, []);
});

test('no glass or prism styling is left', () => {
  const leftovers = hits(
    (line, file) =>
      !file.startsWith('components/ghost-fibers/') && /backdrop-filter|prism-/i.test(line),
  );
  assert.deepEqual(leftovers, []);
});
