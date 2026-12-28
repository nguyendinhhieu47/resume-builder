/**
 * An open menu, select or dialog locks scrolling: React Aria sets `overflow: hidden` on <html>.
 * The overflow of <body> then no longer goes to the viewport. With `hidden`, `auto` or `scroll`
 * <body> becomes a scroll box of its own, and everything sticky (the navigation rail, the template
 * details) jumps away with the page. `clip` cuts off just the same but makes no scroll box.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../globals.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

test('body is never a scroll box, so sticky parts stay while scrolling is locked', () => {
  const rules = [...css.matchAll(/(?:^|[}\s,])body\s*(?:,[^{}]*)?\{([^{}]*)\}/g)].map((match) => match[1]);
  assert.ok(rules.length > 0, 'globals.css has a rule for body');

  const values = rules.flatMap((rule) =>
    [...rule.matchAll(/overflow(?:-[a-z]+)?\s*:\s*([^;]+)/g)].flatMap((match) => match[1].trim().split(/\s+/)),
  );
  assert.deepEqual(values.filter((value) => /^(hidden|auto|scroll)$/.test(value)), []);
});
