/**
 * @file term-match.ts
 * @description Whether a text has a skill, also when it spells it another way: `ReactJS` and `React`.
 */

/** A letter, accent or digit that would make a Latin term part of a longer word. */
export const WORD = '[\\p{Script=Latin}\\p{M}\\p{N}]';
export const CJK = /[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Known without their JS ending too. Not `node` and `next`, which are ordinary words. */
const JS_NAMES = new Set(['react', 'angular', 'vue']);
/** What a number may follow without naming something else, as it does in `S3` or `Web3`. */
const VERSIONED = new Set(['html', 'css', 'java', 'python', 'php', 'c++', 'c#', 'go', 'excel', 'ielts', 'toeic', ...JS_NAMES]);

/** Names of the same thing; the first one stands for all. */
const ALIASES = [
  ['javascript', 'js'],
  ['postgresql', 'postgres'],
  ['kubernetes', 'k8s'],
  ['go', 'golang'],
  ['.net', 'dotnet'],
  ['c#', 'csharp'],
  ['mongodb', 'mongo'],
  ['thiết kế đồ họa', 'thiết kế đồ hoạ'],
];
/** Whoever has one of these has the term as well, but not the other way round. */
const PROVEN_BY: Record<string, string[]> = {
  sql: ['mysql', 'postgresql', 'postgres', 'mssql', 'sqlite', 'pl/sql', 'plsql', 'tsql'],
  '.net': ['asp.net'],
};
/** `SQLs` are sales leads. */
const NO_PLURAL = new Set(['sql']);

/** One name for every spelling of a skill. */
export function canonicalTerm(term: string): string {
  let name = term.trim().toLowerCase();
  const unversioned = name.replace(/v?\d+(?:\.\d+)*\+?$/, '');
  if (VERSIONED.has(unversioned)) name = unversioned;
  const [, base] = /^(.{2,}?)\.?js$/.exec(name) ?? [];
  if (base) name = JS_NAMES.has(base) ? base : `${base}.js`;
  return ALIASES.find((names) => names.includes(name))?.[0] ?? name;
}

function spellingPattern(name: string): string {
  if (name.endsWith('.js')) return `${escapeRegExp(name.slice(0, -3))}\\.?js`;
  const singular = name.length > 3 && /[^s]s$/.test(name) ? name.slice(0, -1) : name;
  const js = JS_NAMES.has(name) ? '(?:\\.?js)?' : '';
  const plural = NO_PLURAL.has(name) ? '' : /(?:s|x|ch|sh)$/.test(singular) ? '(?:e?s)?' : 's?';
  const version = /\d$/.test(name) ? '' : '(?:v?\\d{1,4}(?:\\.\\d+)*\\+?)?';
  return `${escapeRegExp(singular)}${js}${plural}${version}`;
}

function termPattern(term: string, provenBy: string[] = []): RegExp {
  const name = canonicalTerm(term);
  const names = ALIASES.find((group) => group[0] === name) ?? [name];
  const spellings = [...names, ...provenBy].map(spellingPattern).join('|');
  return new RegExp(`(?<!${WORD})(?:${spellings})(?!${WORD})`, 'iu');
}

/** Whether the text has the term as a word of its own, in any of its spellings. */
export function containsTerm(text: string, term: string): boolean {
  if (CJK.test(term)) return text.toLowerCase().includes(term.toLowerCase());
  return termPattern(term, PROVEN_BY[canonicalTerm(term)]).test(text);
}

/** The term as the text spells it, or `undefined`. What only proves the term does not count here. */
export function findTerm(text: string, term: string): string | undefined {
  const pattern = CJK.test(term) ? new RegExp(escapeRegExp(term), 'iu') : termPattern(term);
  return pattern.exec(text)?.[0];
}

/** The term as the post spells it: `gRPC`, not `grpc`. */
export function asWrittenInJd(jd: string, term: string): string {
  return findTerm(jd.normalize('NFC'), term) ?? term;
}
