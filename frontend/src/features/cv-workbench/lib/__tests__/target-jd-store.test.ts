import assert from 'node:assert/strict';
import test from 'node:test';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import { loadTargetJd, saveTargetJd } from '../target-jd-store.ts';

test('a job description is saved, loaded and kept apart per CV', async () => {
  await withBrowser('', () => {
    assert.equal(loadTargetJd('A'), '');
    assert.equal(saveTargetJd('A', 'Kế toán tổng hợp\n"3 năm"'), true);
    saveTargetJd('B', 'Go engineer');
    assert.equal(loadTargetJd('A'), 'Kế toán tổng hợp\n"3 năm"');
    assert.equal(loadTargetJd('B'), 'Go engineer');
    assert.equal(loadTargetJd('C'), '');
  });
});

test('clearing the text removes the key', async () => {
  await withBrowser('', ({ localStorage }) => {
    saveTargetJd('A', 'text');
    assert.equal(localStorage.length, 1);
    assert.equal(saveTargetJd('A', ''), true);
    assert.equal(localStorage.length, 0);
    assert.equal(loadTargetJd('A'), '');
  });
});

test('a full storage reports the failure', async () => {
  await withBrowser('', ({ localStorage }) => {
    localStorage.full = true;
    assert.equal(saveTargetJd('A', 'text'), false);
  });
});
