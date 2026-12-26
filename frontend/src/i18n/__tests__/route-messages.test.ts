import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('../../', import.meta.url));
const APP = path.join(SRC, 'app');

const filesIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : filesIn(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });

function resolveImport(from: string, specifier: string): string | null {
  const base = specifier.startsWith('@/')
    ? path.join(SRC, specifier.slice(2))
    : specifier.startsWith('.')
      ? path.resolve(path.dirname(from), specifier)
      : null;
  if (!base) return null;
  const found = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')];
  return found.find((file) => /\.tsx?$/.test(file) && existsSync(file) && statSync(file).isFile()) ?? null;
}

const IMPORT = /\b(?:import|export)\s+(type\s+)?([^'";()]*?)\s*from\s*['"]([^'"]+)['"]|\bimport\s*\(?\s*['"]([^'"]+)['"]/g;

const namesIn = (clause: string) =>
  [...(/\{([^}]*)\}/.exec(clause)?.[1] ?? '').split(',')]
    .map((name) => name.trim())
    .filter((name) => name && !name.startsWith('type '))
    .map((name) => name.split(/\s+as\s+/));

/** Of an index only the files that give the names which are taken from it. */
function throughIndex(index: string, taken: string[]): string[] {
  const files: string[] = [];
  for (const [, isType, clause, specifier] of readFileSync(index, 'utf8').matchAll(IMPORT)) {
    if (isType || !clause) continue;
    const target = resolveImport(index, specifier);
    const isTaken = clause.includes('*') || namesIn(clause).some(([name, as = name]) => taken.includes(as));
    if (target && isTaken) files.push(target);
  }
  return files;
}

/** Everything the entries load, also what they load later. */
function loadedBy(entries: string[]): Set<string> {
  const seen = new Set<string>();
  const queue = [...entries];
  for (let file = queue.pop(); file; file = queue.pop()) {
    if (seen.has(file)) continue;
    seen.add(file);
    for (const [, isType, clause, specifier, plain] of readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const target = isType ? null : resolveImport(file, specifier ?? plain);
      if (!target) continue;
      const taken = namesIn(clause ?? '').map(([name]) => name);
      const isIndex = path.basename(target) === 'index.ts' && taken.length > 0;
      queue.push(...(isIndex ? throughIndex(target, taken) : [target]));
    }
  }
  return seen;
}

const providedBy = (file: string): string[] | null => {
  const list = /<ScopedIntlProvider\s+namespaces=\{\[([^\]]*)\]\}/.exec(readFileSync(file, 'utf8'));
  return list && [...list[1].matchAll(/'([^']+)'/g)].map(([, name]) => name);
};

/** What the routes under a provider ask for, except those with a provider of their own. */
function namespacesUsed(provider: string): Map<string, string> {
  const inner = filesIn(path.dirname(provider)).filter((file) => file !== provider && providedBy(file));
  const isUnderInner = (file: string) =>
    inner.some((other) => (path.basename(other) === 'layout.tsx' ? file.startsWith(path.dirname(other)) : file === other));
  const entries = path.basename(provider) === 'layout.tsx' ? filesIn(path.dirname(provider)) : [provider];
  const used = new Map<string, string>();
  for (const file of loadedBy(entries.filter((entry) => !isUnderInner(entry)))) {
    for (const [, name] of readFileSync(file, 'utf8').matchAll(/\buseTranslations\(\s*['"]([^'"]+)['"]/g)) {
      used.set(name, path.relative(SRC, file));
    }
  }
  return used;
}

const providers = filesIn(APP).filter(providedBy);

test('every route is given the messages its components ask for', () => {
  assert.ok(providers.length >= 6, 'the providers were not found');
  for (const provider of providers) {
    const given = ['common', ...providedBy(provider)!];
    for (const [name, file] of namespacesUsed(provider)) {
      const isGiven = given.some((space) => name === space || name.startsWith(`${space}.`));
      assert.ok(isGiven, `${path.relative(SRC, provider)} does not give '${name}', which ${file} asks for`);
    }
  }
});
