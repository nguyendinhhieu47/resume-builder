import assert from 'node:assert/strict';
import test from 'node:test';

import { DEFAULT_THEME, resolveTheme, THEME_BOOTSTRAP_SCRIPT } from '../theme-bootstrap.ts';

/** Runs the inline script against fakes and returns the data-theme it sets. */
function boot(getItem: (key: string) => string | null): string | undefined {
  const attributes: Record<string, string> = {};
  const document = {
    documentElement: {
      setAttribute: (name: string, value: string) => {
        attributes[name] = value;
      },
    },
  };
  new Function('localStorage', 'document', THEME_BOOTSTRAP_SCRIPT)({ getItem }, document);
  return attributes['data-theme'];
}

/** A localStorage holding only the `theme` key. */
const stored = (theme: string | null) => (key: string) => (key === 'theme' ? theme : null);

test('light is the default theme', () => {
  assert.equal(DEFAULT_THEME, 'light');
});

test('only a stored dark or light choice is honoured', () => {
  assert.equal(resolveTheme('dark'), 'dark');
  for (const saved of ['light', null, 'blue', '']) {
    assert.equal(resolveTheme(saved), 'light', `saved: ${JSON.stringify(saved)}`);
  }
});

test('the inline script applies the saved theme, else light', () => {
  assert.equal(boot(stored('dark')), 'dark');
  assert.equal(boot(stored('light')), 'light');
  assert.equal(boot(stored(null)), 'light');
  assert.equal(boot(stored('blue')), 'light');
});

test('the inline script falls back to light when storage is blocked', () => {
  const blocked = () => {
    throw new Error('SecurityError');
  };
  assert.equal(boot(blocked), 'light');
});
