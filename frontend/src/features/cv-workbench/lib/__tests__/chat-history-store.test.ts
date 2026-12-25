import assert from 'node:assert/strict';
import test from 'node:test';
import type { AiChatMessage } from '../../../../contracts/ai.contract.ts';
import { recordDocumentMoves } from '../../../../lib/workspace/document-moves.ts';
import { moveDocumentScopedData } from '../../../../lib/workspace/storage.ts';
import { withBrowser } from '../../../../lib/workspace/__tests__/browser-env.ts';
import { loadChat, MAX_CHAT_MESSAGES, saveChat, type ChatMessage } from '../chat-history-store.ts';

const msg = (id: string) => ({ id, role: 'user', text: id, createdAt: '' }) as AiChatMessage;

test('a reply that arrives after the import is stored under the new id, also once the panel is gone', async () => {
  await withBrowser('', () => {
    saveChat('chat-old', [msg('m1')]);
    moveDocumentScopedData('chat-old', 'chat-new');
    recordDocumentMoves([{ id: 'chat-old', to: 'chat-new', updatedAt: null }]);
    saveChat('chat-old', [msg('m1'), msg('reply')]);
    assert.deepEqual(loadChat('chat-new').map((m) => m.id), ['m1', 'reply']);
    assert.deepEqual(loadChat('chat-old').map((m) => m.id), ['m1', 'reply']);
  });
});

test('each CV keeps its own, limited chat', async () => {
  await withBrowser('', () => {
    saveChat('a', Array.from({ length: MAX_CHAT_MESSAGES + 5 }, (_, i) => msg(`${i}`)));
    saveChat('b', [msg('b1')]);
    assert.equal(loadChat('a').length, MAX_CHAT_MESSAGES);
    assert.equal(loadChat('a')[0].id, '5');
    assert.deepEqual(loadChat('c'), []);
  });
});

const record = { before: { content: { personalInfo: { summary: 'gốc' } } }, after: {}, order: 1 };
/** A message with one proposal. */
const withCard = (id: string, card: Partial<NonNullable<ChatMessage['proposals']>[number]>): ChatMessage => ({
  ...msg(id), role: 'assistant', proposals: [{ id: 'prop_1', kind: 'patch_content', toolName: 't', summary: '', before: {}, payload: {}, ...card }],
});
const plain = (count: number) => Array.from({ length: count }, (_, i) => msg(`${i}`));
const ids = (key: string) => loadChat(key).map((m) => m.id);

test('beyond the limit a message stays while its proposal holds the only copy of an original', async () => {
  await withBrowser('', () => {
    const old = [
      msg('question'),
      withCard('applied', { status: 'applied', undos: [record] }),
      withCard('undone, something left', { status: 'pending', undos: [{ ...record, isUndone: true }] }),
      withCard('skipped below a later one', { status: 'rejected', undos: [record] }),
      withCard('dismissed', { status: 'rejected', undos: [{ ...record, isUndone: true }] }),
      withCard('never applied', { status: 'pending' }),
      withCard('undone', { status: 'pending', undos: [] }),
      withCard('letter', { kind: 'create_cover_letter', status: 'applied', createdResourceId: 'x' }),
    ];
    assert.equal(saveChat('a', [...old, ...plain(MAX_CHAT_MESSAGES)]), true);
    assert.deepEqual(ids('a').slice(0, 4), ['applied', 'undone, something left', 'skipped below a later one', '0']);
    assert.equal(ids('a').length, MAX_CHAT_MESSAGES + 3);
    assert.deepEqual((loadChat('a')[0].proposals?.[0].undos), [record]);
    // Storing what was read changes nothing more.
    saveChat('a', loadChat('a'));
    assert.equal(ids('a').length, MAX_CHAT_MESSAGES + 3);
  });
});

test('with little room left the older plain messages go first, never an original', async () => {
  await withBrowser('', ({ localStorage }) => {
    const write = localStorage.setItem;
    let room = Infinity;
    localStorage.setItem = function (key: string, value: string) {
      if (value.length > room) throw new DOMException('full', 'QuotaExceededError');
      write.call(this, key, value);
    };
    const chat = [withCard('applied', { status: 'applied', undos: [record] }), ...plain(MAX_CHAT_MESSAGES)];
    room = 1600;
    assert.equal(saveChat('a', chat), true);
    assert.deepEqual([ids('a')[0], ids('a').at(-1)], ['applied', `${MAX_CHAT_MESSAGES - 1}`]);
    assert.ok(ids('a').length < MAX_CHAT_MESSAGES);
    // No room at all: what was stored stays, and the caller is told.
    const stored = ids('a');
    room = 10;
    assert.equal(saveChat('a', [...chat, msg('new')]), false);
    assert.deepEqual(ids('a'), stored);
  });
});
