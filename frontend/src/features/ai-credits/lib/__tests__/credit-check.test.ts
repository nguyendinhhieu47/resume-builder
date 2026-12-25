import assert from 'node:assert/strict';
import test from 'node:test';

import type { CreditHistoryItem } from '../../../../contracts/billing.contract.ts';
import { checkCredit } from '../credit-check.ts';

const openedAt = new Date('2026-12-25T03:00:10Z');
const row = (reason: string, createdAt: string, feature = 'chat'): CreditHistoryItem =>
  ({ id: createdAt, reason, kind: 'free', delta: reason === 'return' ? 0 : -1, createdAt, pack: null, orderCode: null, feature });
const mine = '2026-12-25T03:00:09.500Z';

function check(answers: Array<CreditHistoryItem[] | Error>, patch: Partial<Parameters<typeof checkCredit>[0]> = {}) {
  let asked = 0;
  const result = checkCredit({
    feature: 'chat',
    openedAt,
    hasContent: false,
    fetchHistory: async () => {
      const answer = answers[Math.min(asked, answers.length - 1)];
      asked += 1;
      if (answer instanceof Error) throw answer;
      return answer;
    },
    sleep: async () => {},
    ...patch,
  });
  return result.then((outcome) => ({ outcome, asked }));
}

test('a credit that the server lists as returned came back, also when that takes a moment', async () => {
  assert.equal((await check([[row('return', mine)]])).outcome, 'returned');
  const late = await check([[row('hold', mine)], new Error('offline'), [row('return', mine)]]);
  assert.deepEqual(late, { outcome: 'returned', asked: 3 });
});

test('it is spent when the server keeps it and something had arrived', async () => {
  assert.equal((await check([[row('hold', mine)]], { hasContent: true })).outcome, 'spent');
});

test('a credit still held after nothing arrived is not called spent', async () => {
  assert.equal((await check([[row('hold', mine)]])).outcome, 'unknown');
});

test('another request is never taken for this one', async () => {
  const others = [row('return', '2026-12-25T02:59:00Z'), row('return', mine, 'review'), row('purchase', mine, 'chat')];
  assert.equal((await check([others])).outcome, 'unknown');
  // Two tabs at the same moment, with different ends.
  assert.equal((await check([[row('return', '2026-12-25T03:00:10Z'), row('hold', mine)]])).outcome, 'unknown');
});

test('without the time of the answer nothing is claimed and nothing asked', async () => {
  assert.deepEqual(await check([[row('return', mine)]], { openedAt: null }), { outcome: 'unknown', asked: 0 });
});

test('of a request without any answer, the row is looked for from its start to its end', async () => {
  const since = { openedAt: () => openedAt, lastsMs: 60_000 };
  // The credit is held once the session has been renewed.
  assert.equal((await check([[row('return', '2026-12-25T03:00:40Z')]], since)).outcome, 'returned');
  // The next press.
  assert.equal((await check([[row('return', '2026-12-25T03:01:20Z')]], since)).outcome, 'unknown');
  // The server's clock is known only once it has answered.
  let known: Date | null = null;
  const late = await check([new Error('offline'), [row('return', mine)]], {
    openedAt: () => known,
    sleep: async () => void (known = openedAt),
  });
  assert.deepEqual(late, { outcome: 'returned', asked: 2 });
});
