import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const css = readFileSync(new URL('../split-pane.module.css', import.meta.url), 'utf8');

// What stands there may fill the panel. A rule here that gives it the pointer would compete with its
// own at equal weight, and the order in which the files load would decide whether the panel works.
test('the corner lets every press through and leaves the rest to what stands in it', () => {
  assert.match(css, /\.corner \{[^}]*pointer-events: none/);
  assert.doesNotMatch(css, /\.corner\s*>/);
});
