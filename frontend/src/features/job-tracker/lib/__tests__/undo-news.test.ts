import assert from 'node:assert/strict';
import test from 'node:test';

import { openUndoNews } from '../undo-news.ts';

const arrive = () => new Promise((resolve) => setTimeout(resolve, 30));

test('an undo is told to the other tabs, not to the one that did it, and not after closing', async (t) => {
  const heard: string[] = [];
  const [one, two] = ['one', 'two'].map((tab) => openUndoNews((id) => heard.push(`${tab} ${id}`)));
  t.after(() => [one, two].forEach((news) => news.close()));
  one.tell('a');
  await arrive();
  assert.deepEqual(heard, ['two a']);
  one.close();
  two.tell('b');
  await arrive();
  assert.deepEqual(heard, ['two a']);
});

test('without channels nothing is told and nothing breaks', (t) => {
  const real = globalThis.BroadcastChannel;
  t.after(() => void (globalThis.BroadcastChannel = real));
  delete (globalThis as { BroadcastChannel?: unknown }).BroadcastChannel;
  const news = openUndoNews(() => assert.fail());
  news.tell('a');
  news.close();
});
