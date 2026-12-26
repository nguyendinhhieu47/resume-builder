import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';

const features = new URL('../../features/', import.meta.url);

/** The text of each `dynamic(…)` call, to its closing bracket. */
function dynamicCalls(source: string): string[] {
  return [...source.matchAll(/\bdynamic\(/g)].map(({ index }) => {
    let depth = 0;
    let end = source.indexOf('(', index);
    do {
      if (source[end] === '(') depth += 1;
      if (source[end] === ')') depth -= 1;
      end += 1;
    } while (depth > 0 && end < source.length);
    return source.slice(index, end);
  });
}

// Without either, next/dynamic adds no Suspense boundary: while the part loads React hides
// everything up to the next one, which is the whole page, and the focus is lost.
test('a part that loads late has a place of its own to wait', () => {
  const files = readdirSync(features, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.tsx'));
  const calls = files.flatMap((file) =>
    dynamicCalls(readFileSync(new URL(file.replaceAll('\\', '/'), features), 'utf8')).map((call) => ({ file, call })),
  );
  assert.ok(calls.length > 5);
  const without = calls.filter(({ call }) => !/\bloading\b|ssr: false/.test(call));
  assert.deepEqual(without, []);
});
