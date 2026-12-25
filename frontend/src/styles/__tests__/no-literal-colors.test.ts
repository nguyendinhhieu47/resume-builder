import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));

const LITERAL = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/;

// The CSS named colours. `transparent` and `currentColor` are not here: they carry no colour.
const NAMED = (
  'aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet ' +
  'brown burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan ' +
  'darkblue darkcyan darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta ' +
  'darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue ' +
  'darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey ' +
  'dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray ' +
  'green greenyellow grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush ' +
  'lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray ' +
  'lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray ' +
  'lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon ' +
  'mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue ' +
  'mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin ' +
  'navajowhite navy oldlace olive olivedrab orange orangered orchid palegoldenrod palegreen ' +
  'paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple ' +
  'rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna ' +
  'silver skyblue slateblue slategray slategrey snow springgreen steelblue tan teal thistle ' +
  'tomato turquoise violet wheat white whitesmoke yellow yellowgreen'
).split(' ');
// Not part of a longer name, such as `--md-ref-palette-red40` or `white-space`.
const NAMED_COLOR = new RegExp(`(?<![\\w-])(?:${NAMED.join('|')})(?![\\w-])`, 'i');

// A declaration; its value ends at `;` or `}`, so a selector such as `a:hover {` is not one.
const CSS_DECLARATION = /[\w-]+\s*:\s*([^;{}]+)(?=[;}])/g;
// In TypeScript a named colour counts after a property or attribute that takes a colour, on the
// same line. A name passed any other way (a variable, a function argument) is not seen.
const TS_COLOR_PROPERTY =
  /(?:[\w-]*[cC]olor|\bbackground|\bborder(?:Top|Right|Bottom|Left)?|\boutline|\bfill|\bstroke|[sS]hadow|fillStyle|strokeStyle)['"]?\s*[:=](?!=)(.*)/;
const STRING = /(['"`])(?:(?!\1).)*\1/g;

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
  'features/cv-workbench/components/design/design-colors.ts': { reason: 'CV accent swatches' },
  'features/cover-letter/lib/letter-content.ts': {
    reason: 'default colour of the CV document',
    only: /primaryColor: '#1e293b'/g,
  },
  'app/dev/ui/_catalog/colors-section.tsx': {
    reason: 'shows the approved mockup colours beside the generated ones',
    only: /hex: '#(3d5afe|dde1ff|d8f08f|ffdcb0|f2dbff|ebe9f2)'/g,
  },
  'features/cv-workbench/lib/templates.ts': {
    reason: 'CV template data: the colours of the document',
    only: /themeColor: '#[0-9a-f]{6}'|\(`#[0-9a-f]{6}`\)/g,
  },
  'features/cv-workbench/lib/templates-photo.ts': {
    reason: 'CV template data: the colours of the document',
    only: /themeColor: '#[0-9a-f]{6}'/g,
  },
  'features/cv-workbench/lib/export-utils.ts': {
    reason: 'style sheet of the exported Word document',
    only: /color:#111;|solid #333;/g,
  },
  'features/cover-letter/lib/export-cover-letter.ts': {
    reason: 'style sheet of the exported letter',
    only: /color: #(?:111827|4b5563);|solid #d1d5db;/g,
  },
  'features/cv-workbench/lib/avatar-utils.ts': {
    reason: 'white behind a transparent CV photo saved as JPEG',
    only: /ctx\.fillStyle = '#ffffff'/g,
  },
};

interface Line {
  text: string;
  /** The values on this line that may name a colour. */
  values: string;
}

/** For each line of a stylesheet, what stands in value position, without strings and url(). */
function cssValues(text: string): string[] {
  const values = text.split('\n').map(() => '');
  for (const match of text.matchAll(CSS_DECLARATION)) {
    const value = match[1].replace(STRING, '').replace(/url\([^)]*\)/g, '');
    const start = match.index + match[0].length - match[1].length;
    const first = text.slice(0, start).split('\n').length - 1;
    value.split('\n').forEach((part, index) => {
      values[first + index] += ` ${part}`;
    });
  }
  return values;
}

/** The strings that follow a colour property on a line of TypeScript. */
function tsValues(line: string): string {
  return line.match(TS_COLOR_PROPERTY)?.[1].match(STRING)?.join(' ') ?? '';
}

function sources(): { file: string; lines: Line[] }[] {
  return readdirSync(SRC, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replace(/\\/g, '/'))
    .filter(
      (file) =>
        ['.css', '.ts', '.tsx'].includes(extname(file)) && !/(^|\/)__tests__\//.test(file),
    )
    .map((file) => {
      const isCss = extname(file) === '.css';
      // Comments are blanked rather than removed so line numbers stay true.
      const comments = isCss ? /\/\*[\s\S]*?\*\//g : /\/\*[\s\S]*?\*\/|(?<![:\\'"])\/\/.*/g;
      const text = readFileSync(join(SRC, file), 'utf8')
        .replace(/\r\n/g, '\n')
        .replace(comments, (comment) => comment.replace(/[^\n]/g, ''));
      const values = isCss ? cssValues(text) : undefined;
      const lines = text
        .split('\n')
        .map((line, index) => ({ text: line, values: values ? values[index] : tsValues(line) }));
      return { file, lines };
    });
}

function allowanceFor(file: string): Allowance | undefined {
  const key = Object.keys(ALLOWED).find((path) =>
    path.endsWith('/') ? file.startsWith(path) : file === path,
  );
  return key ? ALLOWED[key] : undefined;
}

function hits(matches: (line: Line, file: string) => boolean): string[] {
  return sources().flatMap(({ file, lines }) =>
    lines.flatMap((line, index) =>
      matches(line, file) ? [`${file}:${index + 1}  ${line.text.trim()}`] : [],
    ),
  );
}

const isColor = ({ text, values }: Line) => LITERAL.test(text) || NAMED_COLOR.test(values);

test('the named-colour check reads values, not names', () => {
  assert.deepEqual(
    cssValues('.a:hover {\n  color: red;\n  white-space: nowrap;\n  border: 1px solid\n    var(--x-red40);\n}').map(
      (value) => NAMED_COLOR.test(value),
    ),
    [false, true, false, false, false, false],
  );
  assert.ok(NAMED_COLOR.test(tsValues("style={{ color: on ? 'White' : undefined }}")));
  assert.ok(NAMED_COLOR.test(tsValues('<path fill="black" />')));
  assert.ok(!NAMED_COLOR.test(tsValues("tone: 'tomato', status === 'red'")));
});

test('no colour is written by hand outside the token files', () => {
  const literals = hits((line, file) => {
    const allowance = allowanceFor(file);
    if (!allowance) return isColor(line);
    if (!allowance.only) return false;
    const strip = (part: string) => part.replace(allowance.only!, '');
    return isColor({ text: strip(line.text), values: strip(line.values) });
  });
  assert.deepEqual(literals, []);
});

test('no glass or prism styling is left', () => {
  assert.deepEqual(hits(({ text }) => /backdrop-filter|prism-/i.test(text)), []);
});

// Deleted with the Material 3 relayout. AGENTS.md says what stands in for each.
const OLD_DESIGN = new RegExp(
  [
    // Token names of the bridge, such as `--p-sp-8` or `--bg-primary`; not `.card--text-only`.
    '(?<![\\w-])--(?:bg|text|border|signal|interactive|p|focus)-\\w',
    // Global classes: `btn btn--primary`, `badge__icon`.
    '(?<![\\w-])(?:btn|badge|tag|section-bar)(?:--|__)\\w',
    // The blog has a `./category-icon` of its own.
    '\\bCategoryIcon\\b|@/components/category-icon\\b',
    '\\b(?:PillTabs|InfoTooltip|CrosshairCard|TelemetryBadge|GhostFibers|HeartbeatBar)\\b',
    '\\b(?:pill-tabs|info-tooltip|crosshair-card|telemetry-badge|ghost-fibers|heartbeat-bar)\\b',
  ].join('|'),
);

// Global classes with everyday names, which a CSS module may use as well (`styles.tag`).
const OLD_CLASSES = ['btn', 'tag', 'mono-label', 'container', 'full-bleed', 'section-bar'];
const OLD_SELECTOR = `\\.(?:${OLD_CLASSES.join('|')})(?![\\w-])`;
const OLD_GLOBAL_RULE = new RegExp(OLD_SELECTOR);
const OLD_RULE_IN_MODULE = new RegExp(`:global\\([^)]*${OLD_SELECTOR}`);

/** The class names written as text after `className`, `class=`, `cx(` or `classList`, on the same line. */
function globalClasses(line: string): string[] {
  const value = line.match(/(?:\bclassName\b|\bclass=|\bcx\(|\bclassList\b)(.*)/)?.[1] ?? '';
  // Not the key in `styles['tag']`, nor what something is compared with.
  const text = value.replace(/(?:\[|[!=]==?\s*)(?:'[^']*'|"[^"]*")/g, '');
  const templates = (text.match(/`[^`]*`/g) ?? []).map((part) => part.replace(/\$\{[^}]*\}/g, ' '));
  return [...(text.match(/'[^']*'|"[^"]*"/g) ?? []), ...templates].flatMap((part) => part.slice(1, -1).split(/\s+/));
}

function usesOldClass(line: string, file: string): boolean {
  if (file.endsWith('.module.css')) return OLD_RULE_IN_MODULE.test(line);
  if (file.endsWith('.css')) return OLD_GLOBAL_RULE.test(line);
  return globalClasses(line).some((name) => OLD_CLASSES.includes(name));
}

test('the check for the old design knows it from the new', () => {
  for (const old of [
    'gap: var(--p-sp-8);',
    '--bg-primary: var(--md-sys-color-surface);',
    'className="btn btn--primary"',
    "cx('badge', isNew && 'badge--new')",
    "import { PillTabs } from '@/components/pill-tabs';",
    "import { CategoryIcon } from '@/components/category-icon';",
  ]) {
    assert.match(old, OLD_DESIGN);
  }
  for (const current of [
    'color: var(--md-sys-color-on-surface);',
    'border-radius: var(--button-border-radius);',
    '.card--text-only {',
    'id="toolbar-more-btn"',
    "import { Badge } from '@/components/badge';",
    "import { ArticleCategoryIcon } from './category-icon';",
  ]) {
    assert.doesNotMatch(current, OLD_DESIGN);
  }
});

test('the old global classes are told from those of a CSS module', () => {
  for (const [old, file] of [
    ['<div className="container">', 'a.tsx'],
    ["className={cx(styles.row, isNew && 'tag')}", 'a.tsx'],
    ['className={`${styles.row} mono-label`}', 'a.tsx'],
    ["className={`row ${isWide ? 'full-bleed' : ''}`}", 'a.tsx'],
    ['<p class="lead section-bar">', 'a.ts'],
    ['.btn:hover {', 'styles/globals.css'],
    ['.content :global(.tag) {', 'a.module.css'],
  ]) {
    assert.ok(usesOldClass(old, file), old);
  }
  for (const [current, file] of [
    ['<li key={tag} className={styles.tag}>', 'a.tsx'],
    ['className={cx(fieldStyles.container, styles.btn)}', 'a.tsx'],
    ['className={`${styles.tag} ${tag}`}', 'a.tsx'],
    ["className={cx(styles['tag'], kind === 'tag' && styles.on)}", 'a.tsx'],
    ['className="app-layout"', 'a.tsx'],
    ["const kind = 'tag';", 'a.ts'],
    ['.tag {', 'a.module.css'],
    ['.container > .btn {', 'a.module.css'],
    ['.container-wide {', 'styles/globals.css'],
  ]) {
    assert.ok(!usesOldClass(current, file), current);
  }
});

test('nothing of the old design comes back', () => {
  assert.deepEqual(hits(({ text }, file) => OLD_DESIGN.test(text) || usesOldClass(text, file)), []);
});
