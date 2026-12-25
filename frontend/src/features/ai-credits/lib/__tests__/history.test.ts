import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import type { CreditHistory, CreditHistoryItem } from '../../../../contracts/billing.contract.ts';
import { SUPPORTED_LOCALES } from '../../../../i18n/locales.ts';
import { createHistoryPager } from '../history-pager.ts';
import { historyLine } from '../history-text.ts';

const item = (id: number, patch: Partial<CreditHistoryItem> = {}): CreditHistoryItem => ({
  id: String(id),
  reason: 'hold',
  kind: 'paid',
  delta: -1,
  createdAt: '2026-12-25T03:00:00Z',
  pack: null,
  orderCode: null,
  feature: 'chat',
  ...patch,
});

test('each change is told in plain words', () => {
  const cases: Array<[Partial<CreditHistoryItem>, string, boolean]> = [
    [{ feature: 'chat' }, 'useChat', false],
    [{ feature: 'review' }, 'useReview', false],
    [{ feature: 'assist' }, 'useLetter', false],
    [{ feature: 'something' }, 'useOther', false],
    [{ feature: null }, 'useOther', false],
    // One row for the whole request: what it was for, and that nothing was counted.
    [{ reason: 'return', delta: 0, feature: 'review' }, 'useReview', true],
    [{ reason: 'purchase', delta: 30, pack: 'small', feature: null }, 'buy', false],
    [{ reason: 'purchase', delta: 30, pack: 'giant', feature: null }, 'buyOther', false],
    [{ reason: 'refund', delta: -30, pack: 'small', feature: null }, 'refund', false],
    [{ reason: 'refund', delta: -30, pack: null, feature: null }, 'refundOther', false],
    [{ reason: 'trial', kind: 'free', delta: 3, feature: null }, 'trial', false],
    [{ reason: 'grant', delta: 5, feature: null }, 'grant', false],
    [{ reason: 'new-reason', delta: 5, feature: null }, 'added', false],
    [{ reason: 'new-reason', delta: -5, feature: null }, 'removed', false],
  ];
  for (const [patch, title, isReturned] of cases) {
    const line = historyLine(item(1, patch));
    assert.deepEqual([line.title, line.isReturned], [title, isReturned], JSON.stringify(patch));
  }
  assert.equal(historyLine(item(1, { reason: 'purchase', pack: 'medium' })).pack, 'medium');
  assert.equal(historyLine(item(1, { reason: 'purchase', pack: 'giant' })).pack, null);
});

function setup() {
  const asked: Array<{ cursor: string | null; resolve: (page: CreditHistory) => void; reject: () => void }> = [];
  const pager = createHistoryPager(
    (cursor) => new Promise((resolve, reject) => asked.push({ cursor, resolve, reject: () => reject(new Error('down')) })),
  );
  const answer = async (items: CreditHistoryItem[] | null, nextCursor: string | null = null) => {
    const { resolve, reject } = asked[asked.length - 1];
    if (items) resolve({ items, nextCursor });
    else reject();
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const ids = () => pager.getSnapshot().items.map(({ id }) => Number(id)).join();
  return { asked, pager, answer, ids };
}

test('"Show more" adds the next page once, however often it is pressed', async () => {
  const { asked, pager, answer, ids } = setup();
  void pager.refresh();
  assert.equal(pager.getSnapshot().status, 'loading');
  await answer([item(9), item(8)], '8');
  assert.deepEqual([pager.getSnapshot().status, pager.getSnapshot().hasMore], ['ready', true]);
  void pager.more();
  void pager.more();
  assert.equal(asked.length, 2);
  assert.equal(asked[1].cursor, '8');
  assert.equal(pager.getSnapshot().isLoadingMore, true);
  await answer([item(7), item(6)]);
  assert.equal(ids(), '9,8,7,6');
  assert.deepEqual([pager.getSnapshot().hasMore, pager.getSnapshot().isLoadingMore], [false, false]);
  void pager.more();
  assert.equal(asked.length, 2);
});

test('a page that does not come leaves the list, and can be asked for again', async () => {
  const { pager, answer, ids } = setup();
  void pager.refresh();
  await answer([item(9), item(8)], '8');
  void pager.more();
  await answer(null);
  assert.deepEqual([ids(), pager.getSnapshot().hasFailed, pager.getSnapshot().hasMore], ['9,8', true, true]);
  void pager.more();
  assert.equal(pager.getSnapshot().hasFailed, false);
  await answer([item(7)]);
  assert.equal(ids(), '9,8,7');
});

test('no first page: said, and a further try can succeed', async () => {
  const { pager, answer } = setup();
  void pager.refresh();
  await answer(null);
  assert.equal(pager.getSnapshot().status, 'failed');
  void pager.refresh();
  assert.equal(pager.getSnapshot().status, 'loading');
  await answer([]);
  assert.deepEqual([pager.getSnapshot().status, pager.getSnapshot().items], ['ready', []]);
});

test('new rows come on top, a returned request changes in place, and older pages stay', async () => {
  const { asked, pager, answer, ids } = setup();
  void pager.refresh();
  await answer([item(100), item(99)], '99');
  void pager.more();
  await answer([item(98), item(9)], '9');
  void pager.refresh();
  assert.equal(pager.getSnapshot().status, 'ready');
  await answer([item(101), item(100, { reason: 'return', delta: 0 })], '100');
  assert.equal(ids(), '101,100,99,98,9');
  assert.equal(pager.getSnapshot().items[1].reason, 'return');
  void pager.more();
  assert.equal(asked[3].cursor, '9');
});

test('after more new rows than a page has, the list starts again instead of hiding a gap', async () => {
  const { asked, pager, answer, ids } = setup();
  void pager.refresh();
  await answer([item(10), item(9)], '9');
  void pager.refresh();
  await answer([item(20), item(19)], '19');
  assert.equal(ids(), '20,19');
  void pager.more();
  assert.equal(asked[2].cursor, '19');
});

test('a page asked for before a newer reading is not mixed into it', async () => {
  const { asked, pager, answer, ids } = setup();
  void pager.refresh();
  await answer([item(10), item(9)], '9');
  void pager.more();
  void pager.refresh();
  await answer([item(20), item(19)], '19');
  asked[1].resolve({ items: [item(8)], nextCursor: null });
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(ids(), '20,19');
  assert.deepEqual([pager.getSnapshot().hasMore, pager.getSnapshot().isLoadingMore], [true, false]);
});

test('a review that takes a credit is never called what the free check is called', () => {
  const read = (locale: string, name: string) =>
    JSON.parse(fs.readFileSync(new URL(`../../../../i18n/messages/${locale}/${name}.json`, import.meta.url), 'utf8'));
  for (const locale of SUPPORTED_LOCALES) {
    const check = read(locale, 'workbench').check.title.toLowerCase();
    const { history, pricing } = read(locale, 'billing');
    for (const text of [history.useReview, pricing.creditsText, pricing.questions.creditAnswer]) {
      assert.ok(!text.toLowerCase().includes(check), `${locale}: ${text}`);
    }
  }
});
